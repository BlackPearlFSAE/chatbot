import { z } from "zod";
import { aiPool, telemetryReadPool } from "../config/db.js";
import { env } from "../config/env.js";

const SAFE_IDENTIFIER = /^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/;
const ALLOWED_OPERATORS = new Set([">", ">=", "<", "<="]);

const summaryArgsSchema = z.object({
  table_name: z.string().regex(SAFE_IDENTIFIER, "Invalid table identifier"),
  metric_column: z.string().regex(SAFE_IDENTIFIER, "Invalid column identifier"),
  time_column: z.string().regex(SAFE_IDENTIFIER, "Invalid time column identifier").default("time"),
  lookback_minutes: z.coerce
    .number()
    .int()
    .min(1)
    .max(env.TELEMETRY_MAX_LOOKBACK_MINUTES)
    .default(60),
  bucket_seconds: z.coerce.number().int().min(1).max(86400).default(60),
});

const thresholdArgsSchema = z.object({
  table_name: z.string().regex(SAFE_IDENTIFIER, "Invalid table identifier"),
  metric_column: z.string().regex(SAFE_IDENTIFIER, "Invalid column identifier"),
  time_column: z.string().regex(SAFE_IDENTIFIER, "Invalid time column identifier").default("time"),
  operator: z.enum([">", ">=", "<", "<="]),
  threshold: z.coerce.number().finite(),
  lookback_minutes: z.coerce
    .number()
    .int()
    .min(1)
    .max(env.TELEMETRY_MAX_LOOKBACK_MINUTES)
    .default(120),
});

/**
 * Verifies against PostgreSQL catalog that the requested table and columns
 * actually exist in the allowed telemetry schema before interpolating identifiers.
 */
async function verifyTelemetrySchemaTarget(schemaName, tableName, columns) {
  const res = await telemetryReadPool.query(
    `SELECT column_name, data_type
     FROM information_schema.columns
     WHERE table_schema = $1 AND table_name = $2;`,
    [schemaName, tableName]
  );

  if (res.rows.length === 0) {
    throw new Error(
      `Table "${schemaName}.${tableName}" was not found or is not accessible to the read-only telemetry role.`
    );
  }

  const existingCols = new Set(res.rows.map((r) => r.column_name));
  for (const col of columns) {
    if (!existingCols.has(col)) {
      throw new Error(
        `Column "${col}" does not exist in "${schemaName}.${tableName}". Available columns: ${Array.from(existingCols).join(", ")}`
      );
    }
  }
}

async function logToolExecution({ toolName, sanitizedArgs, rowCount, executionMs, status, errorMessage = null }) {
  try {
    await aiPool.query(
      `INSERT INTO formula_ai.tool_audit_logs
        (tool_name, sanitized_args, row_count, execution_ms, status, error_message)
       VALUES ($1, $2::jsonb, $3, $4, $5, $6);`,
      [toolName, JSON.stringify(sanitizedArgs), rowCount, executionMs, status, errorMessage]
    );
  } catch (err) {
    console.error("[Audit Log Warning]", err.message);
  }
}

export async function listTelemetryChannels() {
  const schema = env.TELEMETRY_ALLOWED_SCHEMA;
  const res = await telemetryReadPool.query(
    `SELECT table_name, column_name, data_type
     FROM information_schema.columns
     WHERE table_schema = $1
     ORDER BY table_name, ordinal_position;`,
    [schema]
  );

  if (res.rows.length === 0) {
    return {
      schema,
      connected: true,
      tables: [],
      note: `No telemetry tables found yet in schema "${schema}". Once BlackPearl CAN/telemetry hypertables are created in "${schema}" and granted SELECT to "${process.env.TELEMETRY_RO_USER || "formula_ai_telemetry_ro"}", they will appear automatically.`,
    };
  }

  const grouped = {};
  for (const row of res.rows) {
    if (!grouped[row.table_name]) grouped[row.table_name] = [];
    grouped[row.table_name].push({
      column: row.column_name,
      type: row.data_type,
    });
  }

  return {
    schema,
    connected: true,
    tables: Object.entries(grouped).map(([table, columns]) => ({ table, columns })),
  };
}

