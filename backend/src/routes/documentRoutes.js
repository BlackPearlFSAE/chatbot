import { Router } from "express";
import { z } from "zod";
import { documentUpload } from "../middleware/upload.js";
import { ingestDocumentFile } from "../rag/ingestionService.js";
import { deleteDocumentById, listDocuments } from "../rag/vectorStore.js";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    const documents = await listDocuments();
    res.json({ documents });
  } catch (err) {
    next(err);
  }
});

router.post("/ingest", documentUpload.single("file"), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: "MissingFile",
        message: "Please upload a PDF, Markdown (.md), or Text (.txt) document under field name 'file'.",
      });
    }

    const result = await ingestDocumentFile({
      filePath: req.file.path,
      originalFilename: req.file.originalname,
      title: req.body?.title,
      category: req.body?.category,
      cleanupFile: true,
    });

    const statusCode = result.status === "DUPLICATE" ? 200 : 201;
    res.status(statusCode).json(result);
  } catch (err) {
    next(err);
  }
});

router.delete("/:documentId", async (req, res, next) => {
  try {
    const documentId = z.string().uuid().parse(req.params.documentId);
    const deleted = await deleteDocumentById(documentId);
    if (!deleted) {
      return res.status(404).json({ error: "NotFound", message: "Document not found." });
    }
    res.json({ deleted: true, document: deleted });
  } catch (err) {
    next(err);
  }
});

export default router;
