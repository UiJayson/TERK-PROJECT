-- Idempotent ensure for tables the signed-in agent test touches.
-- Safe when 002 / 016 / 020 already ran, and repairs a database that was
-- baselined without those CREATE statements. Policies are not repeated here
-- because CREATE POLICY is not idempotent; RLS enable is.

CREATE TABLE IF NOT EXISTS tenant_modules (
  workspace_id TEXT NOT NULL,
  module_id    TEXT NOT NULL,
  version      TEXT NOT NULL,
  installed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, module_id)
);

CREATE INDEX IF NOT EXISTS idx_tenant_modules_workspace
  ON tenant_modules (workspace_id);

CREATE TABLE IF NOT EXISTS ecommerce_settings (
  workspace_id TEXT PRIMARY KEY,
  currency     TEXT NOT NULL DEFAULT 'USD',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ecommerce_orders (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending',
  total        NUMERIC(12, 2),
  currency     TEXT NOT NULL DEFAULT 'USD',
  customer_ref TEXT,
  metadata     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ecommerce_orders_workspace
  ON ecommerce_orders (workspace_id, created_at DESC);

CREATE TABLE IF NOT EXISTS appointments_settings (
  workspace_id     TEXT PRIMARY KEY,
  slot_minutes     INTEGER NOT NULL DEFAULT 60,
  lead_time_hours  INTEGER NOT NULL DEFAULT 1,
  timezone         TEXT NOT NULL DEFAULT 'UTC',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending',
  retry_count INT NOT NULL DEFAULT 0,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_events_pending
  ON events(workspace_id, status, created_at)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_events_workspace
  ON events(workspace_id, created_at DESC);

CREATE TABLE IF NOT EXISTS customer_profiles (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  phone TEXT,
  email TEXT,
  name TEXT,
  preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  lead_score INTEGER NOT NULL DEFAULT 0,
  lead_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customer_profiles_workspace ON customer_profiles(workspace_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_profiles_workspace_phone
  ON customer_profiles(workspace_id, phone) WHERE phone IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_profiles_workspace_email
  ON customer_profiles(workspace_id, email) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS conversation_memory (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES customer_profiles(id) ON DELETE CASCADE,
  channel TEXT NOT NULL,
  session_id TEXT NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT now(),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_conversation_memory_lookup
  ON conversation_memory(workspace_id, customer_id, channel, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_conversation_memory_session
  ON conversation_memory(workspace_id, session_id, timestamp DESC);

ALTER TABLE tenant_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE ecommerce_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE ecommerce_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversation_memory ENABLE ROW LEVEL SECURITY;
