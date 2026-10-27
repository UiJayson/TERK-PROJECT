/**
 * Phone-first business profile: interview answers, completeness, reminders,
 * knowledge drafts, and Track 1 replies. No database.
 */
import {
  answerFromProfile,
  applyAnswer,
  classifyQuestionTopic,
  completeness,
  emptySnapshot,
  formatPrice,
  nextReminder,
  profileKnowledgeDrafts,
  replaceSnapshot,
  toneInstruction,
  type ProfileSnapshot,
} from "../netlify/functions/_shared/onboarding/profile-interview.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function filledProfile(): ProfileSnapshot {
  let snapshot = emptySnapshot();
  const steps = [
    applyAnswer(snapshot, { step: "business", businessName: "Ada's Kitchen", description: "Jollof and small chops" }),
    applyAnswer(emptySnapshot(), { step: "pricing", items: [{ name: "Jollof", price: "5,000" }, { name: "Cake", price: "₦15000" }] }),
    applyAnswer(emptySnapshot(), { step: "hours", openDays: [1, 2, 3, 4, 5, 6], openTime: "09:00", closeTime: "18:00" }),
    applyAnswer(emptySnapshot(), {
      step: "location",
      location: "Lekki Phase 1",
      areasServed: "Lekki and VI",
      delivery: "yes",
      deliveryFee: "1500",
      deliveryAreas: "Lagos Island",
    }),
    applyAnswer(emptySnapshot(), { step: "payments", methods: ["bank_transfer", "pos", "cash"] }),
    applyAnswer(emptySnapshot(), { step: "refunds", policy: "No refunds after the food is prepared." }),
    applyAnswer(emptySnapshot(), { step: "handover", when: "Complaints and custom orders", name: "Ada", phone: "08030000000" }),
    applyAnswer(emptySnapshot(), { step: "tone", tone: "friendly" }),
  ] as const;
  snapshot = emptySnapshot();
  for (const step of [
    { step: "business" as const, businessName: "Ada's Kitchen", description: "Jollof and small chops" },
    { step: "pricing" as const, items: [{ name: "Jollof", price: "5,000" }, { name: "Cake", price: "₦15000" }] },
    { step: "hours" as const, openDays: [1, 2, 3, 4, 5, 6], openTime: "09:00", closeTime: "18:00" },
    {
      step: "location" as const,
      location: "Lekki Phase 1",
      areasServed: "Lekki and VI",
      delivery: "yes" as const,
      deliveryFee: "1500",
      deliveryAreas: "Lagos Island",
    },
    { step: "payments" as const, methods: ["bank_transfer", "pos", "cash"] },
    { step: "refunds" as const, policy: "No refunds after the food is prepared." },
    { step: "handover" as const, when: "Complaints and custom orders", name: "Ada", phone: "08030000000" },
    { step: "tone" as const, tone: "friendly" },
  ]) {
    const applied = applyAnswer(snapshot, step);
    assert(applied.ok, "filled profile step should save");
    if (applied.ok) snapshot = applied.snapshot;
  }
  void steps;
  return snapshot;
}

function testEmptyAndSkip(): void {
  const score = completeness(emptySnapshot());
  assert(score.score === 0 && score.filled === 0 && score.total === 8, "a new profile scores 0");
  const skipped = applyAnswer(emptySnapshot(), { step: "pricing", items: [{ name: "", price: "" }] });
  assert(skipped.ok && skipped.skipped, "a blank price list is a skip");
  assert(completeness(skipped.ok ? skipped.snapshot : emptySnapshot()).score === 0, "skip does not count as filled");
  const reminder = nextReminder({ snapshot: emptySnapshot() });
  assert(reminder?.topic === "business", "the first reminder is the business itself");
  assert(reminder?.href === "/app/onboarding?step=business", "the reminder opens that question");
}

function testFailures(): void {
  const price = applyAnswer(emptySnapshot(), { step: "pricing", items: [{ name: "Jollof", price: "soon" }] });
  assert(!price.ok, "a price must be a number");
  const hours = applyAnswer(emptySnapshot(), { step: "hours", openDays: [1], openTime: "18:00", closeTime: "09:00" });
  assert(!hours.ok, "closing time must be later than opening");
  const handover = applyAnswer(emptySnapshot(), { step: "handover", when: "Complaints", name: "Ada", phone: "" });
  assert(!handover.ok, "handover needs a phone number");
  const tone = applyAnswer(emptySnapshot(), { step: "tone", tone: "spicy" });
  assert(!tone.ok, "tone must be one of the chips");
  const half = applyAnswer(emptySnapshot(), { step: "business", businessName: "Ada", description: "" });
  assert(!half.ok, "name without what you sell is not saved");
}

