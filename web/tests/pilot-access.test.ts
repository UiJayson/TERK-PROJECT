/**
 * Pilot flag and nav visibility. Billing copy must not be a customer reply.
 */
import { readFileSync } from "node:fs";
import {
  channelAllowedForPlan,
  customerBillingBlock,
  isPilotWhatsAppAllPlans,
} from "../netlify/functions/_shared/plan-access.ts";
import { bottomNavItems, hiddenNavPaths, navSections } from "../src/config/navigation.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function testPilotFlag(): void {
  assert(!isPilotWhatsAppAllPlans(undefined), "unset flag is off");
  assert(!isPilotWhatsAppAllPlans(""), "blank flag is off");
  assert(!isPilotWhatsAppAllPlans("0"), "zero is off");
  assert(!isPilotWhatsAppAllPlans("false"), "false is off");
  assert(isPilotWhatsAppAllPlans("1"), "1 turns the pilot on");
  assert(isPilotWhatsAppAllPlans("true"), "true turns the pilot on");
  assert(isPilotWhatsAppAllPlans(" YES "), "yes turns the pilot on");

  const free = ["website", "dashboard"];
  assert(
    !channelAllowedForPlan({ channel: "whatsapp", planChannels: free, pilotWhatsAppAllPlans: false }),
    "free plan blocks WhatsApp when the pilot is off",
  );
  assert(
    channelAllowedForPlan({ channel: "whatsapp", planChannels: free, pilotWhatsAppAllPlans: true }),
    "pilot allows WhatsApp on every plan",
  );
  assert(
    !channelAllowedForPlan({ channel: "instagram", planChannels: free, pilotWhatsAppAllPlans: true }),
    "pilot does not open other channels",
  );
  assert(
    channelAllowedForPlan({ channel: "website", planChannels: free }),
    "website stays allowed",
  );
}

function testCustomerBillingSilence(): void {
  const block = customerBillingBlock();
  assert(block.reply === "", "customers do not receive billing text");
  assert(block.suppressOutbound, "the blocked turn is not sent");
  const runtime = readFileSync(
    new URL("../netlify/functions/_shared/ai-runtime.ts", import.meta.url),
    "utf8",
  );
  assert(!runtime.includes("upgradePromptReply"), "the runtime does not build an upgrade reply");
  assert(!runtime.includes("Visit your dashboard billing page"), "upgrade copy is not in the reply path");
}

function testOwnerNav(): void {
  assert(!hiddenNavPaths.has("/app/integrations"), "WhatsApp connect is not hidden");
  assert(!hiddenNavPaths.has("/app/onboarding"), "the wizard is not hidden");
  const items = navSections.flatMap((section) => section.items);
  const whatsapp = items.find((item) => item.path === "/app/integrations");
  const setup = items.find((item) => item.path === "/app/onboarding");
  assert(Boolean(whatsapp && setup), "sidebar lists WhatsApp and Setup");
  assert(
    whatsapp?.roles?.includes("owner") && whatsapp.roles.includes("admin") && !whatsapp.roles.includes("staff"),
    "WhatsApp nav is owner and admin",
  );
  assert(
    setup?.roles?.includes("owner") && setup.roles.includes("admin"),
    "Setup nav is owner and admin",
  );
  assert(
    !bottomNavItems.some((item) => item.path === "/app/integrations" || item.path === "/app/onboarding"),
    "phone bar stays the four primary places",
  );
}

function main(): void {
  const tests = [
    ["pilot flag", testPilotFlag],
    ["billing silence", testCustomerBillingSilence],
    ["owner nav", testOwnerNav],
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
  console.log(`\npilot-access.test.ts: ${passed}/${tests.length} passed`);
  if (process.exitCode) process.exit(process.exitCode);
}

main();
