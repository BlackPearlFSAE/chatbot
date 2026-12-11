-- ==============================================================================
-- 01_init_formula_ai.sql
-- Safe, idempotent setup for Formula AI Assistant (Team BlackPearl)
-- Creates an isolated 'formula_ai' schema so existing TimescaleDB tables/data
-- in 'public' or 'telemetry' schemas are NEVER modified or endangered.
-- ==============================================================================

-- 1. Enable required extensions safely
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. Create isolated schema for AI knowledge base & chat persistence
CREATE SCHEMA IF NOT EXISTS formula_ai;

-- 3. Technical Documents Registry
CREATE TABLE IF NOT EXISTS formula_ai.documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    category VARCHAR(64) NOT NULL DEFAULT 'GENERAL',
    original_filename VARCHAR(255) NOT NULL,
    file_hash VARCHAR(64) UNIQUE NOT NULL,
    page_count INTEGER NOT NULL DEFAULT 1,
    chunk_count INTEGER NOT NULL DEFAULT 0,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_formula_ai_documents_category
    ON formula_ai.documents(category);

-- 4. Document Chunks + Vector Embeddings (1536 dims for text-embedding-3-small)
CREATE TABLE IF NOT EXISTS formula_ai.document_chunks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID NOT NULL REFERENCES formula_ai.documents(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    page_number INTEGER NOT NULL DEFAULT 1,
    section_hint VARCHAR(255),
    content TEXT NOT NULL,
    token_estimate INTEGER NOT NULL DEFAULT 0,
    embedding vector(1536) NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (document_id, chunk_index)
);

-- HNSW index for fast cosine similarity search (<=>)
CREATE INDEX IF NOT EXISTS idx_formula_ai_chunks_embedding_hnsw
    ON formula_ai.document_chunks
    USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

CREATE INDEX IF NOT EXISTS idx_formula_ai_chunks_doc_id
    ON formula_ai.document_chunks(document_id);

-- 5. Chat Sessions
CREATE TABLE IF NOT EXISTS formula_ai.chat_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL DEFAULT 'New Engineering Session',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Chat Messages (Stores conversation, citations, and tool execution metadata)
CREATE TABLE IF NOT EXISTS formula_ai.chat_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID NOT NULL REFERENCES formula_ai.chat_sessions(id) ON DELETE CASCADE,
    role VARCHAR(32) NOT NULL CHECK (role IN ('system', 'user', 'assistant', 'tool')),
    content TEXT NOT NULL,
    citations JSONB NOT NULL DEFAULT '[]'::jsonb,
    tool_calls JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_formula_ai_messages_session
    ON formula_ai.chat_messages(session_id, created_at ASC);

-- 7. Telemetry & Tool Execution Audit Log
CREATE TABLE IF NOT EXISTS formula_ai.tool_audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tool_name VARCHAR(128) NOT NULL,
    sanitized_args JSONB NOT NULL DEFAULT '{}'::jsonb,
    row_count INTEGER NOT NULL DEFAULT 0,
    execution_ms INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'SUCCESS',
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
