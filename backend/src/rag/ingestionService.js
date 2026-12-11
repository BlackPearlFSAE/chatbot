import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { parseTechnicalDocument } from "./pdfParser.js";
import { chunkDocumentPages } from "./chunker.js";
import { generateEmbeddings } from "./embedder.js";
import { findDocumentByHash, saveDocumentWithChunks } from "./vectorStore.js";

const VALID_CATEGORIES = new Set([
  "BAMOCAR",
  "CAN_PROTOCOL",
  "SENSOR_DATASHEET",
  "WIRING_DIAGRAM",
  "RULEBOOK",
  "GENERAL",
]);

export function normalizeCategory(rawCategory) {
  const upper = String(rawCategory || "GENERAL")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "_");
  return VALID_CATEGORIES.has(upper) ? upper : "GENERAL";
}

/**
 * Full RAG Document Ingestion Pipeline:
 * 1. Compute SHA-256 hash to prevent duplicate ingestion
 * 2. Parse PDF/MD/TXT pages
 * 3. Chunk text with technical boundary awareness
 * 4. Generate OpenAI embeddings
 * 5. Store transactionally in formula_ai schema
 */
export async function ingestDocumentFile({
  filePath,
  originalFilename,
  title,
  category,
  cleanupFile = true,
}) {
  try {
    const fileBuffer = await fs.readFile(filePath);
    const fileHash = crypto.createHash("sha256").update(fileBuffer).digest("hex");

    const existing = await findDocumentByHash(fileHash);
    if (existing) {
      return {
        status: "DUPLICATE",
        message: `Document "${existing.title}" has already been ingested (identical SHA-256 hash).`,
        document: existing,
      };
    }

    const parsed = await parseTechnicalDocument(filePath, originalFilename);
    if (!parsed.pages || parsed.pages.length === 0) {
      const err = new Error(
        "No extractable text found in document. If this is a scanned wiring diagram PDF, run OCR first."
      );
      err.statusCode = 422;
      throw err;
    }

    const chunks = chunkDocumentPages(parsed.pages);
    if (chunks.length === 0) {
      const err = new Error("Document content was too short to generate valid RAG chunks.");
      err.statusCode = 422;
      throw err;
    }

    const embeddings = await generateEmbeddings(chunks.map((c) => c.content));

    const cleanTitle =
      (title && title.trim()) ||
      path.basename(originalFilename, path.extname(originalFilename));

    const savedDoc = await saveDocumentWithChunks({
      title: cleanTitle,
      category: normalizeCategory(category),
      originalFilename,
      fileHash,
      pageCount: parsed.pageCount,
      metadata: parsed.pdfMetadata,
      chunks,
      embeddings,
    });

    return {
      status: "INGESTED",
      message: `Successfully ingested "${savedDoc.title}" (${savedDoc.page_count} pages, ${savedDoc.chunk_count} chunks).`,
      document: savedDoc,
    };
  } finally {
    if (cleanupFile) {
      await fs.unlink(filePath).catch(() => {});
    }
  }
}
