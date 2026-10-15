import type { Config, Context } from "@netlify/functions";
import { isAdminAuthorized } from "./_shared/admin-auth.ts";
import { getServiceHealth } from "./_shared/config.ts";

async function handler(req: Request, _context: Context) {
  const checkedAt = new Date().toISOString();

  try {
    const payload: {
      status: "ok";
      checkedAt: string;
      services?: ReturnType<typeof getServiceHealth>;
    } = { status: "ok", checkedAt };

    // Key presence is operator-only. Anonymous callers get liveness, not a map
    // of which secrets are configured.
    if (req.headers.get("authorization")?.startsWith("Bearer ")) {
      try {
        if (isAdminAuthorized(req)) {
          payload.services = getServiceHealth();
        }
      } catch {
        // Config failed to load; still answer the public check.
      }
    }

    return Response.json(payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Health check failed";
    return Response.json({ status: "error", error: message }, { status: 500 });
  }
}

export const config: Config = {
  path: "/.netlify/functions/health",
};

export default handler;
