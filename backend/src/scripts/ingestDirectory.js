/**
 * CLI Batch Ingestion Script for Team BlackPearl Technical Documents
 * Usage inside backend container or local dev:
 *   node src/scripts/ingestDirectory.js /path/to/docs BAMOCAR
 */
import fs from "fs/promises";
import path from "path";
import { aiPool } from "../config/db.js";
import { ingestDocumentFile } from "../rag/ingestionService.js";

const SUPPORTED_EXTS = new Set([".pdf", ".md", ".txt"]);

async function main() {
  const targetDir = process.argv[2];
  const category = process.argv[3] || "GENERAL";

  if (!targetDir) {
    console.error("Usage: node src/scripts/ingestDirectory.js <directory_path> [CATEGORY]");
    process.exit(1);
  }

  const resolvedDir = path.resolve(targetDir);
  const entries = await fs.readdir(resolvedDir, { withFileTypes: true });
  const files = entries.filter(
    (e) => e.isFile() && SUPPORTED_EXTS.has(path.extname(e.name).toLowerCase())
  );

  console.log(`[Batch Ingest] Found ${files.length} supported files in ${resolvedDir}`);

  for (const file of files) {
    const fullPath = path.join(resolvedDir, file.name);
    try {
      const result = await ingestDocumentFile({
        filePath: fullPath,
        originalFilename: file.name,
        title: path.basename(file.name, path.extname(file.name)),
        category,
        cleanupFile: false, // Keep original files on disk during CLI batch ingestion
      });
      console.log(`  -> [${result.status}] ${result.message}`);
    } catch (err) {
      console.error(`  -> [FAILED] ${file.name}: ${err.message}`);
    }
  }

  await aiPool.end();
}

main();
