import { env } from "../config/env.js";
import { generateQueryEmbedding } from "./embedder.js";
import { searchSimilarChunks } from "./vectorStore.js";

/**
 * Retrieves the most relevant technical documentation chunks for a user question
 * and formats them into a grounded context block with citation metadata.
 */
export async function retrieveTechnicalKnowledge(query, options = {}) {
  const topK = options.topK ?? env.RAG_TOP_K;
  const minSimilarity = options.minSimilarity ?? env.RAG_MIN_SIMILARITY;
  const category = options.category ?? null;

  const queryEmbedding = await generateQueryEmbedding(query);
  const matches = await searchSimilarChunks({
    queryEmbedding,
    topK,
    minSimilarity,
    category,
  });

  if (matches.length === 0) {
    return {
      contextText: "No matching technical documents were found in the BlackPearl knowledge base for this query.",
      citations: [],
    };
  }

  const citations = matches.map((m, idx) => ({
    refId: idx + 1,
    chunkId: m.chunk_id,
    documentId: m.document_id,
    title: m.document_title,
    category: m.category,
    pageNumber: m.page_number,
    sectionHint: m.section_hint,
    similarity: Number(Number(m.similarity).toFixed(3)),
    excerpt: m.content.slice(0, 220) + (m.content.length > 220 ? "..." : ""),
  }));

  const contextBlocks = matches.map((m, idx) => {
    const simPct = (Number(m.similarity) * 100).toFixed(1);
    return [
      `[DOC-${idx + 1}] Title: "${m.document_title}" | Category: ${m.category} | Page: ${m.page_number} | Relevance: ${simPct}%`,
      m.section_hint ? `Section: ${m.section_hint}` : null,
      `Content:\n${m.content}`,
    ]
      .filter(Boolean)
      .join("\n");
  });

  return {
    contextText: contextBlocks.join("\n\n---\n\n"),
    citations,
  };
}