function testScoreReminderAndGap(): void {
  const snapshot = filledProfile();
  const score = completeness(snapshot);
  assert(score.score === 100 && score.filled === 8, `complete profile should score 100, got ${score.score}`);
  assert(nextReminder({ snapshot }) === null, "a full profile has no reminder");

  const missingPrices = applyAnswer(emptySnapshot(), {
    step: "business",
    businessName: "Ada's Kitchen",
    description: "Jollof",
  });
  assert(missingPrices.ok, "business step saves");
  if (!missingPrices.ok) return;
  const pricing = nextReminder({ snapshot: missingPrices.snapshot });
  assert(
    pricing?.message === "Your assistant can't answer pricing questions yet — add your prices",
    "pricing is the next reminder",
  );

  const dismissed = nextReminder({
    snapshot: missingPrices.snapshot,
    dismissed: [{ topic: "pricing", at: "2026-10-26T10:00:00.000Z" }],
  });
  assert(dismissed?.topic !== "pricing", "a dismissed topic stays hidden");

  const resurfaced = nextReminder({
    snapshot: missingPrices.snapshot,
    gaps: [{ topic: "pricing", at: "2026-10-26T12:00:00.000Z" }],
    dismissed: [{ topic: "pricing", at: "2026-10-26T10:00:00.000Z" }],
  });
  assert(resurfaced?.topic === "pricing", "a newer customer question brings the reminder back");
  assert(classifyQuestionTopic("how much is jollof?") === "pricing", "price questions are tagged");
  assert(classifyQuestionTopic("what time do you open on Sunday?") === "hours", "hours questions are tagged");
  assert(classifyQuestionTopic("can I get a refund?") === "refunds", "refund questions are tagged");
  assert(classifyQuestionTopic("hello") === null, "greetings are not gaps");
}

function testTrack1AndKnowledge(): void {
  const snapshot = filledProfile();
  const price = answerFromProfile(snapshot, "how much is jollof?");
  assert(price?.category === "pricing" && price.answer.includes("₦5,000"), `price answer drifted: ${price?.answer}`);
  const list = answerFromProfile(snapshot, "what are your prices?");
  assert(list?.answer.includes("Cake") && list.answer.includes("₦15,000"), "the price list is included");
  const hours = answerFromProfile(snapshot, "are you open on Sunday?");
  assert(hours?.answer === "We're closed on Sunday.", hours?.answer ?? "missing hours");
  const refund = answerFromProfile(snapshot, "what is your refund policy?");
  assert(refund?.answer.includes("No refunds after the food is prepared."), "refund comes from the profile");
  const delivery = answerFromProfile(snapshot, "do you deliver to VI?");
  assert(delivery?.answer.includes("₦1,500") && delivery.answer.includes("Lagos Island"), "delivery fee is stated");
  const pay = answerFromProfile(snapshot, "do you accept transfer?");
  assert(pay?.answer.includes("Bank transfer") && pay.answer.includes("POS"), "payment methods are stated");
  const who = answerFromProfile(snapshot, "what do you sell?");
  assert(who?.answer.includes("Jollof and small chops"), "the business description is used");
  assert(answerFromProfile(emptySnapshot(), "how much is jollof?") === null, "missing prices do not invent a number");
  assert(toneInstruction(snapshot.tone).toLowerCase().includes("friendly"), "tone is passed to the prompt");

  const drafts = profileKnowledgeDrafts(snapshot);
  assert(drafts.some((item) => item.section === "pricing" && item.price === 5000), "prices become knowledge items");
  assert(drafts.some((item) => item.title === "Refunds and returns"), "the refund is a knowledge item");
  assert(drafts.every((item) => item.tags.includes("interview")), "interview items are tagged");
  assert(!JSON.stringify(drafts).includes("Harbor"), "drafts do not contain sample businesses");
  assert(formatPrice(2500, "USD") === "USD 2500.00", "non-naira prices keep the currency code");
}

function testSummaryEditClearsAndRejects(): void {
  const snapshot = filledProfile();
  const cleared = replaceSnapshot(snapshot, { ...snapshot, prices: [], refundPolicy: "" });
  assert(cleared.ok, "summary save accepts a cleared section");
  if (!cleared.ok) return;
  assert(!completeness(cleared.snapshot).topics.find((topic) => topic.id === "pricing")?.filled, "clearing prices marks them missing");
  const bad = replaceSnapshot(snapshot, { ...snapshot, handoverWhen: "Complaints", handoverPhone: "" });
  assert(!bad.ok, "a handover note without a phone is rejected");
}

async function main(): Promise<void> {
  const tests = [
    ["empty profile and skip", testEmptyAndSkip],
    ["invalid answers", testFailures],
    ["score, reminder, and gap", testScoreReminderAndGap],
    ["track 1 and knowledge drafts", testTrack1AndKnowledge],
    ["summary edit", testSummaryEditClearsAndRejects],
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
  console.log(`\nBusiness profile tests: ${passed}/${tests.length} passed`);
  if (passed !== tests.length) process.exit(1);
}

void main();
