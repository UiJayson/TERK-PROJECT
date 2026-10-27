import type { Config, Context } from "@netlify/functions";
import {
  jsonResponse,
  optionsResponse,
  requireAuthWithWorkspaceAccess,
} from "./_shared/auth-http.ts";
import { withObservability } from "./_shared/observability.ts";
import { parsePushEndpoint, parsePushSubscriptionBody } from "./_shared/push-request.ts";
import { pushConfigured, pushPublicKey } from "./_shared/push-send.ts";
import { deletePushSubscription, PushMigrationRequired, savePushSubscription } from "./_shared/push-store.ts";

const MIGRATION_MESSAGE = "Apply migration 025_push_subscriptions.sql in Supabase, then try again.";

async function handler(req: Request, _context: Context) {
  if (req.method === "OPTIONS") return optionsResponse();

  const auth = await requireAuthWithWorkspaceAccess(req);
  if (auth instanceof Response) return auth;

  if (req.method === "GET") {
    const configured = pushConfigured();
    return jsonResponse({
      configured,
      publicKey: configured ? pushPublicKey() : null,
    });
  }

  let body: unknown = {};
  if (req.method === "POST" || req.method === "DELETE") {
    body = await req.json().catch(() => null);
  }

  try {
    if (req.method === "POST") {
      const parsed = parsePushSubscriptionBody(body);
      if (!parsed) {
        return jsonResponse({ error: "Send an https endpoint and both push keys." }, { status: 400 });
      }
      const userAgent = req.headers.get("user-agent")?.slice(0, 200) ?? null;
      await savePushSubscription({
        workspaceId: auth.workspace.id,
        userId: auth.user.id,
        endpoint: parsed.endpoint,
        p256dh: parsed.p256dh,
        auth: parsed.auth,
        userAgent,
      });
      return jsonResponse({ ok: true });
    }

    if (req.method === "DELETE") {
      const endpoint = parsePushEndpoint(body);
      if (!endpoint) {
        return jsonResponse({ error: "Send the https endpoint to turn off." }, { status: 400 });
      }
      await deletePushSubscription(auth.workspace.id, endpoint);
      return jsonResponse({ ok: true });
    }
  } catch (error) {
    if (error instanceof PushMigrationRequired) {
      return jsonResponse({ error: MIGRATION_MESSAGE }, { status: 503 });
    }
    console.error("push.ts request failed");
    return jsonResponse({ error: "Phone alerts could not be saved." }, { status: 500 });
  }

  return jsonResponse({ error: "Method not allowed" }, { status: 405 });
}

export const config: Config = {
  path: "/api/push",
};

export default withObservability(handler);
