/**
 * Install offer, cache boundary, and push copy. These stay pure so a flaky
 * phone connection can never be answered with yesterday's inbox.
 */
import { readFileSync } from "node:fs";
import { isPrivateApiRequest } from "../src/pwa/cache-policy.ts";
import { installOffer, isAndroidDevice, isIosDevice } from "../src/pwa/install-offer.ts";
import { terkManifest } from "../src/pwa/manifest.ts";
import { escalationPush, newMessagePush } from "../src/pwa/push-copy.ts";
import { parsePushEndpoint, parsePushSubscriptionBody } from "../netlify/functions/_shared/push-request.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

const DAY = 24 * 60 * 60 * 1000;
const VENDOR = /\b(claude|anthropic|openai|chatgpt|gpt-\d|grok|gemini)\b/i;

function testPrivateApi(): void {
  assert(isPrivateApiRequest("/api/conversations"), "api is private");
  assert(isPrivateApiRequest("/.netlify/functions/chat"), "functions are private");
  assert(!isPrivateApiRequest("/app"), "app shell is not private");
  assert(!isPrivateApiRequest("/api"), "bare /api is not a request prefix");
  assert(!isPrivateApiRequest("/assets/index.js"), "built assets are not private");
}

function testInstallOffer(): void {
  const base = {
    standalone: false,
    dismissedAt: null as number | null,
    now: 1_000_000,
    ios: false,
    android: false,
    canPromptAndroid: false,
  };
  assert(installOffer({ ...base, standalone: true, canPromptAndroid: true }) === null, "installed app hides the prompt");
  assert(installOffer({ ...base, dismissedAt: base.now - DAY, canPromptAndroid: true }) === null, "14 day dismiss holds");
  assert(installOffer({ ...base, dismissedAt: base.now - 15 * DAY, canPromptAndroid: true }) === "android", "dismiss expires");
  assert(installOffer({ ...base, canPromptAndroid: true, ios: true }) === "android", "captured prompt wins");
  assert(installOffer({ ...base, ios: true }) === "ios", "ios gets the sheet");
  assert(installOffer({ ...base, android: true }) === "android", "android without the event still offers install");
  assert(installOffer(base) === null, "desktop with no prompt stays quiet");
  assert(isIosDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"), "iphone");
  assert(isIosDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit", 5), "ipad desktop ua");
  assert(!isIosDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit", 0), "mac is not ios");
  assert(isAndroidDevice("Mozilla/5.0 (Linux; Android 14; Pixel 7)"), "android");
  assert(!isAndroidDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"), "iphone is not android");
}

function testPushCopy(): void {
  const escalation = escalationPush({ customerName: "Ada", conversationId: "conv 1" });
  const message = newMessagePush({ customerName: "  ", conversationId: "conv/2" });
  assert(escalation.title === "A chat needs you", "escalation title");
  assert(escalation.body.includes("Ada"), "customer name");
  assert(escalation.url === "/app/conversations?conversation=conv%201", "encoded conversation");
  assert(message.title === "New message", "message title");
  assert(message.body.startsWith("A customer"), "blank name falls back");
  assert(message.url.includes("conv%2F2"), "encoded slash");
  const blob = JSON.stringify({ escalation, message, manifest: terkManifest });
  assert(!VENDOR.test(blob), "push and manifest copy stays white-label");
}

function testManifest(): void {
  assert(terkManifest.display === "standalone", "standalone");
  assert(terkManifest.start_url === "/app", "start url");
  assert(terkManifest.theme_color === "#17191c", "graphite theme");
  assert(terkManifest.background_color === "#17191c", "graphite background");
  const sizes = terkManifest.icons.map((icon) => `${icon.sizes}:${icon.purpose}`);
  assert(sizes.includes("192x192:any"), "192 icon");
  assert(sizes.includes("512x512:any"), "512 icon");
  assert(sizes.includes("512x512:maskable"), "maskable icon");
  assert(terkManifest.screenshots[0]?.form_factor === "narrow", "phone screenshot");
}

function testWorkerRefusesApiCache(): void {
  const worker = readFileSync("web/src/sw.ts", "utf8");
  assert(worker.includes("NetworkOnly"), "api route is network only");
  assert(worker.includes("isPrivateApiRequest"), "worker uses the shared rule");
  assert(worker.includes("/^\\/api\\//"), "navigation fallback skips api");
  assert(worker.includes("SKIP_WAITING"), "update toast can activate the waiting worker");
  assert(!worker.includes("staleWhileRevalidate") && !worker.includes("CacheFirst"), "no stale api strategy");
}

function testMigrationIsAdditive(): void {
  const sql = readFileSync("web/supabase/migrations/025_push_subscriptions.sql", "utf8");
  assert(sql.includes("CREATE TABLE IF NOT EXISTS push_subscriptions"), "creates the table");
  assert(!/\bDROP\b/i.test(sql), "does not drop anything");
  assert(sql.includes("ENABLE ROW LEVEL SECURITY"), "rls on");
}

function testSubscriptionBody(): void {
  const good = parsePushSubscriptionBody({
    endpoint: "https://updates.push.services.mozilla.com/wpush/v2/abc",
    keys: { p256dh: "key", auth: "auth" },
  });
  assert(good?.endpoint.startsWith("https://"), "accepts https");
  assert(parsePushSubscriptionBody({ endpoint: "http://example.com", keys: { p256dh: "k", auth: "a" } }) === null, "rejects http");
  assert(parsePushEndpoint({ endpoint: "https://example.com/push" }) === "https://example.com/push", "endpoint only");
  assert(parsePushEndpoint({ endpoint: "javascript:alert(1)" }) === null, "rejects non-https");
}

testPrivateApi();
testInstallOffer();
testPushCopy();
testManifest();
testWorkerRefusesApiCache();
testMigrationIsAdditive();
testSubscriptionBody();
console.log("pwa tests passed");
