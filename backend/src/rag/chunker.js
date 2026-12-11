import { env } from "../config/env.js";

/**
 * Extracts likely section titles, CAN IDs, register codes, or pin headers
 * from the top of a chunk to enrich metadata and improve citation clarity.
 */
function detectTechnicalSectionHint(text) {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines.slice(0, 4)) {
    if (
      line.length >= 4 &&
      line.length <= 90 &&
      (/^[0-9]+(\.[0-9]+)*\s+[A-Z]/.test(line) ||
        /^(CHAPTER|SECTION|PINOUT|CAN|PDO|SDO|REGISTER|TABLE|FIG)/i.test(line) ||
        /0x[0-9A-Fa-f]{2,4}/.test(line))
    ) {
      return line;
    }
  }
  return lines[0] ? lines[0].slice(0, 80) : null;
}

/**
 * Splits parsed document pages into overlapping chunks while respecting
 * paragraph and sentence boundaries so register tables and pin descriptions
 * remain intact.
 *
 * @param {Array<{ pageNumber: number, text: string }>} pages
 * @param {{ chunkSize?: number, chunkOverlap?: number }} [opts]
 */
export function chunkDocumentPages(pages, opts = {}) {
  const chunkSize = opts.chunkSize ?? env.RAG_CHUNK_SIZE;
  const chunkOverlap = opts.chunkOverlap ?? env.RAG_CHUNK_OVERLAP;

  const chunks = [];
  let globalChunkIndex = 0;

  for (const page of pages) {
    const text = page.text;
    if (!text || text.trim().length === 0) continue;

    let start = 0;
    while (start < text.length) {
      let end = Math.min(start + chunkSize, text.length);

      // Snap backward to a natural paragraph or sentence break if not at EOF
      if (end < text.length) {
        const windowStart = Math.max(start + Math.floor(chunkSize * 0.6), start);
        const sub = text.slice(windowStart, end);

        const lastDoubleNewline = sub.lastIndexOf("\n\n");
        const lastNewline = sub.lastIndexOf("\n");
        const lastPeriod = sub.lastIndexOf(". ");

        if (lastDoubleNewline !== -1) {
          end = windowStart + lastDoubleNewline;
        } else if (lastNewline !== -1) {
          end = windowStart + lastNewline;
        } else if (lastPeriod !== -1) {
          end = windowStart + lastPeriod + 1;
        }
      }

      const content = text.slice(start, end).trim();
      if (content.length >= 25) {
        chunks.push({
          chunkIndex: globalChunkIndex++,
          pageNumber: page.pageNumber,
          sectionHint: detectTechnicalSectionHint(content),
          content,
          tokenEstimate: Math.ceil(content.length / 4),
        });
      }

      if (end >= text.length) break;
      start = Math.max(end - chunkOverlap, start + 1);
    }
  }

  return chunks;
}
