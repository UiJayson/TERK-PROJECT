/**
 * Production replies must not use the Harbor Workspace sample, and a missing
 * model sends the safe sentence instead of demo hours or prices.
 */
import { readFileSync } from "node:fs";
import { compileKnowledgeFiles } from "../netlify/functions/_shared/knowledge-items-store.ts";
import {
  containsHarborDemoFacts,
  describeAIConfigError,
  filterVerifiedKnowledge,
  genericSopMarkdown,
  GROUNDING_RULES,
  messageNeedsVerifiedFacts,
  SAFE_UNKNOWN_REPLY,
  safeUnknownAgentResponse,
} from "../netlify/functions/_shared/reply-policy.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function testSafeSentence(): void {
  assert(
    SAFE_UNKNOWN_REPLY ===
      "I don't have that information right now. Let me connect you with the team.",
    "safe reply drifted",
  );
  const response = safeUnknownAgentResponse("what are your hours?", "No verified tenant knowledge");
  assert(response.response === SAFE_UNKNOWN_REPLY, "agent response uses the safe sentence");
  assert(response.handoff_request?.target_agent === "human_review", "missing facts escalate");
  assert(response.confidence === undefined, "safe fallback must not look like a low-confidence guess");
}

function testDemoFactsBlocked(): void {
  assert(containsHarborDemoFacts("Harbor Workspace is in Manchester"), "harbor name is demo");
  assert(containsHarborDemoFacts("Hot Desk is £199/month (excl. VAT)."), "sample price is demo");
  assert(
    containsHarborDemoFacts("We're open Monday–Friday 8:00 AM – 8:00 PM."),
    "sample hours are demo",
  );
  assert(
    containsHarborDemoFacts("Interest (hot desk / dedicated / private office / meeting room / general tour)"),
    "sample SOP is demo",
  );
  assert(!containsHarborDemoFacts("Bloom & Vine is open Tuesday to Saturday, 10:00 to 18:00."), "tenant hours stay");
  assert(!containsHarborDemoFacts(SAFE_UNKNOWN_REPLY), "the safe sentence is not demo copy");

  const kept = filterVerifiedKnowledge([
    { title: "Opening hours", content: "Tuesday to Saturday, 10:00 to 18:00" },
    { title: "FAQ", content: "Harbor Workspace is at 12 Riverside Lane, Manchester." },
  ]);
  assert(kept.length === 1 && kept[0]?.title === "Opening hours", "demo chunks are dropped");
}

function testQuestionGate(): void {
  assert(!messageNeedsVerifiedFacts("hello"), "a greeting can be acknowledged");
  assert(!messageNeedsVerifiedFacts("my name is Ada"), "contact details are not a fact question");
  assert(messageNeedsVerifiedFacts("what are your hours?"), "hours need a tenant fact");
  assert(messageNeedsVerifiedFacts("how much is a bouquet"), "prices need a tenant fact");
}

function testGroundingAndSop(): void {
  assert(GROUNDING_RULES.includes("Never invent prices, services, policies, or hours."), "prompt forbids invention");
  assert(GROUNDING_RULES.includes(SAFE_UNKNOWN_REPLY), "prompt names the safe sentence");
  const sop = genericSopMarkdown();
  assert(!containsHarborDemoFacts(sop), "generic SOP must not contain sample facts");
  assert(sop.includes(SAFE_UNKNOWN_REPLY), "SOP tells the model the safe sentence");
  const files = compileKnowledgeFiles([]);
  assert(files["shared/sops.md"] === sop, "compiled SOP is the generic procedure");
  assert(!files["shared/sops.md"]?.includes("£199"), "compiled SOP has no sample price");
  assert(!files["shared/sops.md"]?.includes("Harbor"), "compiled SOP has no sample business");
}

function testConfigLogHasNoSecrets(): void {
  const secret = "sk-ant-api03-super-secret-value";
  const message = describeAIConfigError({
    provider: "anthropic",
    anthropicConfigured: false,
    openaiConfigured: false,
    openaiBaseUrlConfigured: false,
  });
  assert(message.includes("ANTHROPIC_API_KEY"), "log names the missing variable");
  assert(message.includes("OPENAI_API_KEY"), "log names the fallback variable");
  assert(!message.includes(secret), "log must not include a secret value");
  assert(!message.includes("super-secret"), "log must not echo key material");
}

function testReplyPathsDoNotHardcodeDemo(): void {
  const orchestrator = readFileSync(
    new URL("../netlify/functions/_shared/orchestrator.ts", import.meta.url),
    "utf8",
  );
  assert(!orchestrator.includes("demoResponse"), "demoResponse must not be on the reply path");
  assert(!orchestrator.includes("£199"), "orchestrator must not hardcode the sample price");
  assert(!orchestrator.includes("8 AM–8 PM"), "orchestrator must not hardcode sample hours");
  const store = readFileSync(
    new URL("../netlify/functions/_shared/knowledge-store.ts", import.meta.url),
    "utf8",
  );
  assert(!store.includes("bundledContent"), "knowledge reads must not fall back to the sample bundle");
  const items = readFileSync(
    new URL("../netlify/functions/_shared/knowledge-items-store.ts", import.meta.url),
    "utf8",
  );
  assert(!items.includes("persistAndCompile(workspaceId, seedFromBundle())"), "empty tenants are not seeded");
}

async function testMissingEngineDoesNotDemo(): Promise<void> {
  process.env.DATABASE_URL ??= "postgres://user:password@127.0.0.1:5432/terk_test";
  process.env.NODE_ENV = "test";
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_BASE_URL;
  delete process.env.AI_PROVIDER;
  delete process.env.CONTEXT;

  const { runAgentTurn } = await import("../netlify/functions/_shared/orchestrator.ts");
  const { resetAIProviderCache } = await import("../netlify/functions/_shared/ai-engine.ts");
  resetAIProviderCache();

  const turned = await runAgentTurn({
    agent: "reception",
    routing: {
      selected_agent: "reception",
      confidence: 0.9,
      primary_intent: "faq",
      reason: "hours question",
      knowledge_files: [],
    },
    history: [],
    userMessage: "what are your hours?",
    workspaceId: "ws_test",
    channel: "whatsapp",
  });

  assert(turned.mode === "ai", "missing engine is not demo mode");
  assert(turned.result.response === SAFE_UNKNOWN_REPLY, "missing engine sends the safe sentence");
  assert(turned.result.handoff_request?.target_agent === "human_review", "missing engine escalates");
  assert(!containsHarborDemoFacts(turned.result.response), "missing engine must not send sample facts");
}

async function main(): Promise<void> {
  const tests: Array<[string, () => void | Promise<void>]> = [
    ["safe sentence", testSafeSentence],
    ["demo facts blocked", testDemoFactsBlocked],
    ["question gate", testQuestionGate],
    ["grounding and sop", testGroundingAndSop],
    ["config log", testConfigLogHasNoSecrets],
    ["reply paths", testReplyPathsDoNotHardcodeDemo],
    ["missing engine", testMissingEngineDoesNotDemo],
  ];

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
  console.log(`\nreply-policy.test.ts: ${passed}/${tests.length} passed`);
  if (process.exitCode) process.exit(process.exitCode);
}

await main();
