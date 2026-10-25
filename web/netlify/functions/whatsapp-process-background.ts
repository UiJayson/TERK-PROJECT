/**
 * Background function that owns the heavy per-message WhatsApp pipeline.
 *
 * The sync front-door (`whatsapp-webhook.ts`) verifies Meta's signature and
 * fans the parsed messages here so it can return `200 OK` to Meta well under
 * Netlify's synchronous-function timeout. This function gets up to 15 minutes
 * (Netlify's Background Function ceiling) to run the AI pipeline, DB writes,
 * and outbound WhatsApp Send API call.
 *
 * See plans/eager-sparking-kahan.md.
 */
import type { Config, Context } from "@netlify/functions";
import { withObservability } from "./_shared/observability.ts";
import { getConfig, isProduction } from "./_shared/config.ts";
import {
  handleIncomingMessage,
  type WhatsAppIncomingMessage,
} from "./_shared/whatsapp-processor.ts";
import { WhatsAppSenderError } from "./_shared/whatsapp-sender.ts";

function timingSafeEqualStrings(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function handler(req: Request, _context: Context) {
  if (req.method !== "POST") {
    console.warn(`whatsapp-process-background: rejected method ${req.method}`);
    return new Response("Method not allowed", { status: 405 });
  }

  console.info("whatsapp-process-background: invoked");

  const expectedSecret = getConfig().app.internalWebhookSecret;
  const providedSecret = req.headers.get("x-internal-secret");

  if (expectedSecret) {
    if (!providedSecret || !timingSafeEqualStrings(providedSecret, expectedSecret)) {
      console.error(
        `whatsapp-process-background: x-internal-secret ${providedSecret ? "mismatch" : "missing"}; refusing request`,
      );
      return new Response("Forbidden", { status: 403 });
    }
  } else if (isProduction()) {
    // Fail closed in production so nobody can reach this endpoint and drive
    // AI spend + outbound WhatsApp sends without the shared secret.
    // INTERNAL_WEBHOOK_SECRET is scoped to the Production context.
    console.error(
      "whatsapp-process-background: INTERNAL_WEBHOOK_SECRET not set in this context — refusing request",
    );
    return new Response("Forbidden", { status: 403 });
  }

  let messages: WhatsAppIncomingMessage[];
  try {
    const body = (await req.json()) as { messages?: WhatsAppIncomingMessage[] };
    messages = Array.isArray(body?.messages) ? body.messages : [];
  } catch (error) {
    console.error("whatsapp-process-background: invalid body", error);
    return new Response("Bad Request", { status: 400 });
  }

  const phoneNumberIds = [...new Set(messages.map((message) => message.phoneNumberId))].join(",");
  console.info(
    `whatsapp-process-background: handling ${messages.length} message(s) phone_number_id=${phoneNumberIds || "(none)"}`,
  );

  for (const message of messages) {
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await handleIncomingMessage(message);
        break;
      } catch (error) {
        const retryable = !(error instanceof WhatsAppSenderError) || error.isRetryable;
        const detail =
          error instanceof WhatsAppSenderError
            ? `status=${error.status} code=${error.code ?? "none"}`
            : error instanceof Error
              ? error.message
              : "unknown error";
        console.error(
          `WhatsApp message handling failed phone_number_id=${message.phoneNumberId} message_id=${message.messageId} attempt=${attempt} retryable=${retryable}: ${detail}`,
        );
        if (!retryable || attempt === maxAttempts) break;
        await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
      }
    }
  }

  return new Response("OK", { status: 200 });
}

// `background: true` isn't in @netlify/functions@3.1.10 types yet, but the
// runtime honors it. Cast keeps the rest of the object type-checked.
// Invoke at /.netlify/functions/whatsapp-process-background. A custom `path`
// does not run this background function; Netlify answers that URL with a 404.
export const config = {
  method: "POST",
  background: true,
} as Config & { background: true };

export default withObservability(handler);
