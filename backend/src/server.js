import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import chatRoutes from "./routes/chatRoutes.js";
import documentRoutes from "./routes/documentRoutes.js";
import healthRoutes from "./routes/healthRoutes.js";
import telemetryRoutes from "./routes/telemetryRoutes.js";

const app = express();

// Trust Nginx reverse proxy headers
app.set("trust proxy", 1);

app.use(helmet());
app.use(
  cors({
    origin: env.CORS_ORIGIN === "*" ? true : env.CORS_ORIGIN.split(","),
    credentials: true,
  })
);
app.use(express.json({ limit: "2mb" }));
app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));

// Rate limiting to protect OpenAI API quota on Linux VM
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 45,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "TooManyRequests",
    message: "Rate limit exceeded. Please wait a moment before sending more requests.",
  },
});

app.use("/api/health", healthRoutes);
app.use("/api/chat", apiLimiter, chatRoutes);
app.use("/api/documents", apiLimiter, documentRoutes);
app.use("/api/telemetry", apiLimiter, telemetryRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

app.listen(env.PORT, "0.0.0.0", () => {
  console.log(
    `[BlackPearl Formula AI] Backend listening on port ${env.PORT} (${env.NODE_ENV})`
  );
});
