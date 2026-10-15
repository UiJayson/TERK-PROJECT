/**
 * Chat-path schema gaps. Production can lack tenant_modules (and the other
 * tables a test turn writes) when migrations were never applied. The agent
 * test must still answer, and the code must issue CREATE TABLE IF NOT EXISTS.
 */
import { setSqlClientForTests } from "../netlify/functions/_shared/db.ts";
import { publish } from "../netlify/functions/_shared/event-bus.ts";
import { getInstalledModuleIds } from "../netlify/functions/_shared/kernel/module-store.ts";
import { loadMemoryContext } from "../netlify/functions/_shared/memory.ts";
import {
  isUndefinedTable,
  resetSchemaEnsureForTests,
} from "../netlify/functions/_shared/schema-ensure.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function undefinedTable(table: string): Error {
  return Object.assign(new Error(`relation "${table}" does not exist`), { code: "42P01" });
}

function createSchemaClient(options: {
  missing: Set<string>;
  failCreate?: boolean;
  installed?: Array<Record<string, unknown>>;
}) {
  const statements: string[] = [];

  function query(strings: TemplateStringsArray, ..._values: unknown[]) {
    const text = strings.join(" ").replace(/\s+/g, " ").trim();
    statements.push(text);

    const create = /^CREATE TABLE IF NOT EXISTS (\w+)/i.exec(text);
    if (create) {
      const table = create[1] ?? "";
      if (options.failCreate) throw undefinedTable(table);
      options.missing.delete(table);
      return [];
    }

    const referenced = /(?:FROM|INTO|UPDATE|JOIN) (\w+)/gi;
    let match: RegExpExecArray | null;
    while ((match = referenced.exec(text))) {
      const table = match[1] ?? "";
      if (options.missing.has(table)) throw undefinedTable(table);
    }

    if (/SELECT module_id FROM tenant_modules/i.test(text)) return options.installed ?? [];
    if (/SELECT workspace_id, module_id/i.test(text)) return options.installed ?? [];
    return [];
  }

  query.json = (value: unknown) => value;
  return { query, statements };
}

async function testMissingModuleTableEnablesDefaults(): Promise<void> {
  resetSchemaEnsureForTests();
  const client = createSchemaClient({
    missing: new Set([
      "tenant_modules",
      "ecommerce_settings",
      "ecommerce_orders",
      "appointments_settings",
    ]),
  });
  setSqlClientForTests(client.query as never);
  try {
    const ids = await getInstalledModuleIds("ws_owner");
    assert(ids.includes("ecommerce"), "missing table enables ecommerce");
    assert(ids.includes("appointments"), "missing table enables appointments");
    const sql = client.statements.join("\n");
    assert(sql.includes("CREATE TABLE IF NOT EXISTS tenant_modules"), "ensures tenant_modules");
    assert(sql.includes("CREATE TABLE IF NOT EXISTS ecommerce_settings"), "ensures ecommerce_settings");
    assert(sql.includes("CREATE TABLE IF NOT EXISTS ecommerce_orders"), "ensures ecommerce_orders");
    assert(
      sql.includes("CREATE TABLE IF NOT EXISTS appointments_settings"),
      "ensures appointments_settings",
    );
    assert(sql.includes("INSERT INTO tenant_modules"), "seeds the default modules");
  } finally {
    setSqlClientForTests(null);
    resetSchemaEnsureForTests();
  }
}

async function testExistingInstallsAreNotReplaced(): Promise<void> {
  resetSchemaEnsureForTests();
  const client = createSchemaClient({
    missing: new Set(),
    installed: [{ module_id: "ecommerce", workspace_id: "ws_owner", version: "1.0.0", installed_at: "2026-10-15T00:00:00.000Z" }],
  });
  setSqlClientForTests(client.query as never);
  try {
    const ids = await getInstalledModuleIds("ws_owner");
    assert(ids.length === 1 && ids[0] === "ecommerce", "stored installs win");
    assert(
      !client.statements.some((statement) => statement.startsWith("CREATE TABLE")),
      "existing table is not recreated on the read path",
    );
  } finally {
    setSqlClientForTests(null);
    resetSchemaEnsureForTests();
  }
}

