/**
 * Phone-first business profile. Pure: no database. The wizard tables stay the
 * source of truth; this module turns a short interview into those rows, a
 * completeness score, knowledge-item drafts, and Track 1 answers.
 */

export const PROFILE_TOPICS = [
  "business",
  "pricing",
  "hours",
  "location",
  "payments",
  "refunds",
  "handover",
  "tone",
] as const;

export type ProfileTopic = (typeof PROFILE_TOPICS)[number];

export const PAYMENT_METHODS = [
  { id: "bank_transfer", label: "Bank transfer" },
  { id: "pos", label: "POS" },
  { id: "cash", label: "Cash" },
  { id: "card", label: "Card" },
  { id: "paystack", label: "Paystack link" },
] as const;

export type PaymentMethodId = (typeof PAYMENT_METHODS)[number]["id"];

export const TONES = [
  { id: "friendly", label: "Friendly" },
  { id: "formal", label: "Formal" },
  { id: "short", label: "Short" },
] as const;

export type ToneId = (typeof TONES)[number]["id"];

export interface ProfileHour {
  dayOfWeek: number;
  openTime: string | null;
  closeTime: string | null;
  isClosed: boolean;
}

export interface ProfilePrice {
  name: string;
  price: number;
  currency: string;
  description: string;
}

export interface ProfileSnapshot {
  businessName: string;
  description: string;
  supportEmail: string;
  phone: string;
  timezone: string;
  location: string;
  areasServed: string;
  offersDelivery: boolean | null;
  deliveryFee: number | null;
  deliveryAreas: string;
  paymentMethods: PaymentMethodId[];
  tone: ToneId | "";
  handoverWhen: string;
  handoverName: string;
  handoverPhone: string;
  hours: ProfileHour[];
  prices: ProfilePrice[];
  refundPolicy: string;
  refundWindowDays: number | null;
  cancellationPolicy: string;
  cancellationWindowDays: number | null;
  exchangePolicy: string;
  exchangeWindowDays: number | null;
  approvedAt: string | null;
}

export interface ProfileStepValueMap {
  business: { businessName: string; description: string };
  pricing: { items: Array<{ name: string; price: string }> };
  hours: { openDays: number[]; openTime: string; closeTime: string };
  location: {
    location: string;
    areasServed: string;
    delivery: "yes" | "no" | "";
    deliveryFee: string;
    deliveryAreas: string;
  };
  payments: { methods: string[] };
  refunds: { policy: string };
  handover: { when: string; name: string; phone: string };
  tone: { tone: string };
}

export type ProfileStepValue = {
  [K in ProfileTopic]: { step: K } & ProfileStepValueMap[K];
}[ProfileTopic];

export type ApplyResult =
  | { ok: true; snapshot: ProfileSnapshot; skipped: boolean }
  | { ok: false; error: string };

export interface CompletenessTopic {
  id: ProfileTopic;
  label: string;
  filled: boolean;
  message: string;
  href: string;
}

export interface Completeness {
  score: number;
  filled: number;
  total: number;
  topics: CompletenessTopic[];
}

export interface ProfileReminder {
  topic: ProfileTopic;
  message: string;
  href: string;
}

export interface InterviewKnowledgeDraft {
  section: "company" | "products" | "pricing" | "policies" | "faqs" | "brand_voice";
  type: "service" | "product" | "pricing" | "policy" | "faq";
  tags: string[];
  title: string;
  content: string;
  price: number | null;
  currency: string | null;
}

