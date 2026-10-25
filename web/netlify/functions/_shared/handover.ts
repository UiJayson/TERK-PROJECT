import { redactString } from "./redact.ts";

export const ESCALATED_HOLD_REPLY =
  "A team member will continue this conversation shortly. Thank you for your patience.";

export const ASSISTANT_RESUMED_REPLY = "I'm here again and can take your next question.";

export interface EscalatedInboundPlan {
  reply: string;
  suppressOutbound: boolean;
  storeHold: boolean;
}

/** The hold line goes out once per escalation. Later inbound messages are saved and not answered by the model. */
export function escalatedInboundPlan(holdAlreadySent: boolean): EscalatedInboundPlan {
  if (holdAlreadySent) {
    return { reply: "", suppressOutbound: true, storeHold: false };
  }
  return { reply: ESCALATED_HOLD_REPLY, suppressOutbound: false, storeHold: true };
}

export function messageTimestamps(now = Date.now()): { customer: string; followUp: string } {
  return {
    customer: new Date(now).toISOString(),
    followUp: new Date(now + 1).toISOString(),
  };
}

export type StaffDeliveryPlan =
  | { deliver: false }
  | { deliver: false; status: "failed"; error: string }
  | { deliver: true; to: string; phoneNumberId: string; accessToken: string };

export function planStaffWhatsAppDelivery(input: {
  channel: string;
  phone?: string | null;
  phoneNumberId?: string | null;
  accessToken?: string | null;
}): StaffDeliveryPlan {
  if (input.channel !== "whatsapp") return { deliver: false };
  const phone = input.phone?.trim() ?? "";
  if (!phone) {
    return { deliver: false, status: "failed", error: "No customer WhatsApp number on this conversation." };
  }
  const phoneNumberId = input.phoneNumberId?.trim() ?? "";
  const accessToken = input.accessToken?.trim() ?? "";
  if (!phoneNumberId || !accessToken) {
    return { deliver: false, status: "failed", error: "WhatsApp is not connected for this workspace." };
  }
  return { deliver: true, to: phone, phoneNumberId, accessToken };
}

export function deliveryErrorText(error: unknown): string {
  const raw = error instanceof Error ? error.message : "WhatsApp send failed";
  return redactString(raw).slice(0, 300);
}
