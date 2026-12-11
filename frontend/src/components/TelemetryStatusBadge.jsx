import React from "react";
import { Activity, Database, Cpu } from "lucide-react";

export default function TelemetryStatusBadge({ health }) {
  const aiOk = health?.database?.aiDatabase && health?.database?.pgvectorReady;
  const telemetryOk = health?.database?.telemetryDatabase;

  return (
    <div className="status-pills">
      <span className={`pill ${aiOk ? "pill-ok" : "pill-warn"}`} title="pgvector RAG Database">
        <Database size={13} />
        <span>pgvector {aiOk ? "Ready" : "Offline"}</span>
      </span>
      <span
        className={`pill ${telemetryOk ? "pill-ok" : "pill-warn"}`}
        title="Read-Only TimescaleDB Telemetry Pool"
      >
        <Activity size={13} />
        <span>Timescale RO {telemetryOk ? "Connected" : "Offline"}</span>
      </span>
      {health?.models?.chat && (
        <span className="pill pill-neutral" title="Active OpenAI Model">
          <Cpu size={13} />
          <span>{health.models.chat}</span>
        </span>
      )}
    </div>
  );
}