export interface ProfileAnswer {
  answer: string;
  category:
    | "refund_policy"
    | "cancellation_policy"
    | "exchange_policy"
    | "operating_hours"
    | "pricing"
    | "escalation_contact"
    | "business_info"
    | "delivery"
    | "payments"
    | "location"
    | "services";
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const TOPIC_LABEL: Record<ProfileTopic, string> = {
  business: "Business",
  pricing: "Prices",
  hours: "Opening hours",
  location: "Location and delivery",
  payments: "Payments",
  refunds: "Refunds and returns",
  handover: "Handover",
  tone: "Tone",
};

const TOPIC_MESSAGE: Record<ProfileTopic, string> = {
  business: "Add your business name and what you sell",
  pricing: "Your assistant can't answer pricing questions yet — add your prices",
  hours: "Your assistant can't answer opening-hours questions yet — add your hours",
  location: "Your assistant can't answer location or delivery questions yet — add them",
  payments: "Your assistant can't answer payment questions yet — add how you get paid",
  refunds: "Your assistant can't answer refund questions yet — add your policy",
  handover: "Add when a chat should be handed to you, and your phone number",
  tone: "Choose how the assistant should sound",
};

export function emptySnapshot(): ProfileSnapshot {
  return {
    businessName: "",
    description: "",
    supportEmail: "",
    phone: "",
    timezone: "Africa/Lagos",
    location: "",
    areasServed: "",
    offersDelivery: null,
    deliveryFee: null,
    deliveryAreas: "",
    paymentMethods: [],
    tone: "",
    handoverWhen: "",
    handoverName: "",
    handoverPhone: "",
    hours: [],
    prices: [],
    refundPolicy: "",
    refundWindowDays: null,
    cancellationPolicy: "",
    cancellationWindowDays: null,
    exchangePolicy: "",
    exchangeWindowDays: null,
    approvedAt: null,
  };
}

export function topicHref(topic: ProfileTopic): string {
  return `/app/onboarding?step=${topic}`;
}

export function isProfileTopic(value: string): value is ProfileTopic {
  return (PROFILE_TOPICS as readonly string[]).includes(value);
}

export function isPaymentMethod(value: string): value is PaymentMethodId {
  return PAYMENT_METHODS.some((method) => method.id === value);
}

export function isTone(value: string): value is ToneId {
  return TONES.some((tone) => tone.id === value);
}

export function paymentLabel(id: PaymentMethodId): string {
  return PAYMENT_METHODS.find((method) => method.id === id)?.label ?? id;
}

function clean(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function parsePriceInput(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/naira/gi, "")
    .replace(/₦/g, "")
    .replace(/,/g, "")
    .replace(/\s+/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0 || value > 1_000_000_000) return null;
  return value;
}

export function formatPrice(amount: number, currency: string): string {
  if (currency === "NGN") {
    const rounded = Number.isInteger(amount) ? amount : Math.round(amount * 100) / 100;
    const body = Number.isInteger(rounded)
      ? rounded.toLocaleString("en-US")
      : rounded.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `₦${body}`;
  }
  return `${currency} ${amount.toFixed(2)}`;
}

export function formatClock(hhmm: string | null): string {
  if (!hhmm) return "";
  const [hRaw, mRaw] = hhmm.slice(0, 5).split(":");
  const h = Number(hRaw);
  const m = Number(mRaw);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const period = h >= 12 ? "PM" : "AM";
  const hour12 = ((h + 11) % 12) + 1;
  return `${hour12}:${String(m).padStart(2, "0")} ${period}`;
}

function validClock(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function hoursFromSelection(
  openDays: number[],
  openTime: string,
  closeTime: string,
): ProfileHour[] {
  const open = new Set(openDays);
  return [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    isClosed: !open.has(dayOfWeek),
    openTime: open.has(dayOfWeek) ? openTime : null,
    closeTime: open.has(dayOfWeek) ? closeTime : null,
  }));
}

export function formatHours(hours: ProfileHour[]): string {
  const byDay = [...hours].sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  return byDay
    .map((day) =>
      day.isClosed
        ? `${DAY_NAMES[day.dayOfWeek]}: closed`
        : `${DAY_NAMES[day.dayOfWeek]}: ${formatClock(day.openTime)}–${formatClock(day.closeTime)}`,
    )
    .join("\n");
}

export function deliveryRuleText(snapshot: ProfileSnapshot): string {
  if (
    snapshot.offersDelivery === null &&
    !snapshot.deliveryAreas.trim() &&
    snapshot.deliveryFee == null
  ) {
    return "";
  }
  if (snapshot.offersDelivery === false) return "We do not offer delivery.";
  const fee =
    snapshot.deliveryFee == null
      ? ""
      : snapshot.deliveryFee === 0
        ? " Delivery is free."
        : ` Delivery fee is ${formatPrice(snapshot.deliveryFee, "NGN")}.`;
  const areas = snapshot.deliveryAreas.trim() ? ` Areas: ${snapshot.deliveryAreas.trim()}.` : "";
  return `We deliver.${fee}${areas}`.trim();
}

