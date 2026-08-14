import { checkRateLimit, clientIp } from "./rate-limit.ts";

/**
 * Rate limits for the public embed/chat surface.
 *
 * Three layers, all enforced in chat.ts:
 *  - per client IP: stops a single machine flooding any widget.
 *  - per public key: caps total AI spend per workspace widget even when the
 *    traffic is distributed across many IPs (botnets, large NATs).
 *  - invalid-key probes per IP: slows public-key enumeration attempts to a
 *    crawl (keys are 122-bit random UUIDs, so enumeration is already
 *    infeasible — this just makes probing loud and slow).
 *
 * All three checks are Postgres-backed (same rate_limits table used by auth)
 * so limits are global across all serverless instances. Falls back to the
 * per-instance in-memory limiter if Postgres is unreachable.
 */
export const EMBED_LIMITS = {
  perIpPerMinute: 30,
  perKeyPerMinute: 120,
  invalidKeyProbesPerIpPer10Min: 10,
} as const;

const MINUTE_MS = 60 * 1000;

export interface EmbedRateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  reason?: "ip" | "public_key" | "invalid_key_probes";
}

/** Per-IP throttle for the public chat endpoint. */
export async function checkEmbedIpLimit(req: Request): Promise<EmbedRateLimitResult> {
  const result = await checkRateLimit(`chat:${clientIp(req)}`, EMBED_LIMITS.perIpPerMinute, MINUTE_MS);
  return { ...result, reason: result.allowed ? undefined : "ip" };
}

/** Per-public-key throttle — caps a workspace widget's total message rate. */
export async function checkEmbedKeyLimit(publicKey: string): Promise<EmbedRateLimitResult> {
  const result = await checkRateLimit(
    `embed-key:${publicKey}`,
    EMBED_LIMITS.perKeyPerMinute,
    MINUTE_MS,
  );
  return { ...result, reason: result.allowed ? undefined : "public_key" };
}

/**
 * Call after a public-key lookup misses. Returns not-allowed once an IP has
 * burned through its probe budget, letting the caller reply 429 instead of
 * 404 and starving enumeration scripts of signal.
 */
export async function recordInvalidKeyProbe(req: Request): Promise<EmbedRateLimitResult> {
  const result = await checkRateLimit(
    `embed-badkey:${clientIp(req)}`,
    EMBED_LIMITS.invalidKeyProbesPerIpPer10Min,
    10 * MINUTE_MS,
  );
  return { ...result, reason: result.allowed ? undefined : "invalid_key_probes" };
}
