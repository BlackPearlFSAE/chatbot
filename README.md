# Formula AI Assistant — Team BlackPearl (Formula Student)

Full-stack AI Engineering Copilot built for **Team BlackPearl**, designed to answer technical questions from team engineering documentation (BAMOCAR Motor Controller, CAN Protocol, Sensor Datasheets, Wiring Diagrams, Rulebooks) via **pgvector RAG**, and safely analyze vehicle **TimescaleDB Telemetry** using strictly read-only, whitelisted function-calling tools.

---

## 1. System Architecture & Security Model

```text
+-------------------------------------------------------------------+
| Linux VM Host                                                     |
|                                                                   |
|  [Browser] ---> :8080 [Nginx Reverse Proxy + React Vite UI]       |
|                              |                                    |
|                              | /api/*                             |
|                              v                                    |
|                  [Node.js + Express Backend]                      |
|                    |          |           |                       |
|       OpenAI API <-+          |           +-> Read-Only Pool      |
|   (Chat & Embeddings)         |            (formula_ai_telemetry_ro)
|                               v                       |           |
|                 [TimescaleDB + pgvector]              |           |
|                  ├── schema: formula_ai (RW)          |           |
|                  └── schema: telemetry  (SELECT-only) <-----------+
+-------------------------------------------------------------------+
```

### Key Safeguards
1. **Zero Direct LLM Access to Database**: OpenAI never receives database credentials and never generates raw SQL. Telemetry queries are executed exclusively through strictly typed, Zod-validated, parameterized functions (`list_telemetry_channels`, `query_telemetry_metric_summary`, `query_telemetry_threshold_events`) after verifying table/column names against `information_schema`.
2. **Non-Destructive TimescaleDB Isolation**:
   - All RAG documents, vector chunks, chat sessions, and tool audit logs live in a dedicated PostgreSQL schema (`formula_ai`).
   - Existing TimescaleDB hypertables and telemetry schemas are untouched.
   - The telemetry connection pool authenticates as `formula_ai_telemetry_ro` with `default_transaction_read_only = on` and `SELECT`-only grants.
3. **VM Disk Optimization**: Inference and embeddings run via OpenAI API (`gpt-4o-mini` + `text-embedding-3-small`), keeping Docker images lightweight without multi-gigabyte local GPU/LLM weights.

---

## 2. Project Directory Structure

```text
formula-ai-assistant/
├── docker-compose.yml              # Multi-container orchestration (db, backend, frontend/nginx)
├── .env.example                    # Environment variable template for secrets
├── nginx/
│   └── nginx.conf                  # Reverse proxy (/api -> backend) & static React SPA server
├── database/
│   └── init/
│       ├── 01_init_formula_ai.sql  # pgvector extension + isolated formula_ai schema & HNSW index
│       └── 02_telemetry_readonly_role.sh # Least-privilege DB roles
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   └── src/
│       ├── server.js               # Express app, Helmet, CORS, Rate Limiting
│       ├── config/                 # Zod env validation & dual pg pools (aiPool + telemetryReadPool)
│       ├── rag/                    # PDF page parser, technical chunker, OpenAI embedder, pgvector store
│       ├── tools/                  # Whitelisted read-only TimescaleDB telemetry tools & audit logger
│       ├── services/               # Chat orchestrator (RAG retrieval + OpenAI tool loop)
│       ├── routes/                 # /api/health, /api/chat, /api/documents, /api/telemetry
│       └── scripts/                # CLI batch document ingestion script
└── frontend/
    ├── Dockerfile                  # Multi-stage Vite build -> Nginx Alpine
    ├── vite.config.js
    └── src/
        ├── App.jsx
        ├── services/api.js
        └── components/             # Sidebar, ChatWindow, MessageBubble, DocumentUploadModal
```

---

## 3. Quick Start & Linux VM Deployment

### Step 1: Transfer & Configure Environment Variables
```bash
unzip formula-ai-assistant.zip
cd formula-ai-assistant
cp .env.example .env
nano .env
```
Set strong passwords and your real `OPENAI_API_KEY` in `.env`.

### Step 2: Launch with Docker Compose
```bash
docker compose up -d --build
```
Verify container health:
```bash
docker compose ps
curl http://localhost:8080/api/health
```
Open `http://<YOUR_VM_IP>:8080` in your browser.

---

## 4. Connecting to an Existing TimescaleDB Instance on the VM

If your Linux VM **already runs a TimescaleDB container/service** with live telemetry data and you want zero risk to existing data:

1. **Apply the non-destructive schema & read-only role scripts** to your existing TimescaleDB database:
   ```bash
   psql -h localhost -U postgres -d your_existing_db -f database/init/01_init_formula_ai.sql
   psql -h localhost -U postgres -d your_existing_db -f database/init/02_telemetry_readonly_role.sh
   ```
   *(Ensure `pgvector` is installed on your PostgreSQL 16 host, e.g., `apt install postgresql-16-pgvector` or using `timescale/timescaledb-ha:pg16`.)*
2. **Grant read-only `SELECT` on your existing telemetry tables/hypertables**:
   ```sql
   GRANT USAGE ON SCHEMA telemetry TO formula_ai_telemetry_ro;
   GRANT SELECT ON ALL TABLES IN SCHEMA telemetry TO formula_ai_telemetry_ro;
   ```
3. **Update `.env`** so `DATABASE_URL` and `TELEMETRY_READONLY_DATABASE_URL` point to `host.docker.internal` (or your DB container network) and start only `backend` and `frontend`:
   ```bash
   docker compose up -d --build backend frontend
   ```

---

## 5. Ingesting Technical Documents (RAG)

### Option A: Via Web UI
Click **Technical Docs** in the left sidebar -> select a category (`BAMOCAR`, `CAN_PROTOCOL`, `SENSOR_DATASHEET`, `WIRING_DIAGRAM`, `RULEBOOK`) -> upload `.pdf`, `.md`, or `.txt` files.

### Option B: Bulk Ingestion via CLI on Linux VM
Copy a folder of datasheets into the backend container and run the batch ingestion script:
```bash
docker cp ./team-datasheets blackpearl-ai-backend:/tmp/team-datasheets
docker exec -it blackpearl-ai-backend node src/scripts/ingestDirectory.js /tmp/team-datasheets BAMOCAR
docker exec -it blackpearl-ai-backend rm -rf /tmp/team-datasheets
```

---

## 6. Safe Docker Volume Backup & Maintenance

- **Database Volume (`blackpearl_pgdata`)**: Never run `docker compose down -v` in production, as `-v` deletes named volumes.
- **Create a logical backup of the AI knowledge base**:
  ```bash
  docker exec blackpearl-timescaledb pg_dump -U blackpearl_admin -n formula_ai blackpearl_db > backup_formula_ai_$(date +%F).sql
  ```
