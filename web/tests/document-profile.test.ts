/**
 * Document upload fills only facts written in the file.
 * Missing or thin fields stay questions. A failed read asks every question.
 */
import {
  parseDocumentModelJson,
  planFromExtraction,
  topicStrength,
  unavailableDocumentPlan,
} from "../netlify/functions/_shared/onboarding/document-profile.ts";
import { emptySnapshot, type ProfileSnapshot } from "../netlify/functions/_shared/onboarding/profile-interview.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

const FULL = `
Ada's Kitchen
We sell jollof, small chops, and weekend cakes.
Jollof plate ₦5,000
Small chops ₦3,500
Monday to Saturday, 9:00–18:00. Sunday closed.
Shop: Lekki Phase 1, Lagos
Areas: Lekki, VI, Ikoyi
We deliver. Delivery fee ₦1,500 within Lagos Island.
Pay by bank transfer, POS, or cash.
No refunds after the food is prepared.
Hand over complaints and custom orders to Ada Okafor on 08030000000.
Sound friendly.
`.trim();

const FAITHFUL = {
  businessName: "Ada's Kitchen",
  description: "We sell jollof, small chops, and weekend cakes.",
  prices: [
    { name: "Jollof plate", price: "5000" },
    { name: "Small chops", price: "3500" },
  ],
  location: "Lekki Phase 1, Lagos",
  areasServed: "Lekki, VI, Ikoyi",
  deliveryAreas: "Lagos Island",
  refundPolicy: "No refunds after the food is prepared.",
  handoverWhen: "complaints and custom orders",
  handoverName: "Ada Okafor",
  handoverPhone: "08030000000",
};

function testCompleteDocumentSkipsQuestions(): void {
  const plan = planFromExtraction({ text: FULL, raw: FAITHFUL });
  assert(plan.engine === "ready", "a readable document is ready");
  assert(plan.topics.length === 0, `a complete document goes to the summary, left ${plan.topics.join(",")}`);
  assert(plan.snapshot.businessName === "Ada's Kitchen", "the name is copied");
  assert(plan.snapshot.prices.length === 2, "both prices are copied");
  assert(plan.snapshot.prices[0]?.price === 5000, "the jollof price is 5000");
  assert(plan.snapshot.offersDelivery === true, "delivery is yes");
  assert(plan.snapshot.deliveryFee === 1500, "the delivery fee is copied");
  assert(plan.snapshot.paymentMethods.join(",") === "bank_transfer,pos,cash", "payment methods are copied");
  assert(plan.snapshot.tone === "friendly", "the tone is copied");
  assert(plan.snapshot.handoverPhone === "08030000000", "the handover phone is copied");
  assert(plan.snapshot.hours.some((day) => day.dayOfWeek === 0 && day.isClosed), "Sunday stays closed");
  assert(plan.snapshot.hours.some((day) => day.dayOfWeek === 1 && !day.isClosed), "Monday is open");
  assert(plan.snapshot.hours.some((day) => day.dayOfWeek === 6 && !day.isClosed), "Saturday stays open when only Sunday is closed");
}

function testOnlyMissingQuestions(): void {
  const text = `
Ada's Kitchen
We sell jollof, small chops, and weekend cakes.
Shop: Lekki Phase 1, Lagos
`.trim();
  const plan = planFromExtraction({
    text,
    raw: {
      businessName: "Ada's Kitchen",
      description: "We sell jollof, small chops, and weekend cakes.",
      location: "Lekki Phase 1, Lagos",
    },
  });
  assert(plan.topics.includes("pricing"), "prices are still a question");
  assert(plan.topics.includes("hours"), "hours are still a question");
  assert(plan.topics.includes("payments"), "payments are still a question");
  assert(plan.topics.includes("refunds"), "the refund policy is still a question");
  assert(plan.topics.includes("handover"), "handover is still a question");
  assert(plan.topics.includes("tone"), "tone is still a question");
  assert(plan.topics.includes("location"), "delivery was not stated, so location stays a question");
  assert(!plan.topics.includes("business"), "the business name and what they sell are enough");
  assert(plan.snapshot.location === "Lekki Phase 1, Lagos", "the address is prefilled");
  assert(plan.snapshot.offersDelivery == null, "delivery is not guessed");
  assert(topicStrength(plan.snapshot, "location") === "weak", "an address without delivery is weak");
}

