#!/usr/bin/env bash
set -euo pipefail

AI_USER="${AI_DB_USER:-formula_ai_app}"
AI_PASS="${AI_DB_PASSWORD:-change_me_ai_app_password_2026}"
RO_USER="${TELEMETRY_RO_USER:-formula_ai_telemetry_ro}"
RO_PASS="${TELEMETRY_RO_PASSWORD:-change_me_readonly_telemetry_password_2026}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v ai_user="$AI_USER" \
  -v ai_pass="$AI_PASS" \
  -v ro_user="$RO_USER" \
  -v ro_pass="$RO_PASS" <<'EOSQL'
CREATE SCHEMA IF NOT EXISTS telemetry;

SELECT format(
  'CREATE ROLE %I WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE',
  :'ai_user', :'ai_pass'
)
WHERE NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = :'ai_user') \gexec

SELECT format(
  'CREATE ROLE %I WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE',
  :'ro_user', :'ro_pass'
)
WHERE NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = :'ro_user') \gexec

SELECT format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), :'ai_user') \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), :'ro_user') \gexec

-- AI App Role: Read/Write ONLY inside 'formula_ai' schema
SELECT format('GRANT USAGE ON SCHEMA public TO %I', :'ai_user') \gexec
SELECT format('GRANT USAGE, CREATE ON SCHEMA formula_ai TO %I', :'ai_user') \gexec
SELECT format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA formula_ai TO %I', :'ai_user') \gexec
SELECT format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA formula_ai TO %I', :'ai_user') \gexec
SELECT format('ALTER DEFAULT PRIVILEGES IN SCHEMA formula_ai GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO %I', :'ai_user') \gexec

-- Telemetry Read-Only Role: Strictly SELECT-only on 'telemetry' schema
SELECT format('GRANT USAGE ON SCHEMA telemetry TO %I', :'ro_user') \gexec
SELECT format('GRANT SELECT ON ALL TABLES IN SCHEMA telemetry TO %I', :'ro_user') \gexec
SELECT format('ALTER DEFAULT PRIVILEGES IN SCHEMA telemetry GRANT SELECT ON TABLES TO %I', :'ro_user') \gexec
SELECT format('ALTER ROLE %I SET default_transaction_read_only = on', :'ro_user') \gexec
EOSQL
