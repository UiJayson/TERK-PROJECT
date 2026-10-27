import { createId } from "./auth-crypto.ts";
import { ensureDbConnection, getSql } from "./db.ts";

export interface PushSubscriptionRecord {
  id: string;
  workspaceId: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export class PushMigrationRequired extends Error {
  constructor() {
    super("PUSH_MIGRATION_REQUIRED");
    this.name = "PushMigrationRequired";
  }
}

function missingTable(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && (error as { code?: string }).code === "42P01");
}

export async function savePushSubscription(input: {
  workspaceId: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string | null;
}): Promise<void> {
  await ensureDbConnection();
  const sql = getSql();
  try {
    await sql`
      INSERT INTO push_subscriptions (
        id, workspace_id, user_id, endpoint, p256dh, auth, user_agent
      ) VALUES (
        ${createId("push")}, ${input.workspaceId}, ${input.userId}, ${input.endpoint},
        ${input.p256dh}, ${input.auth}, ${input.userAgent}
      )
      ON CONFLICT (workspace_id, endpoint) DO UPDATE SET
        user_id = EXCLUDED.user_id,
        p256dh = EXCLUDED.p256dh,
        auth = EXCLUDED.auth,
        user_agent = EXCLUDED.user_agent
    `;
  } catch (error) {
    if (missingTable(error)) throw new PushMigrationRequired();
    throw error;
  }
}

export async function deletePushSubscription(workspaceId: string, endpoint: string): Promise<void> {
  await ensureDbConnection();
  const sql = getSql();
  try {
    await sql`
      DELETE FROM push_subscriptions
      WHERE workspace_id = ${workspaceId} AND endpoint = ${endpoint}
    `;
  } catch (error) {
    if (missingTable(error)) throw new PushMigrationRequired();
    throw error;
  }
}

export async function listPushSubscriptions(workspaceId: string): Promise<PushSubscriptionRecord[]> {
  await ensureDbConnection();
  const sql = getSql();
  try {
    const rows = await sql<Array<{ id: string; workspace_id: string; user_id: string; endpoint: string; p256dh: string; auth: string }>>`
      SELECT id, workspace_id, user_id, endpoint, p256dh, auth
      FROM push_subscriptions
      WHERE workspace_id = ${workspaceId}
    `;
    return rows.map((row) => ({
      id: row.id,
      workspaceId: row.workspace_id,
      userId: row.user_id,
      endpoint: row.endpoint,
      p256dh: row.p256dh,
      auth: row.auth,
    }));
  } catch (error) {
    if (missingTable(error)) return [];
    throw error;
  }
}