async function testSchemaEnsureFailureStillEnablesDefaults(): Promise<void> {
  resetSchemaEnsureForTests();
  const client = createSchemaClient({
    missing: new Set(["tenant_modules"]),
    failCreate: true,
  });
  setSqlClientForTests(client.query as never);
  try {
    const ids = await getInstalledModuleIds("ws_owner");
    assert(ids.includes("ecommerce") && ids.includes("appointments"), "chat still sees every module");
  } finally {
    setSqlClientForTests(null);
    resetSchemaEnsureForTests();
  }
}

async function testMissingEventsTableDoesNotFailPublish(): Promise<void> {
  resetSchemaEnsureForTests();
  const client = createSchemaClient({ missing: new Set(["events"]) });
  setSqlClientForTests(client.query as never);
  try {
    const saved = await publish("ws_owner", "conversation.started", { conversationId: "conv_1" });
    assert(saved.type === "conversation.started", "publish returns the event");
    assert(
      client.statements.some((statement) => statement.includes("CREATE TABLE IF NOT EXISTS events")),
      "ensures events",
    );
  } finally {
    setSqlClientForTests(null);
    resetSchemaEnsureForTests();
  }
}

async function testMissingMemoryTablesDoNotFailLoad(): Promise<void> {
  resetSchemaEnsureForTests();
  const client = createSchemaClient({
    missing: new Set(["customer_profiles", "conversation_memory"]),
  });
  setSqlClientForTests(client.query as never);
  try {
    const memory = await loadMemoryContext({
      workspaceId: "ws_owner",
      customerId: "ws_owner:conv:conv_1",
      channel: "dashboard",
      sessionId: "conv_1",
    });
    assert(memory.recentMessages.length === 0, "missing memory tables yield no history");
    assert(memory.profile.workspaceId === "ws_owner", "profile stays on this workspace");
    const sql = client.statements.join("\n");
    assert(sql.includes("CREATE TABLE IF NOT EXISTS customer_profiles"), "ensures customer_profiles");
    assert(sql.includes("CREATE TABLE IF NOT EXISTS conversation_memory"), "ensures conversation_memory");
  } finally {
    setSqlClientForTests(null);
    resetSchemaEnsureForTests();
  }
}

function testUndefinedTableDetection(): void {
  assert(isUndefinedTable(undefinedTable("tenant_modules")), "42P01 is a missing table");
  assert(
    isUndefinedTable(new Error('relation "events" does not exist')),
    "postgres message is a missing table",
  );
  assert(!isUndefinedTable(new Error("password authentication failed")), "other errors stay errors");
}

async function main(): Promise<void> {
  const tests: Array<[string, () => Promise<void> | void]> = [
    ["missing tenant_modules enables every module and ensures schema", testMissingModuleTableEnablesDefaults],
    ["existing module rows are returned as stored", testExistingInstallsAreNotReplaced],
    ["schema ensure failure still enables every module", testSchemaEnsureFailureStillEnablesDefaults],
    ["missing events table does not fail publish", testMissingEventsTableDoesNotFailPublish],
    ["missing memory tables do not fail load", testMissingMemoryTablesDoNotFailLoad],
    ["undefined table detection", testUndefinedTableDetection],
  ];

  let failed = 0;
  for (const [name, test] of tests) {
    try {
      await test();
      console.log(`PASS  ${name}`);
    } catch (error) {
      failed += 1;
      console.error(`FAIL  ${name}`);
      console.error(error);
    }
  }

  if (failed > 0) {
    console.error(`\n${failed} test(s) failed`);
    process.exit(1);
  }
  console.log(`\nTenant module schema tests: ${tests.length}/${tests.length} passed`);
}

await main();
