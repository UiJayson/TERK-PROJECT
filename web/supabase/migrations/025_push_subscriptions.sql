-- Phone alerts for owners. Additive only.
-- Apply this file manually in the Supabase SQL editor. It does not remove or rewrite existing rows.
--
-- One row per browser endpoint. The private key never lives here; only the
-- browser's push endpoint and its public encryption keys.

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  user_id      TEXT NOT NULL,
  endpoint     TEXT NOT NULL,
  p256dh       TEXT NOT NULL,
  auth         TEXT NOT NULL,
  user_agent   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, endpoint)
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_workspace
  ON push_subscriptions (workspace_id);

ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
