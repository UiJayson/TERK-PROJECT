/**
 * Sync front-door for Meta's WhatsApp webhook.
 *
 * Meta's synchronous request lands here. We do only fast, security-critical
 * work — signature verification and payload parsing — then fan the parsed
 * messages to `whatsapp-process-background.ts` (a Netlify Background Function
 * that gets 15 minutes to run the AI pipeline). This keeps Meta's request
 * well under Netlify's synchronous-function timeout even when the AI is
 * slow. See plans/eager-sparking-kahan.md.
 */
import type { Config, Context } from "@netlify/functions";
import { withObservability } from "./_shared/observability.ts";
import { createId } from "./_shared/auth-crypto.ts";
import {
  netlifyBackgroundFunctionUrl,
  summarizeHttpErrorBody,
  webhookStatusForDispatch,
  WHATSAPP_BACKGROUND_FUNCTION,
} from "./_shared/background-dispatch.ts";
import { getConfig, getSiteUrl, isProduction } from "./_shared/config.ts";
import {
  logWhatsAppWebhookEvent,
  matchesAnyWhatsAppWebhookVerifyToken,
} from "./_shared/channels-store.ts";
import { verifyMetaWebhookSignature } from "./_shared/whatsapp.ts";
import {
  parseIncomingMessages,
  type WhatsAppIncomingMessage,
  type WhatsAppWebhookPayload,
} from "./_shared/whatsapp-processor.ts";

function getAppSecret(): string {
  return getConfig().whatsapp.appSecret ?? "";
}

async function forwardToBackground(messages: WhatsAppIncomingMessage[]): Promise<boolean> {
  if (messages.length === 0) {
    console.warn("whatsapp webhook: no messages to dispatch");
    return true;
  }

  // Custom paths on a background function are not the invoke URL. Netlify only
  // runs the function at /.netlify/functions/<file>-background and answers
  // other paths with its HTML 404, which never shows up as an invocation.
  const target = netlifyBackgroundFunctionUrl(getSiteUrl(), WHATSAPP_BACKGROUND_FUNCTION);
  const secret = getConfig().app.internalWebhookSecret;
  const phoneNumberIds = [...new Set(messages.map((message) => message.phoneNumberId))].join(",");

  if (!secret && isProduction()) {
    console.error(
      "whatsapp background dispatch: INTERNAL_WEBHOOK_SECRET is not set in this function context; the background function will refuse the call",
    );
  }

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (secret) headers["x-internal-secret"] = secret;

  console.info(
    `whatsapp background dispatch -> ${target} messages=${messages.length} phone_number_id=${phoneNumberIds} secret=${secret ? "present" : "missing"}`,
  );

  try {
    // Background functions return 202 immediately. Waiting here is only the
    // edge round trip, not the AI or Graph send.
    const response = await fetch(target, {
      method: "POST",
      headers,
      body: JSON.stringify({ messages }),
    });
    const body = await response.text().catch(() => "");
    const summary = summarizeHttpErrorBody(body);
    const accepted = response.status === 202 || (response.ok && !summary.startsWith("HTML"));
    if (!accepted) {
      const errorMessage =
        `background dispatch failed status=${response.status} url=${target} body=${summary || "(empty)"}`;
      console.error(`whatsapp ${errorMessage}`);
      await logWhatsAppWebhookEvent({
        id: createId("walog"),
        phoneNumberId: messages[0]?.phoneNumberId,
        status: "failed",
        eventType: "dispatch",
        errorMessage: errorMessage.slice(0, 500),
        payload: { messageCount: messages.length, phoneNumberIds },
      }).catch((logError) => {
        console.error("whatsapp background dispatch: failed to write webhook log", logError);
      });
      return false;
    }
    console.info(`whatsapp background dispatch accepted status=${response.status} url=${target}`);
    return true;
  } catch (error) {
    console.error(`whatsapp background dispatch threw url=${target}:`, error);
    return false;
  }
}

async function handler(req: Request, _context: Context) {
  const url = new URL(req.url);

  if (req.method === "GET") {
    const mode = url.searchParams.get("hub.mode");
    const verifyToken = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge");

    if (
      mode === "subscribe" &&
      verifyToken &&
      challenge &&
      (await matchesAnyWhatsAppWebhookVerifyToken(verifyToken))
    ) {
      return new Response(challenge, {
        status: 200,
        headers: { "Content-Type": "text/plain" },
      });
    }

    return new Response("Forbidden", { status: 403 });
  }

  if (req.method === "POST") {
    const rawBody = await req.text();
    const appSecret = getAppSecret();

    if (appSecret) {
      const signature = req.headers.get("x-hub-signature-256");
      if (!verifyMetaWebhookSignature(rawBody, signature, appSecret)) {
        console.warn("WhatsApp webhook signature verification failed");
        return new Response("Forbidden", { status: 403 });
      }
    } else if (isProduction()) {
      // Fail closed: without the app secret we cannot verify the payload came
      // from Meta, and unsigned payloads can trigger AI spend + outbound sends.
      console.error("WHATSAPP_APP_SECRET not set — rejecting unverified webhook in production");
      return new Response("Forbidden", { status: 403 });
    }

    try {
      const payload = JSON.parse(rawBody) as WhatsAppWebhookPayload;
      const messages = parseIncomingMessages(payload);

      await logWhatsAppWebhookEvent({
        id: createId("walog"),
        status: "received",
        eventType: "webhook",
        payload: { messageCount: messages.length },
      });

      // Fan out to the background function. Handoff is fast (fetch to
      // Netlify's edge), so we can await it and still return 200 to Meta
      // well before the sync timeout.
      const accepted = await forwardToBackground(messages);
      const status = webhookStatusForDispatch(accepted, messages.length);
      return new Response(status === 200 ? "OK" : "Dispatch failed", { status });
    } catch (error) {
      console.error("WhatsApp webhook error:", error);
      await logWhatsAppWebhookEvent({
        id: createId("walog"),
        status: "failed",
        errorMessage: error instanceof Error ? error.message : "Webhook parse error",
        payload: {},
      }).catch(() => undefined);
      return new Response("OK", { status: 200 });
    }
  }

  return new Response("Method not allowed", { status: 405 });
}

export const config: Config = {
  path: "/api/whatsapp/webhook",
};

export default withObservability(handler);
