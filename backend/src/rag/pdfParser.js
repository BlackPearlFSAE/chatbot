import fs from "fs/promises";
import path from "path";
// Import internal lib directly to avoid pdf-parse v1.1.1 debug sample execution bug in ESM
import pdfParse from "pdf-parse/lib/pdf-parse.js";

/**
 * Extracts text per page from PDF, Markdown, or plain text technical documents.
 * Preserving exact page numbers enables accurate datasheet/manual citations.
 *
 * @param {string} filePath
 * @param {string} originalFilename
 * @returns {Promise<{ pages: Array<{ pageNumber: number, text: string }>, pageCount: number, pdfMetadata: object }>}
 */
export async function parseTechnicalDocument(filePath, originalFilename) {
  const ext = path.extname(originalFilename).toLowerCase();
  const buffer = await fs.readFile(filePath);

  if (ext === ".txt" || ext === ".md") {
    const rawText = buffer.toString("utf-8").trim();
    return {
      pages: rawText ? [{ pageNumber: 1, text: normalizeTechnicalText(rawText) }] : [],
      pageCount: 1,
      pdfMetadata: { format: ext.replace(".", "") },
    };
  }

  const pageTexts = [];
  let currentPage = 0;

  const options = {
    pagerender: async (pageData) => {
      currentPage += 1;
      const textContent = await pageData.getTextContent();
      let lastY = null;
      let pageStr = "";

      for (const item of textContent.items) {
        if (lastY === item.transform[5] || lastY === null) {
          pageStr += item.str;
        } else {
          pageStr += `\n${item.str}`;
        }
        lastY = item.transform[5];
      }

      const cleaned = normalizeTechnicalText(pageStr);
      pageTexts.push({
        pageNumber: currentPage,
        text: cleaned,
      });

      return cleaned;
    },
  };

  const data = await pdfParse(buffer, options);

  return {
    pages: pageTexts.filter((p) => p.text.length > 0),
    pageCount: data.numpages || pageTexts.length || 1,
    pdfMetadata: {
      info: data.info || {},
      version: data.version || null,
    },
  };
}

function normalizeTechnicalText(text) {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
