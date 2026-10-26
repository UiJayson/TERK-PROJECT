/**
 * Persist the phone-first business profile into the 021 structured tables
 * plus the additive columns from 024. Track 1 and the interview API both
 * read this snapshot.
 */

import { createId } from "../auth-crypto.ts";
import { updateWorkspaceProfile } from "../auth-store.ts";
import { createDashboardNotification, ensureDbConnection, getSql } from "../db.ts";
import { replaceInterviewKnowledge } from "../knowledge-items-store.ts";
import { replaceOperatingHours, replacePricingItems } from "./business-store.ts";
import {
  answerFromProfile,
  completeness,
  deliveryRuleText,
  emptySnapshot,
  isPaymentMethod,
  isProfileTopic,
  isTone,
  nextReminder,
  profileKnowledgeDrafts,
  classifyQuestionTopic,
  reminderForTopic,
  type Completeness,
  type ProfileHour,
  type ProfilePrice,
  type ProfileReminder,
  type ProfileSnapshot,
} from "./profile-interview.ts";

export class ProfileMigrationRequired extends Error {
  constructor() {
    super("PROFILE_MIGRATION_REQUIRED");
    this.name = "ProfileMigrationRequired";
  }
}

function isMissingSchema(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  const code = String((error as { code?: unknown }).code);
  return code === "42703" || code === "42P01";
}

function text(value: unknown): string {
  return value == null ? "" : String(value);
}

function clock(value: unknown): string | null {
  if (value == null || value === "") return null;
  return String(value).slice(0, 5);
}

function money(value: unknown): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function methodsFrom(value: unknown): ProfileSnapshot["paymentMethods"] {
  return text(value)
    .split(",")
    .map((item) => item.trim())
    .filter(isPaymentMethod);
}

async function readProfileRow(workspaceId: string): Promise<ProfileSnapshot> {
  const db = getSql();
  const base = emptySnapshot();
  try {
    const rows = await db`
      SELECT business_name, industry, support_email, phone, timezone,
             description, location_text, areas_served, offers_delivery,
             delivery_fee, delivery_areas, payment_methods, tone,
             handover_when, profile_approved_at
      FROM business_profiles
      WHERE workspace_id = ${workspaceId}
      LIMIT 1
    `;
    if (rows.length === 0) return base;
    const row = rows[0];
    const tone = text(row.tone);
    return {
      ...base,
      businessName: text(row.business_name),
      description: text(row.description) || text(row.industry),
      supportEmail: text(row.support_email),
      phone: text(row.phone),
      timezone: text(row.timezone) || "Africa/Lagos",
      location: text(row.location_text),
      areasServed: text(row.areas_served),
      offersDelivery: row.offers_delivery == null ? null : Boolean(row.offers_delivery),
      deliveryFee: money(row.delivery_fee),
      deliveryAreas: text(row.delivery_areas),
      paymentMethods: methodsFrom(row.payment_methods),
      tone: isTone(tone) ? tone : "",
      handoverWhen: text(row.handover_when),
      approvedAt: row.profile_approved_at ? new Date(String(row.profile_approved_at)).toISOString() : null,
    };
  } catch (error) {
    if (!isMissingSchema(error)) throw error;
    const rows = await db`
      SELECT business_name, industry, support_email, phone, timezone
      FROM business_profiles
      WHERE workspace_id = ${workspaceId}
      LIMIT 1
    `;
    if (rows.length === 0) return base;
    const row = rows[0];
    return {
      ...base,
      businessName: text(row.business_name),
      description: text(row.industry),
      supportEmail: text(row.support_email),
      phone: text(row.phone),
      timezone: text(row.timezone) || "Africa/Lagos",
    };
  }
}

function padHours(hours: ProfileHour[]): ProfileHour[] {
  if (hours.length === 0) return [];
  const byDay = new Map(hours.map((day) => [day.dayOfWeek, day]));
  return [0, 1, 2, 3, 4, 5, 6].map(
    (dayOfWeek) =>
      byDay.get(dayOfWeek) ?? {
        dayOfWeek,
        isClosed: true,
        openTime: null,
        closeTime: null,
      },
  );
}

