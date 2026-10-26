/**
 * TERK is white-label. Owner- and customer-facing surfaces must not name an
 * AI vendor or model. Provider ids stay in server config and logs.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { AGENT_CATALOG } from "../netlify/functions/_shared/agents-catalog.ts";
import { clientVisibleError, publicErrorMessage, redactVendorNames } from "../netlify/functions/_shared/db-errors.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

const VENDOR = /\b(claude|anthropic|openai|chatgpt|gpt-\d|grok|gemini)\b/i;

function filesUnder(dir: string, suffixes: string[]): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    const stat = statSync(path);
    if (stat.isDirectory()) {
      if (entry === "node_modules" || entry === "dist") continue;
      found.push(...filesUnder(path, suffixes));
    } else if (suffixes.some((suffix) => path.endsWith(suffix))) {
      found.push(path);
    }
  }
  return found;
}

function testUiCopy(): void {
  const roots = ["web/src", "prompts", "agents"];
  const hits: string[] = [];
  for (const root of roots) {
    for (const path of filesUnder(root, [".ts", ".tsx", ".md"])) {
      const text = readFileSync(path, "utf8");
      if (VENDOR.test(text)) hits.push(path);
    }
  }
  assert(hits.length === 0, `vendor names in facing copy: ${hits.join(", ")}`);
}

function testAgentBrand(): void {
  assert(AGENT_CATALOG.reception.name === "TERK Receptionist", "reception is branded");
  assert(AGENT_CATALOG.sales.name === "TERK Sales", "sales is branded");
  assert(AGENT_CATALOG.marketing.name === "TERK Marketing", "marketing is branded");
  assert(
    [AGENT_CATALOG.reception, AGENT_CATALOG.sales, AGENT_CATALOG.marketing].every((agent) => agent.model === "TERK"),
    "the owner-facing model label is TERK",
  );
  const receptionist = readFileSync("agents/receptionist/agent.md", "utf8");
  const sales = readFileSync("agents/sales/agent.md", "utf8");
  const marketing = readFileSync("agents/marketing/agent.md", "utf8");
  assert(receptionist.includes("TERK Receptionist"), "the receptionist prompt uses the brand");
  assert(sales.includes("TERK Sales"), "the sales prompt uses the brand");
  assert(marketing.includes("TERK Marketing"), "the marketing prompt uses the brand");
}

function testErrorsHideVendors(): void {
  const logged = "Empty OpenAI response";
  assert(!publicErrorMessage(new Error(logged), "The assistant is unavailable.").includes("OpenAI"), "API errors drop the vendor");
  assert(!clientVisibleError(new Error("Anthropic rate limit exceeded"), "Test failed").toLowerCase().includes("anthropic"), "the test modal drops the vendor");
  assert(!redactVendorNames("claude-3-5-sonnet").toLowerCase().includes("claude"), "model ids are redacted");
}

function main(): void {
  const tests = [
    ["facing copy", testUiCopy],
    ["agent brand", testAgentBrand],
    ["error redaction", testErrorsHideVendors],
  ] as const;
  let passed = 0;
  for (const [name, run] of tests) {
    try {
      run();
      passed += 1;
      console.log(`PASS  ${name}`);
    } catch (error) {
      console.error(`FAIL  ${name}:`, error instanceof Error ? error.message : error);
      process.exitCode = 1;
    }
  }
  console.log(`\nWhite-label tests: ${passed}/${tests.length} passed`);
  if (passed !== tests.length) process.exit(1);
}

main();
