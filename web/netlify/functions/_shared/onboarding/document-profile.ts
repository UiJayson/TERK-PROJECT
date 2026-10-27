/**
 * Turn an uploaded business document into profile fields.
 * Pure: no database and no model call. A value is kept only when the
 * document itself contains it. Anything missing or thin stays a question.
 */

import {
  PROFILE_TOPICS,
  applyAnswer,
  emptySnapshot,
  isPaymentMethod,
  parsePriceInput,
  type PaymentMethodId,
  type ProfileSnapshot,
  type ProfileTopic,
  type ToneId,
} from "./profile-interview.ts";

export type DocumentEngine = "ready" | "unavailable";

export interface DocumentProfilePlan {
  engine: DocumentEngine;
  snapshot: ProfileSnapshot;
  topics: ProfileTopic[];
}

const DAY_WORDS: Array<{ index: number; names: string[] }> = [
  { index: 0, names: ["sunday", "sun"] },
  { index: 1, names: ["monday", "mon"] },
  { index: 2, names: ["tuesday", "tue", "tues"] },
  { index: 3, names: ["wednesday", "wed"] },
  { index: 4, names: ["thursday", "thu", "thur", "thurs"] },
  { index: 5, names: ["friday", "fri"] },
  { index: 6, names: ["saturday", "sat"] },
];

const BLANK = /^(n\/a|na|none|unknown|not specified|tbd|null|undefined|-)$/i;

export function unavailableDocumentPlan(existing: ProfileSnapshot = emptySnapshot()): DocumentProfilePlan {
  return {
    engine: "unavailable",
    snapshot: existing,
    topics: [...PROFILE_TOPICS],
  };
}

