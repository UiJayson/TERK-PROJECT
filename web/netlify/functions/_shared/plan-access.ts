/**
 * Plan gates that must stay pure so tests can lock the pilot flag.
 * PILOT_WHATSAPP_ALL_PLANS defaults off. It only widens the WhatsApp channel.
 */
export function isPilotWhatsAppAllPlans(
  envValue: string | undefined = process.env.PILOT_WHATSAPP_ALL_PLANS,
): boolean {
  const value = envValue?.trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes";
}

export function channelAllowedForPlan(input: {
  channel: string;
  planChannels: readonly string[];
  pilotWhatsAppAllPlans?: boolean;
}): boolean {
  if (input.channel === "whatsapp" && input.pilotWhatsAppAllPlans) return true;
  return input.planChannels.includes(input.channel);
}

/** Customers never see billing copy. The owner is notified separately. */
export function customerBillingBlock(): { reply: ""; suppressOutbound: true } {
  return { reply: "", suppressOutbound: true };
}
