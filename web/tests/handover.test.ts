/**
 * Handover decisions that do not need Postgres or the WhatsApp API.
 */
import {
  ASSISTANT_RESUMED_REPLY,
  deliveryErrorText,
  ESCALATED_HOLD_REPLY,
  escalatedInboundPlan,
  messageTimestamps,
  planStaffWhatsAppDelivery,
} from "../netlify/functions/_shared/handover.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function testHoldOnce(): void {
  const first = escalatedInboundPlan(false);
  assert(first.storeHold, "first inbound during escalation stores the hold");
  assert(!first.suppressOutbound, "first hold is sent");
  assert(first.reply === ESCALATED_HOLD_REPLY, "hold copy");

  const later = escalatedInboundPlan(true);
  assert(!later.storeHold, "later inbound does not repeat the hold");
  assert(later.suppressOutbound, "later inbound does not send");
  assert(later.reply === "", "later inbound has no assistant text");
}

function testOrdering(): void {
  const stamps = messageTimestamps(1_700_000_000_000);
  assert(Date.parse(stamps.followUp) > Date.parse(stamps.customer), "assistant row sorts after the customer");
}

function testStaffDeliveryPlan(): void {
  assert(
    planStaffWhatsAppDelivery({ channel: "website", phone: "+15551212" }).deliver === false,
    "website threads are not sent to WhatsApp",
  );
  const missingPhone = planStaffWhatsAppDelivery({
    channel: "whatsapp",
    phone: "  ",
    phoneNumberId: "123",
    accessToken: "token-value",
  });
  assert(!missingPhone.deliver && "status" in missingPhone && missingPhone.status === "failed", "missing phone fails");
  const disconnected = planStaffWhatsAppDelivery({
    channel: "whatsapp",
    phone: "+15551212",
    phoneNumberId: "",
    accessToken: "",
  });
  assert(
    !disconnected.deliver && "status" in disconnected && disconnected.error.includes("not connected"),
    "missing channel config fails closed",
  );
  const ready = planStaffWhatsAppDelivery({
    channel: "whatsapp",
    phone: " +15551212 ",
    phoneNumberId: " 9988 ",
    accessToken: " token-value ",
  });
  assert(ready.deliver, "connected whatsapp thread is sent");
  if (ready.deliver) {
    assert(ready.to === "+15551212", "phone is trimmed");
    assert(ready.phoneNumberId === "9988", "phone number id is trimmed");
  }
}

function testDeliveryErrorRedaction(): void {
  const secret = "Bearer sk_live_staff_token";
  const text = deliveryErrorText(new Error(`WhatsApp API error (401): ${secret}`));
  assert(!text.includes("sk_live_staff_token"), "delivery errors must not keep tokens");
  assert(text.length > 0, "failure still records an error");
}

function testResumeCopy(): void {
  assert(!ASSISTANT_RESUMED_REPLY.toLowerCase().includes("harbor"), "resume note is generic");
  assert(ASSISTANT_RESUMED_REPLY.length < 180, "resume note stays short");
}

function main(): void {
  const tests = [
    ["hold once", testHoldOnce],
    ["ordering", testOrdering],
    ["staff delivery plan", testStaffDeliveryPlan],
    ["delivery error redaction", testDeliveryErrorRedaction],
    ["resume copy", testResumeCopy],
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
  console.log(`\nhandover.test.ts: ${passed}/${tests.length} passed`);
  if (process.exitCode) process.exit(process.exitCode);
}

main();
