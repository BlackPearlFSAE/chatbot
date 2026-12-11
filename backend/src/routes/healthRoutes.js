import { Router } from "express";
import { checkDatabaseHealth } from "../config/db.js";
import { env } from "../config/env.js";

const router = Router();

router.get("/", async (_req, res) => {
  const dbStatus = await checkDatabaseHealth();
  const isHealthy = dbStatus.aiDatabase && dbStatus.pgvectorReady;

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? "ok" : "degraded",
    team: "BlackPearl Formula Student",
    service: "formula-ai-assistant-backend",
    models: {
      chat: env.OPENAI_CHAT_MODEL,
      embedding: env.OPENAI_EMBEDDING_MODEL,
    },
    database: dbStatus,
    timestamp: new Date().toISOString(),
  });
});

export default router;
