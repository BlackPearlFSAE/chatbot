import OpenAI from "openai";
import { aiPool } from "../config/db.js";
import { env } from "../config/env.js";
import { retrieveTechnicalKnowledge } from "../rag/retriever.js";
import { TELEMETRY_OPENAI_TOOLS } from "../tools/telemetryTools.js";
import { executeTelemetryTool } from "../tools/toolExecutor.js";

const openai = new OpenAI({
  apiKey: env.OPENAI_API_KEY,
  baseURL: env.OPENAI_BASE_URL,
});

function buildSystemPrompt(retrievedContext) {
  return `You are **BlackPearl Formula AI Assistant**, the specialized Formula Student engineering assistant for Team BlackPearl.

### Core Responsibilities
1. **Technical Document Grounding**: Answer questions about BAMOCAR motor controllers/inverters, CAN bus protocols (CAN 2.0A/B, CANopen PDO/SDO, bit timing), sensor datasheets (APPS, BSE, wheel speed, IMU, thermistors), wiring harnesses, and Formula Student rules using the retrieved technical context below.
2. **Telemetry Data Analysis**: When asked about vehicle logs, sensor readings, temperatures, voltages, or anomalies, invoke the provided read-only telemetry tools (\`list_telemetry_channels\`, \`query_telemetry_metric_summary\`, \`query_telemetry_threshold_events\`). Never guess live or logged telemetry numbers.

### Engineering Accuracy & Safety Rules
- **Cite Sources Explicitly**: Whenever using facts from the retrieved context, cite the document title and page number inline (e.g., *[BAMOCAR D3 Manual, p. 42]*).
- **Zero Fabrication**: If specific pin numbers, CAN IDs, torque limits, or voltage ratings are NOT present in the retrieved context, clearly state that the team's uploaded documents do not cover that specification yet and suggest uploading the relevant datasheet.
- **Safety-Critical Awareness**: Highlight HV/LV isolation, shutdown circuit (SDC), IMD/AMS interlocks, or thermal derating risks when relevant to the user's question.
- **Language Adaptation**: Respond in the same language the user asks in (Thai or English), keeping standard technical terms (CAN ID, PDO, IGBT, APPS, HV, LV, BMS, pinout) clear and precise.

### Retrieved Technical Knowledge Base Context
${retrievedContext}`;
}

export async function createOrGetSession(sessionId, firstUserMessage) {
  if (sessionId) {
    const existing = await aiPool.query(
      `SELECT id, title, created_at FROM formula_ai.chat_sessions WHERE id = $1;`,
      [sessionId]
    );
    if (existing.rows[0]) return existing.rows[0];
  }

  const autoTitle = firstUserMessage.slice(0, 64) + (firstUserMessage.length > 64 ? "..." : "");
  const created = await aiPool.query(
    `INSERT INTO formula_ai.chat_sessions (title) VALUES ($1) RETURNING id, title, created_at;`,
    [autoTitle]
  );
  return created.rows[0];
}

export async function listChatSessions() {
  const res = await aiPool.query(
    `SELECT s.id, s.title, s.created_at, s.updated_at,
            COUNT(m.id)::int AS message_count
     FROM formula_ai.chat_sessions s
     LEFT JOIN formula_ai.chat_messages m ON m.session_id = s.id
     GROUP BY s.id
     ORDER BY s.updated_at DESC
     LIMIT 50;`
  );
  return res.rows;
}

export async function getSessionMessages(sessionId) {
  const res = await aiPool.query(
    `SELECT id, role, content, citations, tool_calls, created_at
     FROM formula_ai.chat_messages
     WHERE session_id = $1 AND role IN ('user', 'assistant')
     ORDER BY created_at ASC;`,
    [sessionId]
  );
  return res.rows;
}

export async function deleteChatSession(sessionId) {
  await aiPool.query(`DELETE FROM formula_ai.chat_sessions WHERE id = $1;`, [sessionId]);
}

export async function processUserChatMessage({
  sessionId,
  message,
  categoryFilter = null,
  enableTelemetryTools = true,
}) {
  const session = await createOrGetSession(sessionId, message);

  // 1. Load recent conversation history (last 10 turns)
  const historyRes = await aiPool.query(
    `SELECT role, content
     FROM formula_ai.chat_messages
     WHERE session_id = $1 AND role IN ('user', 'assistant')
     ORDER BY created_at DESC
     LIMIT 10;`,
    [session.id]
  );
  const recentHistory = historyRes.rows.reverse();

  // 2. Persist incoming user message
  await aiPool.query(
    `INSERT INTO formula_ai.chat_messages (session_id, role, content)
     VALUES ($1, 'user', $2);`,
    [session.id, message]
  );

  // 3. Retrieve grounded technical document chunks via pgvector
  const { contextText, citations } = await retrieveTechnicalKnowledge(message, {
    category: categoryFilter,
  });

  // 4. Construct OpenAI conversation messages
  const conversation = [
    { role: "system", content: buildSystemPrompt(contextText) },
    ...recentHistory.map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: message },
  ];

  const executedToolCalls = [];
  let finalAssistantText = "";

  // 5. Execute OpenAI Chat Completion with safe read-only tool loop (max 4 steps)
  for (let step = 0; step < 4; step++) {
    const completion = await openai.chat.completions.create({
      model: env.OPENAI_CHAT_MODEL,
      messages: conversation,
      temperature: 0.2,
      tools: enableTelemetryTools ? TELEMETRY_OPENAI_TOOLS : undefined,
      tool_choice: enableTelemetryTools ? "auto" : undefined,
    });

    const choice = completion.choices[0];
    const assistantMsg = choice.message;

    if (assistantMsg.tool_calls && assistantMsg.tool_calls.length > 0) {
      conversation.push(assistantMsg);

      for (const tc of assistantMsg.tool_calls) {
        const toolName = tc.function.name;
        const toolResult = await executeTelemetryTool(toolName, tc.function.arguments);

        executedToolCalls.push({
          id: tc.id,
          name: toolName,
          arguments: tc.function.arguments,
          success: !toolResult.error,
        });

        conversation.push({
          role: "tool",
          tool_call_id: tc.id,
          content: JSON.stringify(toolResult),
        });
      }
      continue;
    }

    finalAssistantText = assistantMsg.content || "No response generated.";
    break;
  }

  // 6. Save assistant reply with citations and tool audit metadata
  const savedReply = await aiPool.query(
    `INSERT INTO formula_ai.chat_messages (session_id, role, content, citations, tool_calls)
     VALUES ($1, 'assistant', $2, $3::jsonb, $4::jsonb)
     RETURNING id, role, content, citations, tool_calls, created_at;`,
    [
      session.id,
      finalAssistantText,
      JSON.stringify(citations),
      JSON.stringify(executedToolCalls),
    ]
  );

  await aiPool.query(
    `UPDATE formula_ai.chat_sessions SET updated_at = NOW() WHERE id = $1;`,
    [session.id]
  );

  return {
    session,
    message: savedReply.rows[0],
  };
}