export async function loadProfileSnapshot(workspaceId: string): Promise<ProfileSnapshot> {
  await ensureDbConnection();
  const db = getSql();
  const snapshot = await readProfileRow(workspaceId);

  const [hours, prices, policies, contacts] = await Promise.all([
    db`
      SELECT day_of_week, open_time, close_time, is_closed
      FROM operating_hours
      WHERE workspace_id = ${workspaceId}
      ORDER BY day_of_week ASC
    `,
    db`
      SELECT name, description, price, currency
      FROM pricing_items
      WHERE workspace_id = ${workspaceId}
      ORDER BY name ASC
    `,
    db`
      SELECT policy_type, rule_text, window_days
      FROM policy_records
      WHERE workspace_id = ${workspaceId}
      ORDER BY version DESC
    `,
    db`
      SELECT role, name, email, phone
      FROM escalation_contacts
      WHERE workspace_id = ${workspaceId}
      ORDER BY role ASC
    `,
  ]);

  snapshot.hours = padHours(
    hours.map((row) => ({
      dayOfWeek: Number(row.day_of_week),
      openTime: row.is_closed ? null : clock(row.open_time),
      closeTime: row.is_closed ? null : clock(row.close_time),
      isClosed: Boolean(row.is_closed),
    })),
  );
  snapshot.prices = prices.map((row) => ({
    name: text(row.name),
    description: text(row.description),
    price: money(row.price) ?? 0,
    currency: text(row.currency) || "NGN",
  }));

  for (const row of policies) {
    const type = text(row.policy_type);
    const rule = text(row.rule_text);
    const windowDays = row.window_days == null ? null : Number(row.window_days);
    if (type === "refund" && !snapshot.refundPolicy) {
      snapshot.refundPolicy = rule;
      snapshot.refundWindowDays = windowDays;
    } else if (type === "cancellation" && !snapshot.cancellationPolicy) {
      snapshot.cancellationPolicy = rule;
      snapshot.cancellationWindowDays = windowDays;
    } else if (type === "exchange" && !snapshot.exchangePolicy) {
      snapshot.exchangePolicy = rule;
      snapshot.exchangeWindowDays = windowDays;
    }
  }

  const contact =
    contacts.find((row) => text(row.role) === "manager") ??
    contacts.find((row) => text(row.role) === "support") ??
    contacts[0];
  if (contact) {
    if (!snapshot.handoverName) snapshot.handoverName = text(contact.name);
    if (!snapshot.handoverPhone) snapshot.handoverPhone = text(contact.phone);
    if (!snapshot.supportEmail && text(contact.email)) snapshot.supportEmail = text(contact.email);
    if (!snapshot.phone && text(contact.phone)) snapshot.phone = text(contact.phone);
  }

  return snapshot;
}

async function writePolicies(workspaceId: string, snapshot: ProfileSnapshot): Promise<void> {
  const db = getSql();
  const rows: Array<{ type: string; rule: string; windowDays: number | null }> = [
    { type: "refund", rule: snapshot.refundPolicy.trim(), windowDays: snapshot.refundWindowDays },
    {
      type: "cancellation",
      rule: snapshot.cancellationPolicy.trim(),
      windowDays: snapshot.cancellationWindowDays,
    },
    { type: "exchange", rule: snapshot.exchangePolicy.trim(), windowDays: snapshot.exchangeWindowDays },
    { type: "delivery", rule: deliveryRuleText(snapshot), windowDays: null },
  ];
  await db.begin(async (tx) => {
    for (const row of rows) {
      await tx`
        DELETE FROM policy_records
        WHERE workspace_id = ${workspaceId} AND policy_type = ${row.type}
      `;
      if (!row.rule) continue;
      await tx`
        INSERT INTO policy_records
          (id, workspace_id, policy_type, rule_text, window_days, version)
        VALUES
          (${createId("pol")}, ${workspaceId}, ${row.type}, ${row.rule}, ${row.windowDays}, 1)
      `;
    }
  });
}

