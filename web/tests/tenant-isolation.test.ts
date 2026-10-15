import {
  assertPermission,
  canDeleteKnowledge,
  canManageAgents,
} from "../netlify/functions/_shared/rbac.ts";
import { checkRateLimit } from "../netlify/functions/_shared/rate-limit.ts";
import {
  enforceWorkspaceAccess,
  verifyWorkspaceAccess,
} from "../netlify/functions/_shared/workspace-access.ts";
import type { AuthenticatedSession } from "../netlify/functions/_shared/auth-types.ts";
import {
  getConversationById,
  getKnowledgeEntryById,
  getLeadById,
  saveMessage,
  setSqlClientForTests,
  upsertLead,
} from "../netlify/functions/_shared/db.ts";
import { clientVisibleError } from "../netlify/functions/_shared/db-errors.ts";
import type { RuntimeLead } from "../netlify/functions/_shared/runtime-store.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

function mockSession(workspaceId: string): AuthenticatedSession {
  return {
    user: { id: "user_a", email: "a@example.com", name: "User A" },
    workspace: {
      id: workspaceId,
      name: "Workspace A",
      ownerId: "user_a",
      createdAt: new Date().toISOString(),
      publicKey: "pk_a",
      resources: {
        agents: [],
        knowledge: [],
        conversations: [],
        analytics: [],
        leads: [],
      },
      agentConfigs: [],
    },
    role: "owner",
  };
}

function testWorkspaceIsolation(): void {
  assert(
    verifyWorkspaceAccess("ws_workspace_a", "ws_workspace_a"),
    "same workspace should be allowed",
  );
  assert(
    !verifyWorkspaceAccess("ws_workspace_a", "ws_workspace_b"),
    "cross-tenant workspace param must be denied",
  );
  assert(
    verifyWorkspaceAccess("ws_workspace_a", null),
    "missing workspace param should defer to session workspace",
  );
}

async function testBodyWorkspaceSpoofing(): Promise<void> {
  const session = mockSession("ws_workspace_a");
  const spoofed = new Request("https://example.com/api/knowledge", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ workspaceId: "ws_workspace_b", title: "x", content: "y" }),
  });

  const denied = await enforceWorkspaceAccess(spoofed, session);
  assert(denied !== null && denied.status === 403, "body workspaceId spoof must return 403");
}

function testRbac(): void {
  assert(canManageAgents("owner"), "owner manages agents");
  assert(canManageAgents("admin"), "admin manages agents");
  assert(!canManageAgents("staff"), "staff cannot manage agents");

  assert(canDeleteKnowledge("admin"), "admin can delete knowledge");
  assert(!canDeleteKnowledge("staff"), "staff cannot delete knowledge");

  const staffDenied = assertPermission("staff", ["owner", "admin"]);
  assert(staffDenied !== null && staffDenied.status === 403, "staff gets 403 for admin routes");

  const adminAllowed = assertPermission("admin", ["owner", "admin"]);
  assert(adminAllowed === null, "admin passes admin route guard");
}

async function testRateLimit(): Promise<void> {
  const loginKey = `login:${Date.now()}`;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const result = await checkRateLimit(loginKey, 5, 15 * 60 * 1000);
    assert(result.allowed, `login attempt ${attempt + 1} should be allowed`);
  }
  const blocked = await checkRateLimit(loginKey, 5, 15 * 60 * 1000);
  assert(!blocked.allowed, "6th login attempt should be blocked");
  assert(blocked.retryAfterSeconds > 0, "blocked response should include retry-after");

  const forgotKey = `forgot:${Date.now()}`;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await checkRateLimit(forgotKey, 5, 15 * 60 * 1000);
  }
  const forgotBlocked = await checkRateLimit(forgotKey, 5, 15 * 60 * 1000);
  assert(!forgotBlocked.allowed, "6th forgot-password attempt should be blocked");
}

