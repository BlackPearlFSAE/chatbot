import { Router } from "express";
import { listTelemetryChannels } from "../tools/toolExecutor.js";

const router = Router();

// Read-only metadata endpoint so the UI can inspect available TimescaleDB channels
router.get("/channels", async (_req, res, next) => {
  try {
    const data = await listTelemetryChannels();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

export default router;
