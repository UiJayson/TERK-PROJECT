export interface ParsedPushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

function httpsEndpoint(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2000) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

function key(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 256) return null;
  return trimmed;
}

export function parsePushEndpoint(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  return httpsEndpoint((body as { endpoint?: unknown }).endpoint);
}

export function parsePushSubscriptionBody(body: unknown): ParsedPushSubscription | null {
  if (!body || typeof body !== "object") return null;
  const record = body as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  const endpoint = httpsEndpoint(record.endpoint);
  const p256dh = key(record.keys?.p256dh);
  const auth = key(record.keys?.auth);
  if (!endpoint || !p256dh || !auth) return null;
  return { endpoint, p256dh, auth };
}