function testNeverInvents(): void {
  const plan = planFromExtraction({
    text: FULL,
    raw: {
      ...FAITHFUL,
      prices: [{ name: "Jollof plate", price: "99999" }, { name: "Invented cake", price: "1000" }],
      handoverPhone: "08099999999",
      paymentMethods: ["card"],
      description: "A famous restaurant known across West Africa.",
      tone: "formal",
    },
  });
  assert(!plan.snapshot.prices.some((item) => item.price === 99999), "a price that is not in the document is dropped");
  assert(!plan.snapshot.prices.some((item) => item.name === "Invented cake"), "an item that is not in the document is dropped");
  assert(plan.snapshot.prices.some((item) => item.name === "Jollof plate" && item.price === 5000) === false, "the invented jollof price replaces nothing");
  assert(plan.snapshot.handoverPhone !== "08099999999", "an invented phone is dropped");
  assert(!plan.snapshot.paymentMethods.includes("card"), "card is not added unless the document says card");
  assert(plan.snapshot.paymentMethods.includes("cash"), "cash stays because the document says cash");
  assert(!plan.snapshot.description.includes("West Africa"), "a paraphrase is dropped");
  assert(plan.snapshot.tone === "friendly", "the document says friendly, not the guessed tone");
}

function testMixedHoursAreNotFlattened(): void {
  const text = "Monday to Friday 9:00-17:00. Saturday 10:00-14:00.";
  const plan = planFromExtraction({ text, raw: { businessName: "Ada's Kitchen" } });
  assert(plan.snapshot.hours.length === 0, "two different shifts are not collapsed into one");
  assert(plan.topics.includes("hours"), "mixed hours stay a question");
}

function testEngineUnavailableAsksEverything(): void {
  const existing: ProfileSnapshot = { ...emptySnapshot(), businessName: "Bloom & Vine", description: "Flowers and bouquets for events" };
  const plan = unavailableDocumentPlan(existing);
  assert(plan.engine === "unavailable", "the engine is unavailable");
  assert(plan.topics.length === 8, "every question is asked");
  assert(plan.snapshot.businessName === "Bloom & Vine", "an unavailable read does not invent or wipe");
  assert(plan.snapshot.prices.length === 0, "no prices are invented");
}

function testExistingAnswersAreKept(): void {
  const existing: ProfileSnapshot = {
    ...emptySnapshot(),
    businessName: "Bloom & Vine",
    description: "Flowers and bouquets for events",
  };
  const plan = planFromExtraction({ text: FULL, raw: FAITHFUL, existing });
  assert(plan.snapshot.businessName === "Bloom & Vine", "a saved business name is not replaced");
  assert(plan.snapshot.description.startsWith("Flowers"), "a saved description is not replaced");
  assert(plan.snapshot.prices.length === 2, "empty prices are filled from the document");
  assert(!plan.topics.includes("business"), "the saved business is already covered");
}

function testJsonParse(): void {
  const parsed = parseDocumentModelJson("```json\n{\"businessName\":\"Ada's Kitchen\"}\n```");
  assert(parsed?.businessName === "Ada's Kitchen", "fenced JSON is accepted");
  assert(parseDocumentModelJson("I could not read that.") == null, "prose is not a profile");
}

function main(): void {
  const tests = [
    ["complete document", testCompleteDocumentSkipsQuestions],
    ["missing questions", testOnlyMissingQuestions],
    ["no invented values", testNeverInvents],
    ["mixed hours", testMixedHoursAreNotFlattened],
    ["engine unavailable", testEngineUnavailableAsksEverything],
    ["keep saved answers", testExistingAnswersAreKept],
    ["json parse", testJsonParse],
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
  console.log(`\nDocument profile tests: ${passed}/${tests.length} passed`);
  if (passed !== tests.length) process.exit(1);
}

main();