export function toneInstruction(tone: string): string {
  if (tone === "friendly") {
    return "Tone: warm and friendly, like a helpful shop attendant. Use plain words.";
  }
  if (tone === "formal") return "Tone: polite and formal. No slang.";
  if (tone === "short") return "Tone: very short. One or two sentences.";
  return "";
}

function clone(snapshot: ProfileSnapshot): ProfileSnapshot {
  return {
    ...snapshot,
    paymentMethods: [...snapshot.paymentMethods],
    hours: snapshot.hours.map((day) => ({ ...day })),
    prices: snapshot.prices.map((item) => ({ ...item })),
  };
}

export function applyAnswer(snapshot: ProfileSnapshot, value: ProfileStepValue): ApplyResult {
  const next = clone(snapshot);

  if (value.step === "business") {
    const businessName = clean(value.businessName);
    const description = clean(value.description);
    if (!businessName && !description) return { ok: true, snapshot: next, skipped: true };
    if (!businessName || !description) {
      return { ok: false, error: "Add both the name and what you sell, or skip this one." };
    }
    if (businessName.length > 200 || description.length > 2000) {
      return { ok: false, error: "That answer is too long." };
    }
    next.businessName = businessName;
    next.description = description;
    return { ok: true, snapshot: next, skipped: false };
  }

  if (value.step === "pricing") {
    const rows = value.items
      .map((item) => ({ name: clean(item.name), price: item.price.trim() }))
      .filter((item) => item.name || item.price);
    if (rows.length === 0) return { ok: true, snapshot: next, skipped: true };
    const prices: ProfilePrice[] = [];
    for (const row of rows) {
      if (!row.name || !row.price) {
        return { ok: false, error: "Each item needs a name and a price, like Haircut, 5000." };
      }
      const price = parsePriceInput(row.price);
      if (price == null) {
        return { ok: false, error: "Enter a price as a number, like 5000." };
      }
      prices.push({ name: row.name.slice(0, 200), price, currency: "NGN", description: "" });
    }
    next.prices = prices;
    return { ok: true, snapshot: next, skipped: false };
  }

  if (value.step === "hours") {
    const openDays = [...new Set(value.openDays)].filter((day) => day >= 0 && day <= 6);
    if (openDays.length === 0) return { ok: true, snapshot: next, skipped: true };
    const openTime = value.openTime.trim();
    const closeTime = value.closeTime.trim();
    if (!validClock(openTime) || !validClock(closeTime)) {
      return { ok: false, error: "Set an opening and closing time." };
    }
    if (closeTime <= openTime) {
      return { ok: false, error: "Closing time should be after opening time." };
    }
    next.hours = hoursFromSelection(openDays, openTime, closeTime);
    return { ok: true, snapshot: next, skipped: false };
  }

  if (value.step === "location") {
    const location = clean(value.location);
    const areasServed = clean(value.areasServed);
    const deliveryAreas = clean(value.deliveryAreas);
    const delivery = value.delivery;
    const feeRaw = value.deliveryFee.trim();
    if (!location && !areasServed && !delivery && !feeRaw && !deliveryAreas) {
      return { ok: true, snapshot: next, skipped: true };
    }
    if (location.length > 500 || areasServed.length > 500 || deliveryAreas.length > 500) {
      return { ok: false, error: "That answer is too long." };
    }
    let deliveryFee: number | null = null;
    if (delivery === "yes" && feeRaw) {
      if (/^free$/i.test(feeRaw)) deliveryFee = 0;
      else {
        const parsed = parsePriceInput(feeRaw);
        if (parsed == null) return { ok: false, error: "Enter the delivery fee as a number, or leave it blank." };
        deliveryFee = parsed;
      }
    }
    next.location = location;
    next.areasServed = areasServed;
    next.deliveryAreas = delivery === "yes" ? deliveryAreas : "";
    next.offersDelivery = delivery === "yes" ? true : delivery === "no" ? false : null;
    next.deliveryFee = delivery === "yes" ? deliveryFee : null;
    return { ok: true, snapshot: next, skipped: false };
  }

  if (value.step === "payments") {
    const methods = [...new Set(value.methods.filter(isPaymentMethod))];
    if (methods.length === 0) return { ok: true, snapshot: next, skipped: true };
    next.paymentMethods = methods;
    return { ok: true, snapshot: next, skipped: false };
  }

  if (value.step === "refunds") {
    const policy = value.policy.trim();
    if (!policy) return { ok: true, snapshot: next, skipped: true };
    if (policy.length > 2000) return { ok: false, error: "That policy is too long." };
    next.refundPolicy = policy;
    return { ok: true, snapshot: next, skipped: false };
  }

  if (value.step === "handover") {
    const when = clean(value.when);
    const name = clean(value.name);
    const phone = clean(value.phone);
    if (!when && !name && !phone) return { ok: true, snapshot: next, skipped: true };
    if (!when || !phone) {
      return {
        ok: false,
        error: "Say when to hand over, and the phone number to use, or skip this one.",
      };
    }
    if (when.length > 1000 || name.length > 200 || phone.length > 40) {
      return { ok: false, error: "That answer is too long." };
    }
    next.handoverWhen = when;
    next.handoverName = name;
    next.handoverPhone = phone;
    if (!next.phone) next.phone = phone;
    return { ok: true, snapshot: next, skipped: false };
  }

  const tone = value.tone.trim();
  if (!tone) return { ok: true, snapshot: next, skipped: true };
  if (!isTone(tone)) return { ok: false, error: "Pick friendly, formal, or short." };
  next.tone = tone;
  return { ok: true, snapshot: next, skipped: false };
}

