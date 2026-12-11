import React, { useEffect, useRef, useState } from "react";
import { Send, Sparkles, Database, Filter } from "lucide-react";
import MessageBubble from "./MessageBubble.jsx";
import TelemetryStatusBadge from "./TelemetryStatusBadge.jsx";

const STARTER_PROMPTS = [
  "อธิบายลำดับการ Enable และ CANopen PDO mapping ของ BAMOCAR D3",
  "ตรวจสอบ Pinout ของ APPS (Accelerator Pedal Position Sensor) และเงื่อนไข Plausibility",
  "ช่วยสรุป Channel ข้อมูล Telemetry ทั้งหมดที่มีใน TimescaleDB ตอนนี้",
  "วิเคราะห์ค่าอุณหภูมิ Inverter สูงสุดและค่าเฉลี่ยในรอบ 60 นาทีล่าสุดจาก Telemetry",
];

export default function ChatWindow({
  messages,
  sending,
  onSendMessage,
  health,
  onOpenDocsModal,
}) {
  const [input, setInput] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [enableTelemetryTools, setEnableTelemetryTools] = useState(true);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;
    setInput("");
    await onSendMessage({
      message: trimmed,
      categoryFilter,
      enableTelemetryTools,
    });
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  }

  return (
    <main className="chat-main">
      <header className="topbar">
        <div className="topbar-left">
          <h1>BlackPearl Engineering Copilot</h1>
          <span className="topbar-sub">Technical Manuals RAG + Read-Only TimescaleDB</span>
        </div>
        <TelemetryStatusBadge health={health} />
      </header>

      <div className="messages-container">
        {messages.length === 0 ? (
          <div className="welcome-panel">
            <div className="welcome-badge">
              <Sparkles size={16} />
              <span>Team BlackPearl • Formula Student AI</span>
            </div>
            <h2>สอบถามข้อมูลเทคนิคของรถแข่งและวิเคราะห์ Telemetry</h2>
            <p>
              อัปโหลดคู่มือ BAMOCAR, เอกสาร CAN Protocol, Sensor Datasheets หรือ Wiring Diagram
              เพื่อค้นหาคำตอบพร้อมเลขหน้าอ้างอิง และเชื่อมต่อข้อมูล TimescaleDB แบบ Read-Only
            </p>

            <div className="starter-grid">
              {STARTER_PROMPTS.map((prompt, idx) => (
                <button
                  key={idx}
                  className="starter-card"
                  onClick={() =>
                    onSendMessage({
                      message: prompt,
                      categoryFilter,
                      enableTelemetryTools,
                    })
                  }
                >
                  {prompt}
                </button>
              ))}
            </div>

            <button className="btn-secondary" onClick={onOpenDocsModal}>
              + Upload Technical PDFs to Knowledge Base
            </button>
          </div>
        ) : (
          messages.map((m) => <MessageBubble key={m.id} msg={m} />)
        )}

        {sending && (
          <div className="typing-indicator">
            Searching technical vectors & querying telemetry tools...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form className="composer-bar" onSubmit={handleSubmit}>
        <div className="composer-controls">
          <label className="control-chip">
            <Filter size={13} />
            <span>Doc Filter:</span>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="ALL">All Categories</option>
              <option value="BAMOCAR">BAMOCAR</option>
              <option value="CAN_PROTOCOL">CAN Protocol</option>
              <option value="SENSOR_DATASHEET">Sensor Datasheet</option>
              <option value="WIRING_DIAGRAM">Wiring Diagram</option>
              <option value="RULEBOOK">Rulebook</option>
            </select>
          </label>

          <label className="control-chip checkbox-chip">
            <input
              type="checkbox"
              checked={enableTelemetryTools}
              onChange={(e) => setEnableTelemetryTools(e.target.checked)}
            />
            <Database size={13} />
            <span>Enable Read-Only Telemetry Tools</span>
          </label>
        </div>

        <div className="composer-input-row">
          <textarea
            rows={2}
            placeholder="ถามเกี่ยวกับ BAMOCAR, CAN ID, Pinout, Sensor หรือสั่งวิเคราะห์ข้อมูล Telemetry..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
          />
          <button type="submit" className="send-btn" disabled={!input.trim() || sending}>
            <Send size={18} />
          </button>
        </div>
      </form>
    </main>
  );
}
