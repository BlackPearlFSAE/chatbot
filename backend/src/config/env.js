import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default("http://localhost:8080"),

  OPENAI_API_KEY: z.string().min(10, "OPENAI_API_KEY is required"),
  OPENAI_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  OPENAI_CHAT_MODEL: z.string().default("gpt-4o-mini"),
  OPENAI_EMBEDDING_MODEL: z.string().default("text-embedding-3-small"),

  DATABASE_URL: z.string().min(10, "DATABASE_URL is required"),
  TELEMETRY_READONLY_DATABASE_URL: z
    .string()
    .min(10, "TELEMETRY_READONLY_DATABASE_URL is required"),

  MAX_UPLOAD_SIZE_MB: z.coerce.number().positive().default(50),
  RAG_CHUNK_SIZE: z.coerce.number().int().min(200).max(4000).default(1000),
  RAG_CHUNK_OVERLAP: z.coerce.number().int().min(0).max(1000).default(200),
  RAG_TOP_K: z.coerce.number().int().min(1).max(20).default(5),
  RAG_MIN_SIMILARITY: z.coerce.number().min(0).max(1).default(0.25),

  TELEMETRY_ALLOWED_SCHEMA: z
    .string()
    .regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/, "Invalid schema identifier")
    .default("telemetry"),
  TELEMETRY_MAX_LOOKBACK_MINUTES: z.coerce.number().int().positive().default(10080),
  TELEMETRY_MAX_ROWS: z.coerce.number().int().min(1).max(1000).default(200),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("[Config Error] Invalid environment variables:", parsed.error.format());
  process.exit(1);
}

export const env = parsed.data;