export function parseDocumentModelJson(content: string): Record<string, unknown> | null {
  const trimmed = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const value = JSON.parse(trimmed.slice(start, end + 1)) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Questions still required after a grounded read. Empty means the summary. */
export function planFromExtraction(input: {
  text: string;
  raw: unknown;
  existing?: ProfileSnapshot;
}): DocumentProfilePlan {
  const existing = input.existing ?? emptySnapshot();
  const extracted = snapshotFromDocument(input.text, input.raw);
  const snapshot = fillGaps(existing, extracted);
  return {
    engine: "ready",
    snapshot,
    topics: PROFILE_TOPICS.filter((topic) => topicStrength(snapshot, topic) !== "covered"),
  };
}

export function topicStrength(snapshot: ProfileSnapshot, topic: ProfileTopic): "missing" | "weak" | "covered" {
  if (topic === "business") {
    const name = snapshot.businessName.trim();
    const description = snapshot.description.trim();
    if (!name && !description) return "missing";
    if (!name || description.length < 12 || description.toLowerCase() === name.toLowerCase()) return "weak";
    return "covered";
  }
  if (topic === "pricing") return snapshot.prices.some((item) => item.name.trim() && item.price >= 0) ? "covered" : "missing";
  if (topic === "hours") {
    return snapshot.hours.some((day) => !day.isClosed && day.openTime && day.closeTime) ? "covered" : "missing";
  }
  if (topic === "location") {
    const place = Boolean(snapshot.location.trim() || snapshot.areasServed.trim());
    if (!place && snapshot.offersDelivery == null) return "missing";
    if (!place || snapshot.offersDelivery == null) return "weak";
    if (snapshot.offersDelivery && snapshot.deliveryFee == null && !snapshot.deliveryAreas.trim()) return "weak";
    return "covered";
  }
  if (topic === "payments") return snapshot.paymentMethods.length > 0 ? "covered" : "missing";
  if (topic === "refunds") {
    const policy = snapshot.refundPolicy.trim();
    if (!policy) return "missing";
    return policy.length >= 8 ? "covered" : "weak";
  }
  if (topic === "handover") {
    const when = snapshot.handoverWhen.trim();
    const phone = snapshot.handoverPhone.trim();
    if (!when && !phone) return "missing";
    return when && phone ? "covered" : "weak";
  }
  return snapshot.tone ? "covered" : "missing";
}

function snapshotFromDocument(text: string, raw: unknown): ProfileSnapshot {
  const body = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  let snapshot = emptySnapshot();

  const businessName = groundedPhrase(text, textOf(body.businessName), 80);
  const description = groundedPhrase(text, textOf(body.description), 280);
  const sell = description.toLowerCase() === businessName.toLowerCase() ? "" : description;
  if (businessName || sell) {
    const applied = applyAnswer(snapshot, { step: "business", businessName, description: sell });
    if (applied.ok && !applied.skipped) snapshot = applied.snapshot;
    else {
      snapshot = { ...snapshot, businessName: businessName || snapshot.businessName, description: sell || snapshot.description };
    }
  }

  const prices = pricesFromModel(text, body.prices);
  if (prices.length > 0) {
    const applied = applyAnswer(snapshot, { step: "pricing", items: prices });
    if (applied.ok && !applied.skipped) snapshot = applied.snapshot;
  }

  const hours = hoursFromText(text);
  if (hours) {
    const applied = applyAnswer(snapshot, { step: "hours", ...hours });
    if (applied.ok && !applied.skipped) snapshot = applied.snapshot;
  }

  const location = groundedPhrase(text, textOf(body.location), 180);
  const areasServed = groundedPhrase(text, textOf(body.areasServed), 180);
  const delivery = deliveryFromText(text);
  const deliveryAreas = delivery === "yes" ? groundedPhrase(text, textOf(body.deliveryAreas), 180) : "";
  const deliveryFee = delivery === "yes" ? deliveryFeeFromText(text) : "";
  if (location || areasServed || delivery) {
    const applied = applyAnswer(snapshot, {
      step: "location",
      location,
      areasServed,
      delivery,
      deliveryFee,
      deliveryAreas,
    });
    if (applied.ok && !applied.skipped) snapshot = applied.snapshot;
  }

  const methods = paymentsFromText(text);
  if (methods.length > 0) {
    const applied = applyAnswer(snapshot, { step: "payments", methods });
    if (applied.ok && !applied.skipped) snapshot = applied.snapshot;
  }

  const policy = groundedPhrase(text, textOf(body.refundPolicy), 400) || refundLine(text);
  if (policy) {
    const applied = applyAnswer(snapshot, { step: "refunds", policy });
    if (applied.ok && !applied.skipped) snapshot = applied.snapshot;
  }

  const when = groundedPhrase(text, textOf(body.handoverWhen), 300);
  const name = groundedPhrase(text, textOf(body.handoverName), 80);
  const phone = phoneFromText(text, textOf(body.handoverPhone));
  if (when || name || phone) {
    const applied = applyAnswer(snapshot, { step: "handover", when, name, phone });
    if (applied.ok && !applied.skipped) snapshot = applied.snapshot;
    else if (when || phone) {
      snapshot = {
        ...snapshot,
        handoverWhen: snapshot.handoverWhen || when,
        handoverName: snapshot.handoverName || name,
        handoverPhone: snapshot.handoverPhone || phone,
      };
    }
  }

  const tone = toneFromText(text);
  if (tone) {
    const applied = applyAnswer(snapshot, { step: "tone", tone });
    if (applied.ok && !applied.skipped) snapshot = applied.snapshot;
  }

  return snapshot;
}

function fillGaps(existing: ProfileSnapshot, extracted: ProfileSnapshot): ProfileSnapshot {
  const next: ProfileSnapshot = JSON.parse(JSON.stringify(existing)) as ProfileSnapshot;
  if (!next.businessName.trim() && extracted.businessName) next.businessName = extracted.businessName;
  if (!next.description.trim() && extracted.description) next.description = extracted.description;
  if (next.prices.length === 0 && extracted.prices.length > 0) next.prices = extracted.prices;
  if (!next.hours.some((day) => !day.isClosed) && extracted.hours.some((day) => !day.isClosed)) {
    next.hours = extracted.hours;
  }
  if (!next.location.trim() && extracted.location) next.location = extracted.location;
  if (!next.areasServed.trim() && extracted.areasServed) next.areasServed = extracted.areasServed;
  if (next.offersDelivery == null && extracted.offersDelivery != null) {
    next.offersDelivery = extracted.offersDelivery;
    next.deliveryFee = extracted.deliveryFee;
    next.deliveryAreas = extracted.deliveryAreas;
  } else if (next.offersDelivery === true) {
    if (next.deliveryFee == null && extracted.deliveryFee != null) next.deliveryFee = extracted.deliveryFee;
    if (!next.deliveryAreas.trim() && extracted.deliveryAreas) next.deliveryAreas = extracted.deliveryAreas;
  }
  if (next.paymentMethods.length === 0 && extracted.paymentMethods.length > 0) {
    next.paymentMethods = extracted.paymentMethods;
  }
  if (!next.refundPolicy.trim() && extracted.refundPolicy) next.refundPolicy = extracted.refundPolicy;
  if (!next.handoverWhen.trim() && extracted.handoverWhen) next.handoverWhen = extracted.handoverWhen;
  if (!next.handoverName.trim() && extracted.handoverName) next.handoverName = extracted.handoverName;
  if (!next.handoverPhone.trim() && extracted.handoverPhone) {
    next.handoverPhone = extracted.handoverPhone;
    if (!next.phone.trim()) next.phone = extracted.handoverPhone;
  }
  if (!next.tone && extracted.tone) next.tone = extracted.tone;
  return next;
}

function textOf(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return "";
  const cleaned = value.replace(/\s+/g, " ").trim();
  return BLANK.test(cleaned) ? "" : cleaned;
}

function norm(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function containsPhrase(document: string, phrase: string): boolean {
  const needle = norm(phrase);
  if (needle.length < 2) return false;
  return norm(document).includes(needle);
}

function groundedPhrase(document: string, candidate: string, max: number): string {
  const cleaned = textOf(candidate);
  if (!cleaned) return "";
  if (cleaned.length <= max && containsPhrase(document, cleaned)) return cleaned;
  const parts = cleaned.split(/(?<=[.!?])\s+/);
  const hits = parts.filter((part) => part.length >= 8 && part.length <= max && containsPhrase(document, part));
  hits.sort((left, right) => right.length - left.length);
  return hits[0] ?? "";
}

function amountAppears(text: string, amount: number): boolean {
  if (!Number.isFinite(amount) || amount < 0) return false;
  const whole = String(Math.round(amount));
  return new RegExp(`(?<!\\d)${whole}(?!\\d)`).test(text.replace(/,/g, ""));
}

function nameNearAmount(text: string, name: string, amount: number): boolean {
  const flat = text.replace(/,/g, "");
  const lower = flat.toLowerCase();
  const needle = name.toLowerCase();
  const amountRe = new RegExp(`(?<!\\d)${Math.round(amount)}(?!\\d)`);
  let from = 0;
  while (from < lower.length) {
    const at = lower.indexOf(needle, from);
    if (at < 0) return false;
    const window = flat.slice(Math.max(0, at - 48), at + needle.length + 48);
    if (amountRe.test(window)) return true;
    from = at + Math.max(needle.length, 1);
  }
  return false;
}

function pricesFromModel(text: string, value: unknown): Array<{ name: string; price: string }> {
  if (!Array.isArray(value)) return [];
  const items: Array<{ name: string; price: string }> = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const name = groundedPhrase(text, textOf(row.name), 80);
    const price = parsePriceInput(textOf(row.price));
    if (!name || price == null) continue;
    if (!amountAppears(text, price) || !nameNearAmount(text, name, price)) continue;
    items.push({ name, price: String(price) });
  }
  return items;
}

function clocksIn(text: string): string[] {
  const found = new Set<string>();
  const pattern = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|\b([01]?\d|2[0-3]):([0-5]\d)\b/gi;
  for (const match of text.matchAll(pattern)) {
    if (match[3]) {
      let hour = Number(match[1]);
      const minute = match[2] ? Number(match[2]) : 0;
      const suffix = match[3].toLowerCase();
      if (suffix === "pm" && hour < 12) hour += 12;
      if (suffix === "am" && hour === 12) hour = 0;
      if (hour <= 23 && minute <= 59) found.add(pad(hour) + ":" + pad(minute));
    } else if (match[4] != null && match[5] != null) {
      found.add(pad(Number(match[4])) + ":" + match[5]);
    }
  }
  return [...found];
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function supportedOpenDays(text: string): number[] {
  const days = new Set<number>();
  const lower = text.toLowerCase();
  for (const day of DAY_WORDS) {
    if (day.names.some((name) => new RegExp(`\\b${name}\\b`).test(lower))) days.add(day.index);
  }
  if (/\bweekdays?\b/.test(lower) || /mon(?:day)?\s*(?:–|-|to)\s*fri(?:day)?/.test(lower)) {
    for (const day of [1, 2, 3, 4, 5]) days.add(day);
  }
  if (/mon(?:day)?\s*(?:–|-|to)\s*sat(?:urday)?/.test(lower)) {
    for (const day of [1, 2, 3, 4, 5, 6]) days.add(day);
  }
  if (/\bweekends?\b/.test(lower)) {
    days.add(0);
    days.add(6);
  }
  if (/\b(every day|daily|7 days a week)\b/.test(lower)) {
    for (let day = 0; day <= 6; day += 1) days.add(day);
  }
  for (const day of DAY_WORDS) {
    if (!days.has(day.index)) continue;
    if (dayIsClosed(text, day.names)) days.delete(day.index);
  }
  return [...days];
}

function dayIsClosed(text: string, names: string[]): boolean {
  const otherDay = (window: string, name: string) =>
    DAY_WORDS.some((day) => day.names.some((other) => other !== name && new RegExp(`\\b${other}\\b`, "i").test(window)));
  return names.some((name) => {
    const after = new RegExp(`\\b${name}\\b([^.]{0,40})`, "i").exec(text);
    if (after && /\bclosed\b/i.test(after[1] ?? "") && !otherDay(after[1] ?? "", name)) return true;
    return new RegExp(`\\bclosed\\b(?:\\s+on)?\\s+${name}\\b`, "i").test(text);
  });
}

function hoursFromText(text: string): { openDays: number[]; openTime: string; closeTime: string } | null {
  const clocks = clocksIn(text);
  if (clocks.length !== 2) return null;
  const ordered = [...clocks].sort();
  const openTime = ordered[0] ?? "";
  const closeTime = ordered[1] ?? "";
  if (!openTime || !closeTime || closeTime <= openTime) return null;
  const openDays = supportedOpenDays(text);
  if (openDays.length === 0) return null;
  return { openDays, openTime, closeTime };
}

function deliveryFromText(text: string): "yes" | "no" | "" {
  const yes = /\b(we deliver|home delivery|delivery available|delivery fee|deliveries|doorstep|offer delivery|offers delivery)\b/i.test(text)
    || /\bdelivery\s*:\s*yes\b/i.test(text);
  const no = /\b(no delivery|pickup only|pick-up only|collection only|do not deliver|don't deliver)\b/i.test(text)
    || /\bdelivery\s*:\s*no\b/i.test(text);
  if (yes === no) return "";
  return yes ? "yes" : "no";
}

function deliveryFeeFromText(text: string): string {
  if (/\bfree delivery\b|\bdelivery is free\b/i.test(text)) return "0";
  const match = /delivery(?:\s+fee)?[^.\n]{0,40}?(\d{1,3}(?:,\d{3})+|\d+)/i.exec(text);
  if (!match?.[1]) return "";
  const parsed = parsePriceInput(match[1]);
  return parsed == null ? "" : String(parsed);
}

function paymentsFromText(text: string): PaymentMethodId[] {
  const found: PaymentMethodId[] = [];
  if (/\bbank transfer\b/i.test(text)) found.push("bank_transfer");
  if (/\bpos\b/i.test(text) || /point of sale/i.test(text)) found.push("pos");
  if (/\bcash\b/i.test(text)) found.push("cash");
  if (/\b(?:debit |credit )?cards?\b/i.test(text)) found.push("card");
  if (/\bpaystack\b/i.test(text)) found.push("paystack");
  return found.filter(isPaymentMethod);
}

function refundLine(text: string): string {
  const line = text
    .split(/\n+/)
    .map((entry) => entry.replace(/\s+/g, " ").trim())
    .find((entry) => /\b(refund|return)s?\b/i.test(entry) && entry.length >= 8 && entry.length <= 400);
  return line && containsPhrase(text, line) ? line : "";
}

function phoneFromText(text: string, candidate: string): string {
  const wanted = candidate.replace(/\D/g, "");
  if (wanted.length < 7 || wanted.length > 15) return "";
  const digits = text.replace(/\D/g, "");
  const tail = wanted.slice(-10);
  if (!digits.includes(wanted) && !(tail.length >= 10 && digits.includes(tail))) return "";
  return candidate.replace(/\s+/g, " ").trim().slice(0, 40);
}

function toneFromText(text: string): ToneId | "" {
  const hits: ToneId[] = [];
  if (/\bfriendly\b/i.test(text)) hits.push("friendly");
  if (/\bformal\b/i.test(text)) hits.push("formal");
  if (/\b(?:keep it short|short replies|be brief|concise)\b/i.test(text)) hits.push("short");
  return hits.length === 1 ? hits[0] : "";
}