export function isTopicFilled(snapshot: ProfileSnapshot, topic: ProfileTopic): boolean {
  if (topic === "business") return Boolean(snapshot.businessName.trim() && snapshot.description.trim());
  if (topic === "pricing") return snapshot.prices.some((item) => item.name.trim());
  if (topic === "hours") return snapshot.hours.some((day) => !day.isClosed && day.openTime && day.closeTime);
  if (topic === "location") {
    return Boolean(
      snapshot.location.trim() ||
        snapshot.areasServed.trim() ||
        snapshot.offersDelivery !== null,
    );
  }
  if (topic === "payments") return snapshot.paymentMethods.length > 0;
  if (topic === "refunds") return Boolean(snapshot.refundPolicy.trim());
  if (topic === "handover") return Boolean(snapshot.handoverWhen.trim() && snapshot.handoverPhone.trim());
  return Boolean(snapshot.tone);
}

export function completeness(snapshot: ProfileSnapshot): Completeness {
  const topics = PROFILE_TOPICS.map((id) => ({
    id,
    label: TOPIC_LABEL[id],
    filled: isTopicFilled(snapshot, id),
    message: TOPIC_MESSAGE[id],
    href: topicHref(id),
  }));
  const filled = topics.filter((topic) => topic.filled).length;
  return {
    score: Math.round((filled / topics.length) * 100),
    filled,
    total: topics.length,
    topics,
  };
}

export function nextReminder(input: {
  snapshot: ProfileSnapshot;
  gaps?: Array<{ topic: string; at: string }>;
  dismissed?: Array<{ topic: string; at: string }>;
}): ProfileReminder | null {
  const dismissedAt = new Map<string, string>();
  for (const row of input.dismissed ?? []) dismissedAt.set(row.topic, row.at);
  const gaps = [...(input.gaps ?? [])].sort((a, b) => (a.at < b.at ? 1 : -1));

  function hidden(topic: string, gapAt?: string): boolean {
    const dismissed = dismissedAt.get(topic);
    if (!dismissed) return false;
    if (gapAt && gapAt > dismissed) return false;
    return true;
  }

  for (const gap of gaps) {
    if (!isProfileTopic(gap.topic)) continue;
    if (isTopicFilled(input.snapshot, gap.topic)) continue;
    if (hidden(gap.topic, gap.at)) continue;
    return { topic: gap.topic, message: TOPIC_MESSAGE[gap.topic], href: topicHref(gap.topic) };
  }

  for (const topic of PROFILE_TOPICS) {
    if (isTopicFilled(input.snapshot, topic)) continue;
    if (hidden(topic)) continue;
    return { topic, message: TOPIC_MESSAGE[topic], href: topicHref(topic) };
  }
  return null;
}

