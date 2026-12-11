import React from "react";
import {
  Plus,
  MessageSquare,
  Trash2,
  FileText,
  Gauge,
  FolderUp,
} from "lucide-react";

export default function Sidebar({
  sessions,
  activeSessionId,
  onSelectSession,
  onNewChat,
  onDeleteSession,
  documentsCount,
  onOpenDocsModal,
}) {
  return (
    <aside className="sidebar">
      <div className="brand-header">
        <div className="brand-logo">
          <Gauge size={22} />
        </div>
        <div>
          <div className="brand-title">BLACKPEARL</div>
          <div className="brand-subtitle">Formula AI Assistant</div>
        </div>
      </div>

      <button className="btn-primary full-width" onClick={onNewChat}>
        <Plus size={16} />
        <span>New Engineering Chat</span>
      </button>

      <button className="btn-secondary full-width" onClick={onOpenDocsModal}>
        <FolderUp size={16} />
        <span>Technical Docs ({documentsCount})</span>
      </button>

      <div className="sidebar-section-label">Recent Sessions</div>

      <div className="session-list">
        {sessions.length === 0 ? (
          <div className="empty-sessions">
            No conversations yet. Ask about BAMOCAR, CAN IDs, wiring pinouts, or telemetry.
          </div>
        ) : (
          sessions.map((s) => (
            <div
              key={s.id}
              className={`session-item ${s.id === activeSessionId ? "active" : ""}`}
              onClick={() => onSelectSession(s.id)}
            >
              <MessageSquare size={14} className="session-icon" />
              <span className="session-title">{s.title}</span>
              <button
                className="icon-btn-danger"
                title="Delete session"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteSession(s.id);
                }}
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))
        )}
      </div>

      <div className="sidebar-footer">
        <FileText size={13} />
        <span>RAG + Read-Only TimescaleDB</span>
      </div>
    </aside>
  );
}
