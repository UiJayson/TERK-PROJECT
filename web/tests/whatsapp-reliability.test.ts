/**
 * WhatsApp send failures: permanent vs retryable, and claim release.
 */
import { readFileSync } from "node:fs";
import { GRAPH_API_VERSION } from "../netlify/functions/_shared/whatsapp.ts";
import {
  classifyWhatsAppStatus,
  shouldReleaseWhatsAppClaim,
} from "../netlify/functions/_shared/whatsapp-sender.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function testClassification(): void {
  assert(classifyWhatsAppStatus(401) === "permanent", "401 is permanent");
  assert(classifyWhatsAppStatus(400) === "permanent", "400 is permanent");
  assert(classifyWhatsAppStatus(403) === "permanent", "403 is permanent");
  assert(classifyWhatsAppStatus(429) === "retryable", "429 is retryable");
  assert(classifyWhatsAppStatus(500) === "retryable", "500 is retryable");
  assert(classifyWhatsAppStatus(503) === "retryable", "503 is retryable");
}

function testClaimRelease(): void {
  assert(
    shouldReleaseWhatsAppClaim({ sent: false, failureClass: "retryable" }),
    "a retryable miss releases the claim",
  );
  assert(
    !shouldReleaseWhatsAppClaim({ sent: true, failureClass: "retryable" }),
    "a sent message is not released, so a retry cannot send it twice",
  );
  assert(
    !shouldReleaseWhatsAppClaim({ sent: false, failureClass: "permanent" }),
    "a permanent failure keeps the claim",
  );
}

function testOneGraphVersion(): void {
  assert(GRAPH_API_VERSION === "v21.0", "mark-read and send share v21.0");
  const sender = readFileSync(
    new URL("../netlify/functions/_shared/whatsapp-sender.ts", import.meta.url),
    "utf8",
  );
  assert(sender.includes("GRAPH_API_VERSION"), "sender uses the shared version");
  assert(!sender.includes("v18.0"), "sender no longer calls Graph v18.0");
  assert(!sender.includes("insertPendingMessage"), "failed sends are not parked in pending_messages");
  const lookup = readFileSync(
    new URL("../netlify/functions/_shared/db.ts", import.meta.url),
    "utf8",
  );
  assert(
    lookup.includes("whatsapp->>'phoneNumberId'") && lookup.includes("ORDER BY workspace_id ASC"),
    "duplicate phone number ids resolve in a stable order",
  );
}

function main(): void {
  const tests = [
    ["classification", testClassification],
    ["claim release", testClaimRelease],
    ["graph version", testOneGraphVersion],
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
  console.log(`\nwhatsapp-reliability.test.ts: ${passed}/${tests.length} passed`);
  if (process.exitCode) process.exit(process.exitCode);
}

main();
