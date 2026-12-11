import React, { useCallback, useEffect, useState } from "react";
import Sidebar from "./components/Sidebar.jsx";
import ChatWindow from "./components/ChatWindow.jsx";
import DocumentUploadModal from "./components/DocumentUploadModal.jsx";
import {
  deleteSession,
  fetchDocuments,
  fetchHealth,
  fetchSessionMessages,
  fetchSessions,
  sendChatMessage,
} from "./services/api.js";

export default function App() {
  const [health, setHealth] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [sending, setSending] = useState(false);
  const [docsModalOpen, setDocsModalOpen] = useState(false);

  const loadInitialData = useCallback(async () => {
    try {
      const [h, s, d] = await Promise.all([
        fetchHealth(),
        fetchSessions(),
        fetchDocuments(),
      ]);
      setHealth(h);
      setSessions(s.sessions || []);
      setDocuments(d.documents || []);
    } catch (err) {
      console.error("Initialization error:", err);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  async function handleSelectSession(sessionId) {
    setActiveSessionId(sessionId);
    try {
      const res = await fetchSessionMessages(sessionId);
      setMessages(res.messages || []);
    } catch (err) {
      console.error("Failed to load messages:", err);
    }
  }

  function handleNewChat() {
    setActiveSessionId(null);
    setMessages([]);
  }

  async function handleDeleteSession(sessionId) {
    try {
      await deleteSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      if (activeSessionId === sessionId) {
        handleNewChat();
      }
    } catch (err) {
      console.error("Failed to delete session:", err);
    }
  }

  async function handleSendMessage({ message, categoryFilter, enableTelemetryTools }) {
    const tempUserMsg = {
      id: `temp-${Date.now()}`,
      role: "user",
      content: message,
      citations: [],
      tool_calls: [],
    };
    setMessages((prev) => [...prev, tempUserMsg]);
    setSending(true);

    try {
      const res = await sendChatMessage({
        sessionId: activeSessionId,
        message,
        categoryFilter,
        enableTelemetryTools,
      });

      if (!activeSessionId && res.session?.id) {
        setActiveSessionId(res.session.id);
      }

      setMessages((prev) => [...prev, res.message]);
      const updatedSessions = await fetchSessions();
      setSessions(updatedSessions.sessions || []);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: `**Error:** ${err.message}`,
          citations: [],
          tool_calls: [],
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  async function refreshDocuments() {
    const res = await fetchDocuments();
    setDocuments(res.documents || []);
  }

  return (
    <div className="app-shell">
      <Sidebar
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelectSession={handleSelectSession}
        onNewChat={handleNewChat}
        onDeleteSession={handleDeleteSession}
        documentsCount={documents.length}
        onOpenDocsModal={() => setDocsModalOpen(true)}
      />

      <ChatWindow
        messages={messages}
        sending={sending}
        onSendMessage={handleSendMessage}
        health={health}
        onOpenDocsModal={() => setDocsModalOpen(true)}
      />

      <DocumentUploadModal
        isOpen={docsModalOpen}
        onClose={() => setDocsModalOpen(false)}
        documents={documents}
        onDocumentsChanged={refreshDocuments}
      />
    </div>
  );
}