export async function saveProfileSnapshot(
  workspaceId: string,
  snapshot: ProfileSnapshot,
  options?: { approve?: boolean },
): Promise<void> {
  await ensureDbConnection();
  const db = getSql();
  const approveAt = options?.approve ? new Date().toISOString() : null;
  try {
    await db.begin(async (tx) => {
      await tx`
        INSERT INTO business_profiles (
          id, workspace_id, business_name, industry, support_email, phone, timezone,
          description, location_text, areas_served, offers_delivery, delivery_fee,
          delivery_areas, payment_methods, tone, handover_when, profile_approved_at,
          created_at, updated_at
        ) VALUES (
          ${createId("biz")}, ${workspaceId}, ${snapshot.businessName}, ${snapshot.description.slice(0, 120)},
          ${snapshot.supportEmail}, ${snapshot.phone || snapshot.handoverPhone},
          ${snapshot.timezone || "Africa/Lagos"},
          ${snapshot.description}, ${snapshot.location}, ${snapshot.areasServed},
          ${snapshot.offersDelivery}, ${snapshot.deliveryFee}, ${snapshot.deliveryAreas},
          ${snapshot.paymentMethods.join(",")}, ${snapshot.tone}, ${snapshot.handoverWhen},
          ${approveAt}, now(), now()
        )
        ON CONFLICT (workspace_id) DO UPDATE SET
          business_name = EXCLUDED.business_name,
          industry = EXCLUDED.industry,
          support_email = EXCLUDED.support_email,
          phone = EXCLUDED.phone,
          timezone = EXCLUDED.timezone,
          description = EXCLUDED.description,
          location_text = EXCLUDED.location_text,
          areas_served = EXCLUDED.areas_served,
          offers_delivery = EXCLUDED.offers_delivery,
          delivery_fee = EXCLUDED.delivery_fee,
          delivery_areas = EXCLUDED.delivery_areas,
          payment_methods = EXCLUDED.payment_methods,
          tone = EXCLUDED.tone,
          handover_when = EXCLUDED.handover_when,
          profile_approved_at = COALESCE(EXCLUDED.profile_approved_at, business_profiles.profile_approved_at),
          updated_at = now()
      `;
      await tx`
        DELETE FROM escalation_contacts
        WHERE workspace_id = ${workspaceId} AND role = 'manager'
      `;
      if (snapshot.handoverPhone.trim()) {
        await tx`
          INSERT INTO escalation_contacts
            (id, workspace_id, role, name, email, phone)
          VALUES
            (${createId("esc")}, ${workspaceId}, 'manager', ${snapshot.handoverName},
             ${snapshot.supportEmail}, ${snapshot.handoverPhone})
        `;
      }
    });
    await writePolicies(workspaceId, snapshot);
  } catch (error) {
    if (isMissingSchema(error)) throw new ProfileMigrationRequired();
    throw error;
  }

  if (snapshot.hours.length === 7) {
    await replaceOperatingHours(
      workspaceId,
      snapshot.hours.map((day) => ({
        dayOfWeek: day.dayOfWeek,
        openTime: day.isClosed ? null : day.openTime,
        closeTime: day.isClosed ? null : day.closeTime,
        isClosed: day.isClosed,
      })),
    );
  } else if (snapshot.hours.length === 0) {
    await db`DELETE FROM operating_hours WHERE workspace_id = ${workspaceId}`;
  }

  const prices: ProfilePrice[] = snapshot.prices.filter((item) => item.name.trim());
  await replacePricingItems(
    workspaceId,
    prices.map((item) => ({
      name: item.name,
      description: item.description,
      price: item.price,
      currency: item.currency || "NGN",
    })),
  );

  await resolveFilledGaps(workspaceId, snapshot).catch((error) => {
    console.warn("profile gap resolve failed:", error);
  });
}

async function resolveFilledGaps(workspaceId: string, snapshot: ProfileSnapshot): Promise<void> {
  const db = getSql();
  const filled = completeness(snapshot).topics.filter((topic) => topic.filled).map((topic) => topic.id);
  if (filled.length === 0) return;
  try {
    await db`
      UPDATE knowledge_gaps
      SET resolved_at = now()
      WHERE workspace_id = ${workspaceId}
        AND resolved_at IS NULL
        AND topic = ANY(${filled})
    `;
  } catch (error) {
    if (isMissingSchema(error)) return;
    throw error;
  }
}

export async function listProfileSignals(workspaceId: string): Promise<{
  gaps: Array<{ topic: string; at: string }>;
  dismissed: Array<{ topic: string; at: string }>;
}> {
  await ensureDbConnection();
  const db = getSql();
  try {
    const [gaps, dismissed] = await Promise.all([
      db`
        SELECT topic, max(created_at) AS at
        FROM knowledge_gaps
        WHERE workspace_id = ${workspaceId} AND resolved_at IS NULL
        GROUP BY topic
      `,
      db`
        SELECT topic, dismissed_at AS at
        FROM profile_reminder_dismissals
        WHERE workspace_id = ${workspaceId}
      `,
    ]);
    return {
      gaps: gaps.map((row) => ({ topic: text(row.topic), at: new Date(String(row.at)).toISOString() })),
      dismissed: dismissed.map((row) => ({
        topic: text(row.topic),
        at: new Date(String(row.at)).toISOString(),
      })),
    };
  } catch (error) {
    if (isMissingSchema(error)) return { gaps: [], dismissed: [] };
    throw error;
  }
}

