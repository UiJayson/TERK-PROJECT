/**
 * Persistence for per-tenant module installation. The tenant's installed
 * modules are the single source of truth the kernel consults at request time to
 * decide which adapters to activate. Stored in `tenant_modules` (see migration
 * 020) — one row per (workspace_id, module_id).
 *
 * Every query is scoped by `workspace_id`, consistent with the app-layer
 * isolation model used across the codebase.
 */

import { ensureDbConnection, getSql } from "../db.ts";
import { ensureModuleSchema, isUndefinedTable } from "../schema-ensure.ts";
import { getModule, getRegisteredModuleIds } from "./registry.ts";

export interface InstalledModuleRecord {
  workspaceId: string;
  moduleId: string;
  version: string;
  installedAt: string;
}

async function selectInstalledIds(workspaceId: string): Promise<string[]> {
  const db = getSql();
  const rows = await db`
    SELECT module_id FROM tenant_modules
    WHERE workspace_id = ${workspaceId}
    ORDER BY installed_at ASC
  `;
  return rows.map((row) => String(row.module_id));
}

/** Every registered module. Used when tenant_modules was never created. */
async function defaultEnabledModuleIds(): Promise<string[]> {
  const { ensureKernelBooted } = await import("./index.ts");
  ensureKernelBooted();
  return getRegisteredModuleIds();
}

/**
 * When the registry table is missing, create it and treat every built-in
 * module as installed. An existing empty table is a real "nothing installed"
 * choice and is left alone.
 */
async function seedDefaultModules(workspaceId: string): Promise<string[]> {
  const ids = await defaultEnabledModuleIds();
  const db = getSql();
  for (const moduleId of ids) {
    const version = getModule(moduleId)?.version ?? "1.0.0";
    try {
      await db`
        INSERT INTO tenant_modules (workspace_id, module_id, version, installed_at)
        VALUES (${workspaceId}, ${moduleId}, ${version}, now())
        ON CONFLICT (workspace_id, module_id) DO NOTHING
      `;
    } catch (error) {
      console.warn("default module seed failed:", error);
      return ids;
    }
  }
  return ids;
}

/** Module ids a tenant currently has installed, in install order. */
export async function getInstalledModuleIds(workspaceId: string): Promise<string[]> {
  await ensureDbConnection();
  try {
    return await selectInstalledIds(workspaceId);
  } catch (error) {
    if (!isUndefinedTable(error)) throw error;
  }

  let schemaReady = false;
  try {
    await ensureModuleSchema();
    schemaReady = true;
  } catch (error) {
    console.warn("tenant_modules schema ensure failed:", error);
  }

  if (schemaReady) {
    try {
      const ids = await selectInstalledIds(workspaceId);
      if (ids.length > 0) return ids;
      return await seedDefaultModules(workspaceId);
    } catch (error) {
      if (!isUndefinedTable(error)) throw error;
    }
  }

  return defaultEnabledModuleIds();
}

/** True if the tenant has the given module installed. */
export async function isModuleInstalled(workspaceId: string, moduleId: string): Promise<boolean> {
  const ids = await getInstalledModuleIds(workspaceId);
  return ids.includes(moduleId);
}

/**
 * Record a module as installed for a tenant. Idempotent — a repeated install is
 * a no-op on the row (the caller runs the adapter's `onTenantInstall`, which is
 * itself idempotent). Returns true if a new row was created.
 */
async function insertInstall(
  workspaceId: string,
  moduleId: string,
  version: string,
): Promise<boolean> {
  const db = getSql();
  const rows = await db`
    INSERT INTO tenant_modules (workspace_id, module_id, version, installed_at)
    VALUES (${workspaceId}, ${moduleId}, ${version}, now())
    ON CONFLICT (workspace_id, module_id) DO NOTHING
    RETURNING module_id
  `;
  return rows.length > 0;
}

export async function recordInstall(
  workspaceId: string,
  moduleId: string,
  version: string,
): Promise<boolean> {
  await ensureDbConnection();
  try {
    return await insertInstall(workspaceId, moduleId, version);
  } catch (error) {
    if (!isUndefinedTable(error)) throw error;
    await ensureModuleSchema();
    return insertInstall(workspaceId, moduleId, version);
  }
}

/** Remove the tenant's install record for a module. Idempotent. */
export async function recordUninstall(workspaceId: string, moduleId: string): Promise<void> {
  await ensureDbConnection();
  const db = getSql();
  try {
    await db`
      DELETE FROM tenant_modules
      WHERE workspace_id = ${workspaceId} AND module_id = ${moduleId}
    `;
  } catch (error) {
    if (!isUndefinedTable(error)) throw error;
    await ensureModuleSchema();
  }
}

async function selectInstalledRecords(workspaceId: string): Promise<InstalledModuleRecord[]> {
  const db = getSql();
  const rows = await db`
    SELECT workspace_id, module_id, version, installed_at
    FROM tenant_modules
    WHERE workspace_id = ${workspaceId}
    ORDER BY installed_at ASC
  `;
  return rows.map((row) => ({
    workspaceId: String(row.workspace_id),
    moduleId: String(row.module_id),
    version: String(row.version),
    installedAt: new Date(row.installed_at as string).toISOString(),
  }));
}

/** Full install records for a tenant (drives GET /api/modules/installed). */
export async function listInstalledModules(workspaceId: string): Promise<InstalledModuleRecord[]> {
  const ids = await getInstalledModuleIds(workspaceId);
  try {
    const records = await selectInstalledRecords(workspaceId);
    if (records.length > 0) return records;
  } catch (error) {
    if (!isUndefinedTable(error)) throw error;
  }
  const now = new Date().toISOString();
  return ids.map((moduleId) => ({
    workspaceId,
    moduleId,
    version: getModule(moduleId)?.version ?? "1.0.0",
    installedAt: now,
  }));
}