export function profileKnowledgeDrafts(snapshot: ProfileSnapshot): InterviewKnowledgeDraft[] {
  const tags = ["interview"];
  const drafts: InterviewKnowledgeDraft[] = [];

  if (snapshot.businessName.trim()) {
    drafts.push({
      section: "company",
      type: "service",
      tags,
      title: "Business name",
      content: snapshot.businessName.trim(),
      price: null,
      currency: null,
    });
  }
  if (snapshot.description.trim()) {
    drafts.push({
      section: "company",
      type: "service",
      tags,
      title: "What the business sells",
      content: snapshot.description.trim(),
      price: null,
      currency: null,
    });
  }
  if (snapshot.hours.some((day) => !day.isClosed)) {
    drafts.push({
      section: "company",
      type: "faq",
      tags,
      title: "Opening hours",
      content: formatHours(snapshot.hours),
      price: null,
      currency: null,
    });
  }
  const place = [snapshot.location.trim(), snapshot.areasServed.trim() ? `Areas served: ${snapshot.areasServed.trim()}` : ""]
    .filter(Boolean)
    .join("\n");
  const delivery = deliveryRuleText(snapshot);
  if (place || delivery) {
    drafts.push({
      section: "company",
      type: "faq",
      tags,
      title: "Location and delivery",
      content: [place, delivery].filter(Boolean).join("\n"),
      price: null,
      currency: null,
    });
  }
  if (snapshot.paymentMethods.length > 0) {
    drafts.push({
      section: "faqs",
      type: "faq",
      tags,
      title: "How customers pay",
      content: `We accept ${snapshot.paymentMethods.map(paymentLabel).join(", ")}.`,
      price: null,
      currency: null,
    });
  }
  for (const item of snapshot.prices) {
    if (!item.name.trim()) continue;
    drafts.push({
      section: "pricing",
      type: "pricing",
      tags,
      title: item.name.trim(),
      content: `${item.name.trim()}: ${formatPrice(item.price, item.currency || "NGN")}.`,
      price: item.price,
      currency: item.currency || "NGN",
    });
  }
  if (snapshot.refundPolicy.trim()) {
    drafts.push({
      section: "policies",
      type: "policy",
      tags,
      title: "Refunds and returns",
      content: snapshot.refundPolicy.trim(),
      price: null,
      currency: null,
    });
  }
  if (snapshot.handoverWhen.trim()) {
    const who = [snapshot.handoverName.trim(), snapshot.handoverPhone.trim()].filter(Boolean).join(", ");
    drafts.push({
      section: "faqs",
      type: "faq",
      tags,
      title: "When to hand over to a person",
      content: who
        ? `${snapshot.handoverWhen.trim()} Contact: ${who}.`
        : snapshot.handoverWhen.trim(),
      price: null,
      currency: null,
    });
  }
  if (snapshot.tone) {
    const label = TONES.find((tone) => tone.id === snapshot.tone)?.label ?? snapshot.tone;
    drafts.push({
      section: "brand_voice",
      type: "service",
      tags,
      title: "Reply tone",
      content: `${label}. ${toneInstruction(snapshot.tone)}`,
      price: null,
      currency: null,
    });
  }
  return drafts;
}

export interface SummarySection {
  id: ProfileTopic;
  title: string;
  lines: string[];
  filled: boolean;
}

