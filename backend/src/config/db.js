import pg from "pg";
import pgvector from "pgvector/pg";
import { env } from "./env.js";

const { Pool } = pg;

// Pool 1: Isolated AI Knowledge Base & Chat History (scoped to 'formula_ai' schema)
export const aiPool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 15,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

// Pool 2: Strictly Read-Only Pool for TimescaleDB Telemetry Queries
export const telemetryReadPool = new Pool({
  connectionString: env.TELEMETRY_READONLY_DATABASE_URL,
  max: 8,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  statement_timeout: 8000, // Prevent heavy analytics queries from starving TimescaleDB
});

aiPool.on("connect", async (client) => {
  await pgvector.registerTypes(client);
  await client.query("SET search_path TO formula_ai, public;");
});

telemetryReadPool.on("connect", async (client) => {
  // Defense-in-depth: enforce read-only session even if role setting was omitted
  await client.query("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY;");
});

aiPool.on("error", (err) => {
  console.error("[AI DB Pool Error]", err.message);
});

telemetryReadPool.on("error", (err) => {
  console.error("[Telemetry Read-Only Pool Error]", err.message);
});

export async function checkDatabaseHealth() {
  const status = {
    aiDatabase: false,
    pgvectorReady: false,
    telemetryDatabase: false,
  };

  try {
    const res = await aiPool.query(
      "SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') AS has_vector;"
    );
    status.aiDatabase = true;
    status.pgvectorReady = Boolean(res.rows[0]?.has_vector);
  } catch (err) {
    console.error("[Healthcheck] AI DB unreachable:", err.message);
  }

  try {
    await telemetryReadPool.query("SELECT 1;");
    status.telemetryDatabase = true;
  } catch (err) {
    console.error("[Healthcheck] Telemetry RO DB unreachable:", err.message);
  }

  return status;
}
