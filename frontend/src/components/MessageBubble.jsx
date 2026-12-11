import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { BookOpen, Wrench, ChevronDown, ChevronUp, Bot, User } from "lucide-react";

export default function MessageBubble({ msg }) {
  const [showSources, setShowSources] = useState(false);
  const isUser = msg.role === "user";
  const citations = Array.isArray(msg.citations) ? msg.citations : [];
  const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];

  return (
    <div className={`message-row ${isUser ? "user-row" : "assistant-row"}`}>
      <div className={`avatar ${isUser ? "avatar-user" : "avatar-ai"}`}>
        {isUser ? <User size={16} /> : <Bot size={16} />}
      </div>

      <div className={`message-card ${isUser ? "user-card" : "assistant-card"}`}>
        {toolCalls.length > 0 && (
          <div className="tool-badges">
            {toolCalls.map((tc, idx) => (
              <span key={idx} className="tool-badge">
                <Wrench size={12} />
                <span>Telemetry Tool: {tc.name}</span>
              </span>
            ))}
          </div>
        )}

        <div className="markdown-body">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
        </div>

        {!isUser && citations.length > 0 && (
          <div className="citations-box">
            <button
              className="citations-toggle"
              onClick={() => setShowSources((prev) => !prev)}
            >
              <BookOpen size={13} />
              <span>{citations.length} Technical Reference(s) Retrieved</span>
              {showSources ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            {showSources && (
              <div className="citations-list">
                {citations.map((c) => (
                  <div key={c.chunkId || c.refId} className="citation-item">
                    <div className="citation-header">
                      <strong>
                        [{c.refId}] {c.title}
                      </strong>
                      <span className="citation-meta">
                        {c.category} • Page {c.pageNumber} • {(c.similarity * 100).toFixed(0)}% match
                      </span>
                    </div>
                    <p className="citation-excerpt">{c.excerpt}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