async function testConversationScoping(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    console.log("SKIP  conversation scoping (DATABASE_URL not set)");
    return;
  }

  const { getConversationById } = await import("../netlify/functions/_shared/db.ts");
  const fakeWorkspaceA = "ws_tenant_isolation_a";
  const fakeWorkspaceB = "ws_tenant_isolation_b";
  const fakeConversationB = "conv_tenant_isolation_b";

  const crossTenant = await getConversationById(fakeWorkspaceA, fakeConversationB);
  assert(crossTenant === null, "workspace A must not read workspace B conversation by id");
}

async function testKnowledgeScoping(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    console.log("SKIP  knowledge scoping (DATABASE_URL not set)");
    return;
  }

  const { getKnowledgeEntryById } = await import("../netlify/functions/_shared/db.ts");
  const crossTenant = await getKnowledgeEntryById("ws_tenant_a", "kitem_belongs_to_b");
  assert(crossTenant === null, "workspace A must not read workspace B knowledge entry by id");
}

type MemoryRow = Record<string, unknown>;

function columnName(token: string): string {
  const parts = token.split(".");
  return parts[parts.length - 1] ?? token;
}

function splitTopLevel(expr: string, keyword: "AND" | "OR"): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  let i = 0;
  const pattern = new RegExp(`^\\s+${keyword}\\s+`, "i");
  while (i < expr.length) {
    const ch = expr[i] ?? "";
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (depth === 0) {
      const match = pattern.exec(expr.slice(i));
      if (match) {
        parts.push(current.trim());
        current = "";
        i += match[0].length;
        continue;
      }
    }
    current += ch;
    i += 1;
  }
  parts.push(current.trim());
  return parts.filter((part) => part.length > 0);
}

function literalValue(token: string, params: unknown[]): unknown {
  const param = /^\$(\d+)$/.exec(token);
  if (param) return params[Number(param[1]) - 1];
  const quoted = /^'([^']*)'$/.exec(token);
  if (quoted) return quoted[1];
  return token;
}

function rowMatches(where: string, params: unknown[], row: MemoryRow): boolean {
  const expr = where.trim();
  if (expr.startsWith("(") && expr.endsWith(")")) {
    return rowMatches(expr.slice(1, -1), params, row);
  }
  const orParts = splitTopLevel(expr, "OR");
  if (orParts.length > 1) return orParts.some((part) => rowMatches(part, params, row));
  const andParts = splitTopLevel(expr, "AND");
  if (andParts.length > 1) return andParts.every((part) => rowMatches(part, params, row));

  const isNull = /^([A-Za-z0-9_.]+) IS NULL$/i.exec(expr);
  if (isNull) return row[columnName(isNull[1] ?? "")] == null;

  const eq = /^([A-Za-z0-9_.]+)\s*=\s*(\$\d+|'[^']*')$/i.exec(expr);
  if (!eq) return false;
  return row[columnName(eq[1] ?? "")] === literalValue(eq[2] ?? "", params);
}

function createMemorySql() {
  const tables = new Map<string, MemoryRow[]>();

  function rowsFor(table: string): MemoryRow[] {
    const existing = tables.get(table);
    if (existing) return existing;
    const created: MemoryRow[] = [];
    tables.set(table, created);
    return created;
  }

  function compile(strings: TemplateStringsArray, values: unknown[]) {
    let text = "";
    const params: unknown[] = [];
    strings.forEach((part, index) => {
      text += part;
      if (index < values.length) {
        params.push(values[index]);
        text += `$${params.length}`;
      }
    });
    return { text: text.replace(/\s+/g, " ").trim(), params };
  }

  function query(strings: TemplateStringsArray, ...values: unknown[]) {
    const { text, params } = compile(strings, values);

    const select = /^SELECT \* FROM (\w+) WHERE (.+?)(?: ORDER BY .+?)?(?: LIMIT \d+)?$/i.exec(text);
    if (select) {
      const table = select[1] ?? "";
      const where = select[2] ?? "";
      return rowsFor(table).filter((row) => rowMatches(where, params, row));
    }

    const insert =
      /^INSERT INTO (\w+) \(([^)]+)\) VALUES \(([^)]+)\)(?: ON CONFLICT \(id\) DO (UPDATE SET (.+?)|NOTHING))?(?: WHERE ([A-Za-z0-9_.]+) = EXCLUDED\.workspace_id)?$/i.exec(
        text,
      );
    if (insert) {
      const table = insert[1] ?? "";
      const columns = (insert[2] ?? "").split(",").map((column) => column.trim());
      const valueTokens = (insert[3] ?? "").split(",").map((token) => token.trim());
      const incoming: MemoryRow = {};
      columns.forEach((column, index) => {
        incoming[column] = literalValue(valueTokens[index] ?? "", params);
      });
      const tableRows = rowsFor(table);
      const existing = tableRows.find((row) => row.id === incoming.id);
      if (!existing) {
        tableRows.push(incoming);
        return [];
      }
      if (!insert[5]) return [];
      const guard = insert[6];
      if (guard && existing.workspace_id !== incoming.workspace_id) return [];
      const assignments = (insert[5] ?? "").split(",").map((part) => part.trim()).filter(Boolean);
      for (const assignment of assignments) {
        const match = /^([A-Za-z0-9_]+)\s*=\s*EXCLUDED\.([A-Za-z0-9_]+)$/i.exec(assignment);
        if (!match) continue;
        existing[match[1] ?? ""] = incoming[match[2] ?? ""];
      }
      return [];
    }

    return [];
  }

  query.json = (value: unknown) => value;
  return query;
}

