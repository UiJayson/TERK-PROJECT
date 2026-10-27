import { createRequire } from "node:module";
import { isConfiguredSecret, getConfig } from "./config.ts";
import { deletePushSubscription, listPushSubscriptions } from "./push-store.ts";
import { escalationPush, newMessagePush, type OwnerPush } from "../../../src/pwa/push-copy.ts";

interface WebPushClient {
  setVapidDetails(subject: string, publicKey: string, privateKey: string): void;
  sendNotification(
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload?: string,
  ): Promise<unknown>;
}

const require = createRequire(import.meta.url);
const webpush = require("web-push") as WebPushClient;

function vapidReady(): { publicKey: string; privateKey: string; subject: string } | null {
  const { publicKey, privateKey, subject } = getConfig().vapid;
  if (!isConfiguredSecret(publicKey) || !isConfiguredSecret(privateKey) || !isConfiguredSecret(subject)) {
    return null;
  }
  if (!subject || (!/^mailto:/i.test(subject) && !/^https:\/\//i.test(subject))) return null;
  return { publicKey: publicKey!, privateKey: privateKey!, subject };
}

export function pushConfigured(): boolean {
  return vapidReady() != null;
}

export function pushPublicKey(): string | null {
  return vapidReady()?.publicKey ?? null;
}

export async function sendWorkspacePush(workspaceId: string, payload: OwnerPush): Promise<void> {
  const vapid = vapidReady();
  if (!vapid) return;
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  const subscriptions = await listPushSubscriptions(workspaceId);
  await Promise.all(
    subscriptions.map(async (subscription) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          JSON.stringify(payload),
        );
      } catch (error) {
        const status = typeof error === "object" && error && "statusCode" in error ? Number((error as { statusCode?: number }).statusCode) : 0;
        if (status === 404 || status === 410) {
          await deletePushSubscription(workspaceId, subscription.endpoint).catch(() => undefined);
          return;
        }
        console.error("push delivery failed:", status || error);
      }
    }),
  );
}

export async function notifyEscalationPush(input: {
  workspaceId: string;
  customerName?: string;
  conversationId?: string;
}): Promise<void> {
  try {
    await sendWorkspacePush(input.workspaceId, escalationPush(input));
  } catch (error) {
    console.error("escalation push failed:", error);
  }
}

export async function notifyNewMessagePush(input: {
  workspaceId: string;
  customerName?: string;
  conversationId?: string;
}): Promise<void> {
  try {
    await sendWorkspacePush(input.workspaceId, newMessagePush(input));
  } catch (error) {
    console.error("message push failed:", error);
  }
}
