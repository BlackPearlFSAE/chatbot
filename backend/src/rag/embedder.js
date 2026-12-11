import OpenAI from "openai";
import { env } from "../config/env.js";

const openai = new OpenAI({
  apiKey: env.OPENAI_API_KEY,
  baseURL: env.OPENAI_BASE_URL,
});

/**
 * Generates vector embeddings using OpenAI Embeddings API in batches.
 *
 * @param {string[]} texts
 * @returns {Promise<number[][]>}
 */
export async function generateEmbeddings(texts) {
  if (!texts || texts.length === 0) return [];

  const BATCH_SIZE = 64;
  const allEmbeddings = [];

  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts
      .slice(i, i + BATCH_SIZE)
      .map((t) => t.replace(/\s+/g, " ").trim());

    const response = await openai.embeddings.create({
      model: env.OPENAI_EMBEDDING_MODEL,
      input: batch,
      dimensions: 1536,
    });

    const sorted = response.data.sort((a, b) => a.index - b.index);
    for (const item of sorted) {
      allEmbeddings.push(item.embedding);
    }
  }

  return allEmbeddings;
}

/**
 * Generates a single query embedding vector.
 *
 * @param {string} queryText
 * @returns {Promise<number[]>}
 */
export async function generateQueryEmbedding(queryText) {
  const [embedding] = await generateEmbeddings([queryText]);
  return embedding;
}