export function summarySections(snapshot: ProfileSnapshot): SummarySection[] {
  const score = completeness(snapshot);
  const filled = (id: ProfileTopic) => score.topics.find((topic) => topic.id === id)?.filled ?? false;
  return [
    {
      id: "business",
      title: "Business",
      filled: filled("business"),
      lines: [
        snapshot.businessName.trim() || "Name not added",
        snapshot.description.trim() || "What you sell is not added",
      ],
    },
    {
      id: "pricing",
      title: "Prices",
      filled: filled("pricing"),
      lines:
        snapshot.prices.length > 0
          ? snapshot.prices.map((item) => `${item.name}: ${formatPrice(item.price, item.currency || "NGN")}`)
          : ["No prices yet"],
    },
    {
      id: "hours",
      title: "Opening hours",
      filled: filled("hours"),
      lines: snapshot.hours.length > 0 ? formatHours(snapshot.hours).split("\n") : ["Hours not added"],
    },
    {
      id: "location",
      title: "Location and delivery",
      filled: filled("location"),
      lines: [
        snapshot.location.trim() || "Location not added",
        snapshot.areasServed.trim() ? `Areas: ${snapshot.areasServed.trim()}` : "Areas not added",
        deliveryRuleText(snapshot) || "Delivery not added",
      ],
    },
    {
      id: "payments",
      title: "Payments",
      filled: filled("payments"),
      lines:
        snapshot.paymentMethods.length > 0
          ? [snapshot.paymentMethods.map(paymentLabel).join(", ")]
          : ["Payment methods not added"],
    },
    {
      id: "refunds",
      title: "Refunds and returns",
      filled: filled("refunds"),
      lines: [snapshot.refundPolicy.trim() || "Refund policy not added"],
    },
    {
      id: "handover",
      title: "Handover",
      filled: filled("handover"),
      lines: [
        snapshot.handoverWhen.trim() || "Handover rules not added",
        [snapshot.handoverName.trim(), snapshot.handoverPhone.trim()].filter(Boolean).join(" · ") ||
          "Contact not added",
      ],
    },
    {
      id: "tone",
      title: "Tone",
      filled: filled("tone"),
      lines: [snapshot.tone ? TONES.find((tone) => tone.id === snapshot.tone)?.label ?? snapshot.tone : "Tone not chosen"],
    },
  ];
}

