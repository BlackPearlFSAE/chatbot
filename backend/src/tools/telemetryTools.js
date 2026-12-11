/**
 * OpenAI Function Calling Tool Definitions for TimescaleDB Telemetry Analysis.
 *
 * SECURITY ARCHITECTURE:
 * - The LLM NEVER receives database credentials and NEVER generates raw SQL.
 * - Every tool maps to a strictly parameterized, read-only SQL query executed via
 *   `telemetryReadPool` (PostgreSQL role with SELECT-only privileges).
 */
export const TELEMETRY_OPENAI_TOOLS = [
  {
    type: "function",
    function: {
      name: "list_telemetry_channels",
      description:
        "Lists available TimescaleDB telemetry tables/hypertables and their numeric sensor columns (e.g., inverter temperature, motor RPM, pack voltage, wheel speeds) in the telemetry schema.",
      parameters: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "query_telemetry_metric_summary",
      description:
        "Computes time-bucketed statistics (AVG, MIN, MAX, sample count) for a specific telemetry sensor column over a bounded lookback window using TimescaleDB time_bucket().",
      parameters: {
        type: "object",
        properties: {
          table_name: {
            type: "string",
            description: "Name of the telemetry table or hypertable (from list_telemetry_channels).",
          },
          metric_column: {
            type: "string",
            description: "Exact numeric sensor column name (e.g., inverter_temp_c, dc_bus_voltage).",
          },
          time_column: {
            type: "string",
            description: "Timestamp column name (defaults to 'time' or 'ts').",
            default: "time",
          },
          lookback_minutes: {
            type: "integer",
            description: "How many minutes back from the latest sample to analyze (1 to 10080).",
            default: 60,
          },
          bucket_seconds: {
            type: "integer",
            description: "TimescaleDB time_bucket width in seconds (e.g., 10, 60, 300).",
            default: 60,
          },
        },
        required: ["table_name", "metric_column"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "query_telemetry_threshold_events",
      description:
        "Finds recent timestamps where a telemetry sensor exceeded or dropped below a safe engineering threshold (e.g., BAMOCAR inverter temp > 80C or LV battery < 11.8V).",
      parameters: {
        type: "object",
        properties: {
          table_name: {
            type: "string",
            description: "Name of the telemetry table or hypertable.",
          },
          metric_column: {
            type: "string",
            description: "Numeric sensor column name.",
          },
          time_column: {
            type: "string",
            description: "Timestamp column name (defaults to 'time').",
            default: "time",
          },
          operator: {
            type: "string",
            enum: [">", ">=", "<", "<="],
            description: "Comparison operator.",
          },
          threshold: {
            type: "number",
            description: "Numeric threshold value.",
          },
          lookback_minutes: {
            type: "integer",
            description: "Lookback window in minutes from latest data point.",
            default: 120,
          },
        },
        required: ["table_name", "metric_column", "operator", "threshold"],
        additionalProperties: false,
      },
    },
  },
];