export interface ProfileView {
  snapshot: ProfileSnapshot;
  completeness: Completeness;
  reminder: ProfileReminder | null;
}

export async function loadProfileView(workspaceId: string): Promise<ProfileView> {
  const snapshot = await loadProfileSnapshot(workspaceId);
  const signals = await listProfileSignals(workspaceId);
  return {
    snapshot,
    completeness: completeness(snapshot),
    reminder: nextReminder({ snapshot, ...signals }),
  };
}

async function ensureReminderNotification(
  workspaceId: string,
  reminder: ProfileReminder,
): Promise<void> {
  const db = getSql();
  const existing = await db`
    SELECT id FROM notifications
    WHERE workspace_id = ${workspaceId}
      AND type = 'profile_incomplete'
      AND is_read = false
      AND metadata->>'topic' = ${reminder.topic}
    LIMIT 1
  `;
  if (existing.length > 0) return;
  await createDashboardNotification({
    id: createId("ntf"),
    workspaceId,
    type: "profile_incomplete",
    title: "Finish your business profile",
    message: reminder.message,
    link: reminder.href,
    metadata: { topic: reminder.topic },
  });
}

export async function dismissProfileReminder(workspaceId: string, topic: string): Promise<ProfileView> {
  if (!isProfileTopic(topic)) throw new Error("PROFILE_INVALID:topic");
  await ensureDbConnection();
  const db = getSql();
  try {
    await db`
      INSERT INTO profile_reminder_dismissals (workspace_id, topic, dismissed_at)
      VALUES (${workspaceId}, ${topic}, now())
      ON CONFLICT (workspace_id, topic) DO UPDATE SET dismissed_at = now()
    `;
  } catch (error) {
    if (isMissingSchema(error)) throw new ProfileMigrationRequired();
    throw error;
  }
  return loadProfileView(workspaceId);
}

export async function approveBusinessProfile(
  workspaceId: string,
  snapshot: ProfileSnapshot,
  workspaceName: string,
): Promise<{ view: ProfileView; workspaceName: string; renamed: boolean }> {
  if (!snapshot.businessName.trim()) {
    throw new Error("PROFILE_INVALID:business_name");
  }
  await saveProfileSnapshot(workspaceId, snapshot, { approve: true });
  const saved = await loadProfileSnapshot(workspaceId);
  const drafts = profileKnowledgeDrafts(saved);
  const knowledge = await replaceInterviewKnowledge(
    workspaceId,
    drafts,
    workspaceName,
    snapshot.businessName.trim(),
  );
  const view = await loadProfileView(workspaceId);
  if (view.reminder) {
    await ensureReminderNotification(workspaceId, view.reminder).catch((error) => {
      console.warn("profile reminder notification failed:", error);
    });
  }
  return { view, workspaceName: knowledge.workspaceName, renamed: knowledge.renamed };
}

export async function recordProfileGap(workspaceId: string, question: string): Promise<void> {
  const topic = classifyQuestionTopic(question);
  if (!topic) return;
  const snapshot = await loadProfileSnapshot(workspaceId);
  if (completeness(snapshot).topics.find((item) => item.id === topic)?.filled) return;
  await ensureDbConnection();
  const db = getSql();
  try {
    const open = await db`
      SELECT id FROM knowledge_gaps
      WHERE workspace_id = ${workspaceId} AND topic = ${topic} AND resolved_at IS NULL
      LIMIT 1
    `;
    if (open.length === 0) {
      await db`
        INSERT INTO knowledge_gaps (id, workspace_id, topic, question)
        VALUES (${createId("gap")}, ${workspaceId}, ${topic}, ${question.slice(0, 500)})
      `;
    }
    await ensureReminderNotification(workspaceId, reminderForTopic(topic));
  } catch (error) {
    if (isMissingSchema(error)) return;
    throw error;
  }
}

export async function answerTrack1(workspaceId: string, query: string) {
  const snapshot = await loadProfileSnapshot(workspaceId);
  return answerFromProfile(snapshot, query);
}