function normalizeQuery(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

function askedAboutRefund(q: string): boolean {
  return /\b(refund|return)\b/.test(q);
}
function askedAboutCancellation(q: string): boolean {
  return /\bcancel(l?ation)?\b/.test(q);
}
function askedAboutExchange(q: string): boolean {
  return /\bexchange\b/.test(q);
}
function askedAboutHours(q: string): boolean {
  return /\b(hours|open(ing)?|close|closing|when.*open|when.*close)\b/.test(q);
}
function askedAboutDelivery(q: string): boolean {
  return /\b(deliver|delivery|dispatch)\b/.test(q);
}
function askedAboutPayments(q: string): boolean {
  return /\b(payment methods?|how (do|can) (i|we) pay|paystack|bank transfer|pos|pay with cash|pay by card|do you accept)\b/.test(q);
}
function askedAboutPricing(q: string): boolean {
  return /\b(prices?|pricing|costs?|how much|charges?|fees?|rates?)\b/.test(q);
}
function askedAboutLocation(q: string): boolean {
  return /\b(where (are|is)|address|located|location|areas served)\b/.test(q);
}
function askedAboutServices(q: string): boolean {
  return /\b(what do you (sell|do|offer)|what (services|products)|do you (sell|offer)|your services|your products)\b/.test(q);
}
function askedAboutEscalation(q: string): boolean {
  return /\b(speak to|talk to|human|manager|contact|escalate|complaint|support (email|phone))\b/.test(q);
}

function dayFromQuery(q: string): number | null {
  for (let i = 0; i < DAY_NAMES.length; i++) {
    if (q.includes(DAY_NAMES[i].toLowerCase())) return i;
  }
  return null;
}

function policySentence(label: string, rule: string, windowDays: number | null): string {
  const window = windowDays ? ` (within ${windowDays} days)` : "";
  return `${label}${window}: ${rule}`;
}

export function answerFromProfile(snapshot: ProfileSnapshot, query: string): ProfileAnswer | null {
  const q = normalizeQuery(query);

  if (askedAboutRefund(q) && snapshot.refundPolicy.trim()) {
    return {
      answer: policySentence("Our refund policy", snapshot.refundPolicy.trim(), snapshot.refundWindowDays),
      category: "refund_policy",
    };
  }
  if (askedAboutCancellation(q) && snapshot.cancellationPolicy.trim()) {
    return {
      answer: policySentence(
        "Cancellation policy",
        snapshot.cancellationPolicy.trim(),
        snapshot.cancellationWindowDays,
      ),
      category: "cancellation_policy",
    };
  }
  if (askedAboutExchange(q) && snapshot.exchangePolicy.trim()) {
    return {
      answer: policySentence("Exchange policy", snapshot.exchangePolicy.trim(), snapshot.exchangeWindowDays),
      category: "exchange_policy",
    };
  }
  if (askedAboutHours(q) && snapshot.hours.length > 0) {
    const specificDay = dayFromQuery(q);
    if (specificDay !== null) {
      const day = snapshot.hours.find((item) => item.dayOfWeek === specificDay);
      if (day?.isClosed) {
        return { answer: `We're closed on ${DAY_NAMES[specificDay]}.`, category: "operating_hours" };
      }
      if (day && !day.isClosed) {
        return {
          answer: `On ${DAY_NAMES[specificDay]} we're open ${formatClock(day.openTime)}–${formatClock(day.closeTime)}.`,
          category: "operating_hours",
        };
      }
    } else {
      return { answer: `Our opening hours:\n${formatHours(snapshot.hours)}`, category: "operating_hours" };
    }
  }
  if (askedAboutDelivery(q)) {
    const rule = deliveryRuleText(snapshot);
    if (rule) return { answer: rule, category: "delivery" };
  }
  if (askedAboutPayments(q) && snapshot.paymentMethods.length > 0) {
    return {
      answer: `We accept ${snapshot.paymentMethods.map(paymentLabel).join(", ")}.`,
      category: "payments",
    };
  }

  const priced = snapshot.prices.filter((item) => item.name.trim());
  if (priced.length > 0) {
    for (const item of priced) {
      if (q.includes(item.name.toLowerCase())) {
        return {
          answer: `${item.name}: ${formatPrice(item.price, item.currency || "NGN")}.`,
          category: "pricing",
        };
      }
    }
    if (askedAboutPricing(q)) {
      const lines = priced.slice(0, 8).map((item) => `• ${item.name}: ${formatPrice(item.price, item.currency || "NGN")}`);
      return { answer: `Here's our current pricing:\n${lines.join("\n")}`, category: "pricing" };
    }
  }

  if (askedAboutLocation(q) && (snapshot.location.trim() || snapshot.areasServed.trim())) {
    const bits = [];
    if (snapshot.location.trim()) bits.push(`We're at ${snapshot.location.trim()}.`);
    if (snapshot.areasServed.trim()) bits.push(`We serve ${snapshot.areasServed.trim()}.`);
    return { answer: bits.join(" "), category: "location" };
  }
  if (askedAboutServices(q) && (snapshot.businessName.trim() || snapshot.description.trim())) {
    const name = snapshot.businessName.trim() || "We";
    const what = snapshot.description.trim();
    return {
      answer: what ? `${name}: ${what}` : name,
      category: "services",
    };
  }
  if (askedAboutEscalation(q) && (snapshot.handoverPhone.trim() || snapshot.supportEmail.trim() || snapshot.phone.trim())) {
    const name = snapshot.handoverName.trim() || snapshot.businessName.trim() || "our team";
    const bits: string[] = [];
    if (snapshot.supportEmail.trim()) bits.push(`email ${snapshot.supportEmail.trim()}`);
    const phone = snapshot.handoverPhone.trim() || snapshot.phone.trim();
    if (phone) bits.push(`call ${phone}`);
    if (bits.length > 0) {
      return {
        answer: `You can reach ${name} directly: ${bits.join(" or ")}.`,
        category: "escalation_contact",
      };
    }
  }
  if (/\b(email|phone|contact|reach|call)\b/.test(q)) {
    const bits: string[] = [];
    if (snapshot.supportEmail.trim()) bits.push(`email ${snapshot.supportEmail.trim()}`);
    if (snapshot.phone.trim()) bits.push(`phone ${snapshot.phone.trim()}`);
    if (bits.length > 0) {
      return {
        answer: `You can contact ${snapshot.businessName.trim() || "us"} by ${bits.join(" or ")}.`,
        category: "business_info",
      };
    }
  }
  return null;
}

export function classifyQuestionTopic(message: string): ProfileTopic | null {
  const q = normalizeQuery(message);
  if (!q) return null;
  if (askedAboutRefund(q)) return "refunds";
  if (askedAboutHours(q)) return "hours";
  if (askedAboutDelivery(q) || askedAboutLocation(q)) return "location";
  if (askedAboutPayments(q)) return "payments";
  if (askedAboutPricing(q)) return "pricing";
  if (askedAboutServices(q)) return "business";
  if (askedAboutEscalation(q)) return "handover";
  return null;
}

export function reminderForTopic(topic: ProfileTopic): ProfileReminder {
  return { topic, message: TOPIC_MESSAGE[topic], href: topicHref(topic) };
}

function asText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return clean(value).slice(0, max);
}

