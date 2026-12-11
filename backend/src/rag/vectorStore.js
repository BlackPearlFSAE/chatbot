import pgvector from "pgvector/pg";
import { aiPool } from "../config/db.js";

/**
 * Persists a technical document and its embedded chunks inside a single ACID transaction
 * within the isolated 'formula_ai' schema.
 */
export async function saveDocumentWithChunks({
  title,
  category,
  originalFilename,
  fileHash,
  pageCount,
  metadata,
  chunks,
  embeddings,
}) {
  const client = await aiPool.connect();

  try {
    await client.query("BEGIN");

    const docRes = await client.query(
      `INSERT INTO formula_ai.documents
        (title, category, original_filename, file_hash, page_count, chunk_count, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
       RETURNING id, title, category, original_filename, page_count, chunk_count, created_at;`,
      [
        title,
        category,
        originalFilename,
        fileHash,
        pageCount,
        chunks.length,
        JSON.stringify(metadata || {}),
      ]
    );

    const document = docRes.rows[0];

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const vectorSql = pgvector.toSql(embeddings[i]);

      await client.query(
        `INSERT INTO formula_ai.document_chunks
          (document_id, chunk_index, page_number, section_hint, content, token_estimate, embedding, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7::vector, $8::jsonb);`,
        [
          document.id,
          chunk.chunkIndex,
          chunk.pageNumber,
          chunk.sectionHint,
          chunk.content,
          chunk.tokenEstimate,
          vectorSql,
          JSON.stringify({ category, title }),
        ]
      );
    }

    await client.query("COMMIT");
    return document;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Performs cosine similarity search via pgvector (<=> operator).
 */
export async function searchSimilarChunks({
  queryEmbedding,
  topK = 5,
  minSimilarity = 0.25,
  category = null,
}) {
  const vectorSql = pgvector.toSql(queryEmbedding);
  const params = [vectorSql, minSimilarity, topK];
  let categoryFilter = "";

  if (category && category !== "ALL") {
    params.push(category);
    categoryFilter = `AND d.category = $${params.length}`;
  }

  const sql = `
    SELECT
      c.id AS chunk_id,
      c.document_id,
      d.title AS document_title,
      d.category,
      d.original_filename,
      c.page_number,
      c.section_hint,
      c.content,
      1 - (c.embedding <=> $1::vector) AS similarity
    FROM formula_ai.document_chunks c
    JOIN formula_ai.documents d ON d.id = c.document_id
    WHERE (1 - (c.embedding <=> $1::vector)) >= $2
      ${categoryFilter}
    ORDER BY c.embedding <=> $1::vector ASC
    LIMIT $3;
  `;

  const res = await aiPool.query(sql, params);
  return res.rows;
}

export async function findDocumentByHash(fileHash) {
  const res = await aiPool.query(
    `SELECT id, title, category, original_filename, page_count, chunk_count, created_at
     FROM formula_ai.documents
     WHERE file_hash = $1;`,
    [fileHash]
  );
  return res.rows[0] || null;
}

export async function listDocuments() {
  const res = await aiPool.query(
    `SELECT id, title, category, original_filename, page_count, chunk_count, created_at
     FROM formula_ai.documents
     ORDER BY created_at DESC;`
  );
  return res.rows;
}

export async function deleteDocumentById(documentId) {
  const res = await aiPool.query(
    `DELETE FROM formula_ai.documents WHERE id = $1 RETURNING id, title;`,
    [documentId]
  );
  return res.rows[0] || null;
}
