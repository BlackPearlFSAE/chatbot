const API_BASE = window.location.pathname.startsWith(import.meta.env.BASE_URL)
  ? `${import.meta.env.BASE_URL}api`
  : "/api";

async function handleResponse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchHealth() {
  const res = await fetch(`${API_BASE}/health`);
  return res.json();
}

export async function fetchSessions() {
  const res = await fetch(`${API_BASE}/chat/sessions`);
  return handleResponse(res);
}

export async function fetchSessionMessages(sessionId) {
  const res = await fetch(`${API_BASE}/chat/sessions/${sessionId}/messages`);
  return handleResponse(res);
}

export async function deleteSession(sessionId) {
  const res = await fetch(`${API_BASE}/chat/sessions/${sessionId}`, {
    method: "DELETE",
  });
  return handleResponse(res);
}

export async function sendChatMessage({
  sessionId,
  message,
  categoryFilter,
  enableTelemetryTools,
}) {
  const res = await fetch(`${API_BASE}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sessionId: sessionId || null,
      message,
      categoryFilter: categoryFilter === "ALL" ? null : categoryFilter,
      enableTelemetryTools,
    }),
  });
  return handleResponse(res);
}

export async function fetchDocuments() {
  const res = await fetch(`${API_BASE}/documents`);
  return handleResponse(res);
}

export async function uploadDocument({ file, title, category }) {
  const formData = new FormData();
  formData.append("file", file);
  if (title) formData.append("title", title);
  if (category) formData.append("category", category);

  const res = await fetch(`${API_BASE}/documents/ingest`, {
    method: "POST",
    body: formData,
  });
  return handleResponse(res);
}

export async function deleteDocument(documentId) {
  const res = await fetch(`${API_BASE}/documents/${documentId}`, {
    method: "DELETE",
  });
  return handleResponse(res);
}