export async function queryTelemetryMetricSummary(rawArgs) {
  const args = summaryArgsSchema.parse(rawArgs);
  const schema = env.TELEMETRY_ALLOWED_SCHEMA;

  await verifyTelemetrySchemaTarget(schema, args.table_name, [
    args.time_column,
    args.metric_column,
  ]);

  // Safe double-quoted identifiers after strict regex + information_schema catalog verification
  const qSchema = `"${schema}"`;
  const qTable = `"${args.table_name}"`;
  const qTime = `"${args.time_column}"`;
  const qMetric = `"${args.metric_column}"`;

  const sql = `
    WITH bounds AS (
      SELECT MAX(${qTime}) AS latest_ts FROM ${qSchema}.${qTable}
    )
    SELECT
      time_bucket(($1 || ' seconds')::interval, t.${qTime}) AS bucket,
      ROUND(AVG(t.${qMetric})::numeric, 3) AS avg_val,
      ROUND(MIN(t.${qMetric})::numeric, 3) AS min_val,
      ROUND(MAX(t.${qMetric})::numeric, 3) AS max_val,
      COUNT(*)::int AS samples
    FROM ${qSchema}.${qTable} t
    CROSS JOIN bounds b
    WHERE b.latest_ts IS NOT NULL
      AND t.${qTime} >= b.latest_ts - ($2 || ' minutes')::interval
    GROUP BY bucket
    ORDER BY bucket DESC
    LIMIT $3;
  `;

  const res = await telemetryReadPool.query(sql, [
    args.bucket_seconds,
    args.lookback_minutes,
    env.TELEMETRY_MAX_ROWS,
  ]);

  return {
    table: `${schema}.${args.table_name}`,
    metric: args.metric_column,
    lookbackMinutes: args.lookback_minutes,
    bucketSeconds: args.bucket_seconds,
    bucketCount: res.rows.length,
    buckets: res.rows,
  };
}

export async function queryTelemetryThresholdEvents(rawArgs) {
  const args = thresholdArgsSchema.parse(rawArgs);
  if (!ALLOWED_OPERATORS.has(args.operator)) {
    throw new Error("Disallowed comparison operator.");
  }

  const schema = env.TELEMETRY_ALLOWED_SCHEMA;
  await verifyTelemetrySchemaTarget(schema, args.table_name, [
    args.time_column,
    args.metric_column,
  ]);

  const qSchema = `"${schema}"`;
  const qTable = `"${args.table_name}"`;
  const qTime = `"${args.time_column}"`;
  const qMetric = `"${args.metric_column}"`;

  const sql = `
    WITH bounds AS (
      SELECT MAX(${qTime}) AS latest_ts FROM ${qSchema}.${qTable}
    )
    SELECT
      t.${qTime} AS timestamp,
      t.${qMetric} AS value
    FROM ${qSchema}.${qTable} t
    CROSS JOIN bounds b
    WHERE b.latest_ts IS NOT NULL
      AND t.${qTime} >= b.latest_ts - ($1 || ' minutes')::interval
      AND t.${qMetric} ${args.operator} $2
    ORDER BY t.${qTime} DESC
    LIMIT $3;
  `;

  const res = await telemetryReadPool.query(sql, [
    args.lookback_minutes,
    args.threshold,
    env.TELEMETRY_MAX_ROWS,
  ]);

  return {
    table: `${schema}.${args.table_name}`,
    condition: `${args.metric_column} ${args.operator} ${args.threshold}`,
    lookbackMinutes: args.lookback_minutes,
    matchCount: res.rows.length,
    events: res.rows,
  };
}

/**
 * Dispatcher invoked when OpenAI requests a tool call.
 */
export async function executeTelemetryTool(toolName, rawJsonArgs) {
  const startedAt = Date.now();
  let parsedArgs = {};

  try {
    parsedArgs = rawJsonArgs ? JSON.parse(rawJsonArgs) : {};
    let result;

    switch (toolName) {
      case "list_telemetry_channels":
        result = await listTelemetryChannels();
        break;
      case "query_telemetry_metric_summary":
        result = await queryTelemetryMetricSummary(parsedArgs);
        break;
      case "query_telemetry_threshold_events":
        result = await queryTelemetryThresholdEvents(parsedArgs);
        break;
      default:
        throw new Error(`Unknown or unauthorized tool: ${toolName}`);
    }

    const rowCount =
      result.buckets?.length ?? result.events?.length ?? result.tables?.length ?? 0;

    await logToolExecution({
      toolName,
      sanitizedArgs: parsedArgs,
      rowCount,
      executionMs: Date.now() - startedAt,
      status: "SUCCESS",
    });

    return result;
  } catch (err) {
    await logToolExecution({
      toolName,
      sanitizedArgs: parsedArgs,
      rowCount: 0,
      executionMs: Date.now() - startedAt,
      status: "ERROR",
      errorMessage: err.message,
    });

    return {
      error: true,
      message: err.message,
    };
  }
}
