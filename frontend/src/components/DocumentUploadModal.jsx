import React, { useState } from "react";
import { X, Upload, Trash2, FileText, CheckCircle2, AlertCircle } from "lucide-react";
import { deleteDocument, uploadDocument } from "../services/api.js";

const CATEGORIES = [
  { value: "BAMOCAR", label: "BAMOCAR / Inverter" },
  { value: "CAN_PROTOCOL", label: "CAN Protocol / DBC" },
  { value: "SENSOR_DATASHEET", label: "Sensor Datasheet" },
  { value: "WIRING_DIAGRAM", label: "Wiring Diagram / Pinout" },
  { value: "RULEBOOK", label: "Formula Student Rulebook" },
  { value: "GENERAL", label: "General Technical Doc" },
];

export default function DocumentUploadModal({
  isOpen,
  onClose,
  documents,
  onDocumentsChanged,
}) {
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("BAMOCAR");
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!file) return;

    setUploading(true);
    setFeedback(null);
    try {
      const res = await uploadDocument({ file, title, category });
      setFeedback({ type: "success", text: res.message });
      setFile(null);
      setTitle("");
      await onDocumentsChanged();
    } catch (err) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(docId) {
    try {
      await deleteDocument(docId);
      await onDocumentsChanged();
    } catch (err) {
      setFeedback({ type: "error", text: err.message });
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>BlackPearl Technical Knowledge Base</h2>
            <p>Upload PDF, Markdown, or TXT manuals for pgvector RAG retrieval</p>
          </div>
          <button className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form className="upload-form" onSubmit={handleSubmit}>
          <div className="form-row">
            <label>
              Document Title (optional)
              <input
                type="text"
                placeholder="e.g., BAMOCAR D3 Hardware & CAN Manual"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>

            <label>
              Subsystem Category
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="file-dropzone">
            <Upload size={20} />
            <span>
              {file ? `${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)` : "Select PDF, MD, or TXT datasheet (max 50MB)"}
            </span>
            <input
              type="file"
              accept=".pdf,.md,.txt,application/pdf,text/plain,text/markdown"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>

          {feedback && (
            <div className={`alert ${feedback.type === "success" ? "alert-success" : "alert-error"}`}>
              {feedback.type === "success" ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
              <span>{feedback.text}</span>
            </div>
          )}

          <button type="submit" className="btn-primary" disabled={!file || uploading}>
            {uploading ? "Parsing, Chunking & Embedding..." : "Ingest into Knowledge Base"}
          </button>
        </form>

        <div className="doc-list-section">
          <h3>Indexed Documents ({documents.length})</h3>
          {documents.length === 0 ? (
            <p className="muted-text">No technical documents ingested yet.</p>
          ) : (
            <div className="doc-list">
              {documents.map((doc) => (
                <div key={doc.id} className="doc-row">
                  <FileText size={16} className="doc-icon" />
                  <div className="doc-info">
                    <div className="doc-title">{doc.title}</div>
                    <div className="doc-meta">
                      <span className="tag">{doc.category}</span>
                      <span>{doc.page_count} pages</span>
                      <span>•</span>
                      <span>{doc.chunk_count} chunks</span>
                    </div>
                  </div>
                  <button
                    className="icon-btn-danger"
                    title="Delete document and vectors"
                    onClick={() => handleDelete(doc.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
