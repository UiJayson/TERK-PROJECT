/**
 * Idempotent DDL for tables the chat path reads. Production was migrated by
 * hand and never applied every file under web/supabase/migrations, so a query
 * can raise 42P01 (undefined_table). These statements match the migrations
 * (CREATE TABLE IF NOT EXISTS) and are safe to run again. CREATE POLICY is
 * intentionally omitted — it is not idempotent.
 */

import { getSql } from "./db.ts";

let moduleSchema: Promise<void> | null = null;
let eventsSchema: Promise<void> | null = null;
let memorySchema: Promise<void> | null = null;

export function resetSchemaEnsureForTests(): void {
  moduleSchema = null;
  eventsSchema = null;
  memorySchema = null;
}

export function isUndefinedTable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? String((error as { code?: unknown }).code ?? "") : "";
  if (code === "42P01") return true;
  const message = "message" in error ? String((error as { message?: unknown }).message ?? "") : "";
  return /relation "[^"]+" does not exist/i.test(message);
}

async function enableRls(statement: Promise<unknown>, table: string): Promise<void> {
  try {
    await statement;
  } catch (error) {
    console.warn(`schema ensure: RLS skipped for ${table}:`, error);
  }
}

/** Migration 020 — module registry and the tables those modules own. */
export function ensureModuleSchema(): Promise<void> {
  if (!moduleSchema) {
    moduleSchema = createModuleSchema().catch((error) => {
      moduleSchema = null;
      throw error;
    });
  }
  return moduleSchema;
}

async function createModuleSchema(): Promise<void> {
  const db = getSql();
  await db`
    CREATE TABLE IF NOT EXISTS tenant_modules (
      workspace_id TEXT NOT NULL,
      module_id    TEXT NOT NULL,
      version      TEXT NOT NULL,
      installed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (workspace_id, module_id)
    )
  `;
  await db`
    CREATE INDEX IF NOT EXISTS idx_tenant_modules_workspace
      ON tenant_modules (workspace_id)
  `;
  await db`
    CREATE TABLE IF NOT EXISTS ecommerce_settings (
      workspace_id TEXT PRIMARY KEY,
      currency     TEXT NOT NULL DEFAULT 'USD',
      created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;
  await db`
    CREATE TABLE IF NOT EXISTS ecommerce_orders (
      id           TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      status       TEXT NOT NULL DEFAULT 'pending',
      total        NUMERIC(12, 2),
      currency     TEXT NOT NULL DEFAULT 'USD',
      customer_ref TEXT,
      metadata     JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;
  await db`
    CREATE INDEX IF NOT EXISTS idx_ecommerce_orders_workspace
      ON ecommerce_orders (workspace_id, created_at DESC)
  `;
  await db`
    CREATE TABLE IF NOT EXISTS appointments_settings (
      workspace_id     TEXT PRIMARY KEY,
      slot_minutes     INTEGER NOT NULL DEFAULT 60,
      lead_time_hours  INTEGER NOT NULL DEFAULT 1,
      timezone         TEXT NOT NULL DEFAULT 'UTC',
      created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;
  await enableRls(db`ALTER TABLE tenant_modules ENABLE ROW LEVEL SECURITY`, "tenant_modules");
  await enableRls(db`ALTER TABLE ecommerce_settings ENABLE ROW LEVEL SECURITY`, "ecommerce_settings");
  await enableRls(db`ALTER TABLE ecommerce_orders ENABLE ROW LEVEL SECURITY`, "ecommerce_orders");
  await enableRls(
    db`ALTER TABLE appointments_settings ENABLE ROW LEVEL SECURITY`,
    "appointments_settings",
  );
}

/** Migration 016 — first chat turn publishes conversation.started. */
export function ensureEventsSchema(): Promise<void> {
  if (!eventsSchema) {
    eventsSchema = createEventsSchema().catch((error) => {
      eventsSchema = null;
      throw error;
    });
  }
  return eventsSchema;
}

async function createEventsSchema(): Promise<void> {
  const db = getSql();
  await db`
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
    )
  `;
  await db`
    CREATE INDEX IF NOT EXISTS idx_events_pending
      ON events(workspace_id, status, created_at)
      WHERE status = 'pending'
  `;
  await db`
    CREATE INDEX IF NOT EXISTS idx_events_workspace
      ON events(workspace_id, created_at DESC)
  `;
  await enableRls(db`ALTER TABLE events ENABLE ROW LEVEL SECURITY`, "events");
}

/** Migration 002 — memory written after the agent reply is saved. */
export function ensureMemorySchema(): Promise<void> {
  if (!memorySchema) {
    memorySchema = createMemorySchema().catch((error) => {
      memorySchema = null;
      throw error;
    });
  }
  return memorySchema;
}

async function createMemorySchema(): Promise<void> {
  const db = getSql();
  await db`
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
    )
  `;
  await db`CREATE INDEX IF NOT EXISTS idx_customer_profiles_workspace ON customer_profiles(workspace_id)`;
  await db`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_profiles_workspace_phone
      ON customer_profiles(workspace_id, phone) WHERE phone IS NOT NULL
  `;
  await db`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_profiles_workspace_email
      ON customer_profiles(workspace_id, email) WHERE email IS NOT NULL
  `;
  await db`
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
    )
  `;
  await db`
    CREATE INDEX IF NOT EXISTS idx_conversation_memory_lookup
      ON conversation_memory(workspace_id, customer_id, channel, timestamp DESC)
  `;
  await db`
    CREATE INDEX IF NOT EXISTS idx_conversation_memory_session
      ON conversation_memory(workspace_id, session_id, timestamp DESC)
  `;
  await enableRls(db`ALTER TABLE customer_profiles ENABLE ROW LEVEL SECURITY`, "customer_profiles");
  await enableRls(db`ALTER TABLE conversation_memory ENABLE ROW LEVEL SECURITY`, "conversation_memory");
}