/** Summary editor save. Empty fields clear that part of the profile. */
export function replaceSnapshot(previous: ProfileSnapshot, raw: unknown): ApplyResult {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Profile is required." };
  const body = raw as Record<string, unknown>;
  const next = clone(previous);
  next.businessName = asText(body.businessName, 200);
  next.description = asText(body.description, 2000);
  next.location = asText(body.location, 500);
  next.areasServed = asText(body.areasServed, 500);
  next.deliveryAreas = asText(body.deliveryAreas, 500);
  next.handoverWhen = asText(body.handoverWhen, 1000);
  next.handoverName = asText(body.handoverName, 200);
  next.handoverPhone = asText(body.handoverPhone, 40);
  next.refundPolicy = asText(body.refundPolicy, 2000);
  next.phone = asText(body.phone, 40) || next.handoverPhone || previous.phone;
  if (body.offersDelivery === true || body.offersDelivery === false) next.offersDelivery = body.offersDelivery;
  else next.offersDelivery = null;
  if (next.offersDelivery !== true) {
    next.deliveryFee = null;
    next.deliveryAreas = "";
  } else if (body.deliveryFee == null || body.deliveryFee === "") {
    next.deliveryFee = null;
  } else if (typeof body.deliveryFee === "number" && body.deliveryFee >= 0) {
    next.deliveryFee = body.deliveryFee;
  } else return { ok: false, error: "Enter the delivery fee as a number." };

  const tone = typeof body.tone === "string" ? body.tone.trim() : "";
  if (tone && !isTone(tone)) return { ok: false, error: "Pick friendly, formal, or short." };
  next.tone = isTone(tone) ? tone : "";

  const methods = Array.isArray(body.paymentMethods) ? body.paymentMethods.filter(isPaymentMethod) : [];
  next.paymentMethods = [...new Set(methods)];

  if (!Array.isArray(body.prices)) {
    next.prices = [];
  } else {
    const prices: ProfilePrice[] = [];
    for (const item of body.prices) {
      if (!item || typeof item !== "object") continue;
      const row = item as Record<string, unknown>;
      const name = asText(row.name, 200);
      const price = typeof row.price === "number" ? row.price : parsePriceInput(String(row.price ?? ""));
      if (!name && (price == null || row.price === "")) continue;
      if (!name || price == null) return { ok: false, error: "Each item needs a name and a price." };
      const currency = row.currency === "USD" ? "USD" : "NGN";
      prices.push({
        name,
        price,
        currency,
        description: asText(row.description, 500),
      });
    }
    next.prices = prices;
  }

  if (!Array.isArray(body.hours) || body.hours.length === 0) {
    next.hours = [];
  } else if (body.hours.length !== 7) {
    return { ok: false, error: "Hours need all seven days." };
  } else {
    const hours: ProfileHour[] = [];
    for (const item of body.hours) {
      if (!item || typeof item !== "object") return { ok: false, error: "Hours need all seven days." };
      const row = item as Record<string, unknown>;
      const dayOfWeek = Number(row.dayOfWeek);
      if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
        return { ok: false, error: "Hours need all seven days." };
      }
      const isClosed = row.isClosed === true;
      const openTime = typeof row.openTime === "string" ? row.openTime.slice(0, 5) : "";
      const closeTime = typeof row.closeTime === "string" ? row.closeTime.slice(0, 5) : "";
      if (!isClosed) {
        if (!validClock(openTime) || !validClock(closeTime) || closeTime <= openTime) {
          return { ok: false, error: "Closing time should be after opening time." };
        }
      }
      hours.push({
        dayOfWeek,
        isClosed,
        openTime: isClosed ? null : openTime,
        closeTime: isClosed ? null : closeTime,
      });
    }
    if (new Set(hours.map((day) => day.dayOfWeek)).size !== 7) {
      return { ok: false, error: "Hours need all seven days." };
    }
    next.hours = hours.sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  }

  if (next.handoverWhen && !next.handoverPhone) {
    return { ok: false, error: "Add the phone number for handover, or clear the handover note." };
  }
  return { ok: true, snapshot: next, skipped: false };
}
