import { Router } from "express";
import { z } from "zod";
import {
  deleteChatSession,
  getSessionMessages,
  listChatSessions,
  processUserChatMessage,
} from "../services/chatService.js";

const router = Router();

const chatPayloadSchema = z.object({
  sessionId: z.string().uuid().nullable().optional(),
  message: z.string().trim().min(1, "Message cannot be empty").max(8000),
  categoryFilter: z.string().trim().nullable().optional(),
  enableTelemetryTools: z.boolean().optional().default(true),
});

router.get("/sessions", async (_req, res, next) => {
  try {
    const sessions = await listChatSessions();
    res.json({ sessions });
  } catch (err) {
    next(err);
  }
});

router.get("/sessions/:sessionId/messages", async (req, res, next) => {
  try {
    const sessionId = z.string().uuid().parse(req.params.sessionId);
    const messages = await getSessionMessages(sessionId);
    res.json({ messages });
  } catch (err) {
    next(err);
  }
});

router.delete("/sessions/:sessionId", async (req, res, next) => {
  try {
    const sessionId = z.string().uuid().parse(req.params.sessionId);
    await deleteChatSession(sessionId);
    res.json({ deleted: true, sessionId });
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const payload = chatPayloadSchema.parse(req.body);
    const result = await processUserChatMessage(payload);
    res.json(result);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: "ValidationError", details: err.errors });
    }
    next(err);
  }
});

export default router;
