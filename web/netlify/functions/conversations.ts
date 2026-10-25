import type { Config, Context } from "@netlify/functions";
import { withObservability } from "./_shared/observability.ts";
import { jsonResponse, optionsResponse, requireAuthWithWorkspaceAccess, withRole } from "./_shared/auth-http.ts";
import { apiResponseCache, getOrCompute, invalidateWorkspaceCaches, workspaceCacheKey } from "./_shared/cache.ts";
import { cachedJsonResponse } from "./_shared/http-cache.ts";
import * as db from "./_shared/db.ts";
import { sanitizeText } from "./_shared/sanitize.ts";
import { appendStaffReply, listConversationsPage, recordAssistantResume, resumeAssistant } from "./_shared/runtime-store.ts";
import { getWhatsAppSendCredentials } from "./_shared/channels-store.ts";
import { ASSISTANT_RESUMED_REPLY, deliveryErrorText, planStaffWhatsAppDelivery } from "./_shared/handover.ts";
import { sendTextMessage } from "./_shared/whatsapp-sender.ts";

const LIST_CACHE_TTL_MS = 5_000; // dedup window: identical requests within 5s share one DB read

async function handler(req: Request, context: Context) {
  if (req.method === "OPTIONS") return optionsResponse();

  const auth = await requireAuthWithWorkspaceAccess(req);
  if (auth instanceof Response) return auth;

  const conversationId = context.params?.id;
  const action = context.params?.action;
  const url = new URL(req.url);

  if (req.method === "GET" && !conversationId) {
    const limit = Number(url.searchParams.get("limit") ?? "50");
    const cursor = url.searchParams.get("cursor");
    const status = url.searchParams.get("status");

    const cacheKey = workspaceCacheKey(
      auth.workspace.id,
      "conversations",
      `${limit}:${cursor ?? ""}:${status ?? ""}`,
    );
    const page = await getOrCompute(apiResponseCache, cacheKey, LIST_CACHE_TTL_MS, () =>
      listConversationsPage(auth.workspace.id, { limit, cursor, status }),
    );
    const typed = page as Awaited<ReturnType<typeof listConversationsPage>>;

    return cachedJsonResponse(req, {
      conversations: typed.items,
      nextCursor: typed.nextCursor,
      hasMore: typed.hasMore,
    });
  }

  if (req.method === "GET" && conversationId && action === "messages") {
    const limit = Number(url.searchParams.get("limit") ?? "100");
    const cursor = url.searchParams.get("cursor");
    const page = await db.getConversationMessagesPage(auth.workspace.id, conversationId, {
      limit,
      cursor,
    });
    return cachedJsonResponse(req, {
      messages: page.items,
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    });
  }

  if (req.method === "POST" && conversationId && action === "reply") {
    const denied = withRole(auth, ["owner", "admin"]);
    if (denied) return denied;

    const body = (await req.json().catch(() => ({}))) as { message?: string };
    const message = sanitizeText(typeof body.message === "string" ? body.message : "", 4000);
    if (!message) {
      return jsonResponse({ error: "Message is required." }, { status: 400 });
    }

    const existing = await db.getConversationById(auth.workspace.id, conversationId);
    if (!existing) {
      return jsonResponse({ error: "Conversation not found." }, { status: 404 });
    }
    const credentials = await getWhatsAppSendCredentials(auth.workspace.id);
    const plan = planStaffWhatsAppDelivery({
      channel: existing.channel,
      phone: existing.customer.phone,
      phoneNumberId: credentials?.phoneNumberId,
      accessToken: credentials?.accessToken,
    });
    let deliveryStatus: "sent" | "failed" | undefined;
    let deliveryError: string | undefined;
    if (plan.deliver) {
      try {
        await sendTextMessage(plan.to, message, plan.phoneNumberId, plan.accessToken, {
          workspaceId: auth.workspace.id,
          queueOnFailure: false,
        });
        deliveryStatus = "sent";
        await db.markEscalationHoldSent(auth.workspace.id, conversationId);
      } catch (error) {
        deliveryStatus = "failed";
        deliveryError = deliveryErrorText(error);
        console.error(`Staff WhatsApp reply failed conversation=${conversationId}: ${deliveryError}`);
      }
    } else if ("status" in plan) {
      deliveryStatus = plan.status;
      deliveryError = plan.error;
      console.error(`Staff WhatsApp reply not sent conversation=${conversationId}: ${plan.error}`);
    }

    const saved = await appendStaffReply({
      workspaceId: auth.workspace.id,
      conversationId,
      content: message,
      deliveryStatus,
      deliveryError,
    });
    if (!saved) {
      return jsonResponse({ error: "Conversation not found." }, { status: 404 });
    }
    return jsonResponse({ ok: true, message: saved, status: "escalated" });
  }

  if (req.method === "POST" && conversationId && action === "pause") {
    const denied = withRole(auth, ["owner", "admin"]);
    if (denied) return denied;

    const existing = await db.getConversationById(auth.workspace.id, conversationId);
    if (!existing) {
      return jsonResponse({ error: "Conversation not found." }, { status: 404 });
    }
    await db.setConversationStatus(auth.workspace.id, conversationId, "escalated");
    invalidateWorkspaceCaches(auth.workspace.id);
    return jsonResponse({ ok: true, conversationId, status: "escalated" });
  }

  if (req.method === "POST" && conversationId && action === "resume") {
    const denied = withRole(auth, ["owner", "admin"]);
    if (denied) return denied;

    const resumed = await resumeAssistant(auth.workspace.id, conversationId);
    if (!resumed) {
      return jsonResponse({ error: "Conversation not found." }, { status: 404 });
    }
    if (resumed.channel === "whatsapp") {
      const credentials = await getWhatsAppSendCredentials(auth.workspace.id);
      const plan = planStaffWhatsAppDelivery({
        channel: resumed.channel,
        phone: resumed.customer.phone,
        phoneNumberId: credentials?.phoneNumberId,
        accessToken: credentials?.accessToken,
      });
      let deliveryStatus: "sent" | "failed" | undefined;
      let deliveryError: string | undefined;
      if (plan.deliver) {
        try {
          await sendTextMessage(
            plan.to,
            ASSISTANT_RESUMED_REPLY,
            plan.phoneNumberId,
            plan.accessToken,
            { workspaceId: auth.workspace.id, queueOnFailure: false },
          );
          deliveryStatus = "sent";
        } catch (error) {
          deliveryStatus = "failed";
          deliveryError = deliveryErrorText(error);
          console.error(`Resume WhatsApp note failed conversation=${conversationId}: ${deliveryError}`);
        }
      } else if ("status" in plan) {
        deliveryStatus = plan.status;
        deliveryError = plan.error;
      }
      if (deliveryStatus) {
        await recordAssistantResume({
          workspaceId: auth.workspace.id,
          conversationId,
          deliveryStatus,
          deliveryError,
        });
      }
    }
    return jsonResponse({ ok: true, conversationId, status: "open" });
  }

  if (req.method === "POST" && conversationId && action === "resolve") {
    const denied = withRole(auth, ["owner", "admin"]);
    if (denied) return denied;

    const existing = await db.getConversationById(auth.workspace.id, conversationId);
    if (!existing) {
      return jsonResponse({ error: "Conversation not found." }, { status: 404 });
    }
    await db.setConversationStatus(auth.workspace.id, conversationId, "resolved");
    invalidateWorkspaceCaches(auth.workspace.id);
    return jsonResponse({ ok: true, conversationId, status: "resolved" });
  }

  return jsonResponse({ error: "Method not allowed" }, { status: 405 });
};

export const config: Config = {
  path: ["/api/conversations", "/api/conversations/:id/:action"],
};

export default withObservability(handler);