function leadFixture(id: string, workspaceId: string, name: string): RuntimeLead {
  const now = "2026-10-15T00:00:00.000Z";
  return {
    id,
    workspaceId,
    name,
    phone: "",
    email: "",
    productInterest: "General inquiry",
    leadScore: 10,
    assignedAgent: "reception",
    status: "new",
    notes: "",
    createdAt: now,
    updatedAt: now,
    source: "chat",
  };
}

async function testCrossTenantIdReads(): Promise<void> {
  const now = "2026-10-15T00:00:00.000Z";
  const memory = createMemorySql();
  setSqlClientForTests(memory as never);
  try {
    await memory`
      INSERT INTO conversations (id, workspace_id, channel, status, agent_used, lead_status, sentiment, preview, unread, customer, created_at, updated_at)
      VALUES (${"conv_owner"}, ${"ws_owner"}, ${"dashboard"}, ${"open"}, ${"reception"}, ${"new"}, ${"neutral"}, ${"hello"}, ${false}, ${{ name: "Owner" }}, ${now}, ${now})
    `;
    await memory`
      INSERT INTO conversations (id, workspace_id, channel, status, agent_used, lead_status, sentiment, preview, unread, customer, created_at, updated_at)
      VALUES (${"conv_other"}, ${"ws_other"}, ${"dashboard"}, ${"open"}, ${"reception"}, ${"new"}, ${"neutral"}, ${"secret"}, ${false}, ${{ name: "Other" }}, ${now}, ${now})
    `;
    await memory`
      INSERT INTO messages (id, conversation_id, workspace_id, role, content, timestamp, metadata)
      VALUES (${"msg_other"}, ${"conv_other"}, ${"ws_other"}, ${"customer"}, ${"private note"}, ${now}, ${{}})
    `;
    await memory`
      INSERT INTO leads (id, workspace_id, status, lead_data, created_at, updated_at)
      VALUES (${"lead_other"}, ${"ws_other"}, ${"new"}, ${{ name: "Other lead", phone: "", email: "", productInterest: "x", leadScore: 1, assignedAgent: "reception", notes: "", source: "chat" }}, ${now}, ${now})
    `;
    await memory`
      INSERT INTO knowledge_items (id, workspace_id, title, content, type, content_type, tags, metadata, created_at, updated_at)
      VALUES (${"know_other"}, ${"ws_other"}, ${"Hours"}, ${"9 to 5"}, ${"entry"}, ${"service"}, ${[]}, ${{ section: "company" }}, ${now}, ${now})
    `;
    await memory`
      INSERT INTO knowledge_items (id, workspace_id, title, content, type, content_type, tags, metadata, created_at, updated_at)
      VALUES (${"know_owner"}, ${"ws_owner"}, ${"Address"}, ${"1 High Street"}, ${"entry"}, ${"service"}, ${[]}, ${{ section: "company" }}, ${now}, ${now})
    `;

    const ownConversation = await getConversationById("ws_owner", "conv_owner");
    const otherConversation = await getConversationById("ws_owner", "conv_other");
    assert(ownConversation?.id === "conv_owner", "owner can read their conversation by id");
    assert(ownConversation?.preview === "hello", "owner conversation content is returned");
    assert(otherConversation === null, "cross-tenant conversation id returns nothing");

    const ownMessages = await getConversationById("ws_other", "conv_other");
    assert(ownMessages?.messages.some((message) => message.content === "private note"), "owner can read their message");
    assert(
      !ownConversation?.messages.some((message) => message.content === "private note"),
      "another workspace's message is not attached to this conversation",
    );

    const ownKnowledge = await getKnowledgeEntryById("ws_owner", "know_owner");
    const otherKnowledge = await getKnowledgeEntryById("ws_owner", "know_other");
    assert(ownKnowledge?.title === "Address", "owner can read their knowledge item by id");
    assert(otherKnowledge === null, "cross-tenant knowledge id returns nothing");

    const ownLead = await getLeadById("ws_other", "lead_other");
    const otherLead = await getLeadById("ws_owner", "lead_other");
    assert(ownLead?.name === "Other lead", "owner can read their lead by id");
    assert(otherLead === null, "cross-tenant lead id returns nothing");

    await upsertLead("ws_owner", leadFixture("lead_other", "ws_owner", "Stolen"));
    const stillTheirs = await getLeadById("ws_other", "lead_other");
    const notStolen = await getLeadById("ws_owner", "lead_other");
    assert(stillTheirs?.name === "Other lead", "cross-tenant lead id does not overwrite the row");
    assert(notStolen === null, "cross-tenant lead upsert does not move the row");

    await saveMessage({
      id: "msg_stolen",
      conversationId: "conv_other",
      workspaceId: "ws_owner",
      role: "customer",
      content: "should not attach",
      timestamp: now,
    });
    await saveMessage({
      id: "msg_own",
      conversationId: "conv_owner",
      workspaceId: "ws_owner",
      role: "customer",
      content: "owner note",
      timestamp: now,
    });
    const ownerAfterWrite = await getConversationById("ws_owner", "conv_owner");
    const otherAfterWrite = await getConversationById("ws_other", "conv_other");
    assert(
      ownerAfterWrite?.messages.some((message) => message.content === "owner note"),
      "owner can save a message on their conversation",
    );
    assert(
      !otherAfterWrite?.messages.some((message) => message.content === "should not attach"),
      "cross-tenant message insert does not attach",
    );

    const coded = Object.assign(new Error('null value in column "metadata" of relation "messages"'), {
      code: "23502",
    });
    assert(
      clientVisibleError(coded, "Test failed").includes("metadata"),
      "test modal keeps the database error line",
    );
    assert(
      clientVisibleError(new Error("postgres://user:secret@host/db"), "Test failed") === "Test failed",
      "connection strings stay off the test modal",
    );
    assert(
      clientVisibleError(new Error("Incorrect API key provided: sk-abc123456789"), "Test failed") ===
        "Incorrect API key provided: [redacted]",
      "provider key errors stay readable without the key",
    );
  } finally {
    setSqlClientForTests(null);
  }
}

async function main(): Promise<void> {
  const tests = [
    ["workspace isolation", () => testWorkspaceIsolation()],
    ["body workspace spoofing", () => testBodyWorkspaceSpoofing()],
    ["rbac", () => testRbac()],
    ["login rate limit", () => testRateLimit()],
    ["conversation scoping", () => testConversationScoping()],
    ["knowledge scoping", () => testKnowledgeScoping()],
    ["cross-tenant id reads", () => testCrossTenantIdReads()],
  ] as const;

  let passed = 0;
  for (const [name, run] of tests) {
    try {
      await run();
      passed += 1;
      console.log(`PASS  ${name}`);
    } catch (error) {
      console.error(`FAIL  ${name}:`, error instanceof Error ? error.message : error);
      process.exitCode = 1;
    }
  }

  console.log(`\nSecurity tests: ${passed}/${tests.length} passed`);
  if (process.exitCode) process.exit(process.exitCode);
}

void main();
