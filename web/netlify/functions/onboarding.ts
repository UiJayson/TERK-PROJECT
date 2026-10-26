import type { Config, Context } from "@netlify/functions";
import { publicErrorMessage } from "./_shared/db-errors.ts";
import { withObservability } from "./_shared/observability.ts";
import {
  jsonResponse,
  optionsResponse,
  requireAuthWithWorkspaceAccess,
  withRole,
} from "./_shared/auth-http.ts";
import {
  applyAnswer,
  isProfileTopic,
  replaceSnapshot,
  type ProfileStepValue,
} from "./_shared/onboarding/profile-interview.ts";
import {
  approveBusinessProfile,
  dismissProfileReminder,
  loadProfileSnapshot,
  loadProfileView,
  ProfileMigrationRequired,
  saveProfileSnapshot,
} from "./_shared/onboarding/profile-store.ts";
import {
  getWizardStatus,
  submitSection,
  type WizardSectionPayload,
} from "./_shared/onboarding/wizard/wizard-controller.ts";
import {
  getBusinessProfile,
  getOperatingHours,
  listEscalationContacts,
  listPolicyRecords,
  listPricingItems,
} from "./_shared/onboarding/business-store.ts";

/**
 * Onboarding wizard API (Problem 3 §Step 1). All routes are workspace-scoped
 * to the caller's session; a body `tenantId` mismatch is rejected. Writes
 * require owner/admin.
 */
async function handler(req: Request, context: Context) {
  if (req.method === "OPTIONS") return optionsResponse();

  const auth = await requireAuthWithWorkspaceAccess(req);
  if (auth instanceof Response) return auth;
  const workspaceId = auth.workspace.id;
  const action = context.params?.action;

  try {
    // GET /api/onboarding/status
    if (req.method === "GET" && (!action || action === "status")) {
      const [status, profile, hours, prices, policies, escalations] = await Promise.all([
        getWizardStatus(workspaceId),
        getBusinessProfile(workspaceId),
        getOperatingHours(workspaceId),
        listPricingItems(workspaceId),
        listPolicyRecords(workspaceId),
        listEscalationContacts(workspaceId),
      ]);
      return jsonResponse({
        status,
        data: { profile, hours, prices, policies, escalations },
      });
    }

    // GET /api/onboarding/profile
    if (req.method === "GET" && action === "profile") {
      const view = await loadProfileView(workspaceId);
      return jsonResponse(view);
    }

    // POST /api/onboarding/profile
    if (req.method === "POST" && action === "profile") {
      const denied = withRole(auth, ["owner", "admin"]);
      if (denied) return denied;
      const body = (await req.json().catch(() => ({}))) as {
        action?: string;
        topic?: string;
        step?: ProfileStepValue;
        draft?: unknown;
      };

      if (body.action === "dismiss") {
        if (!body.topic || !isProfileTopic(body.topic)) {
          return jsonResponse({ error: "topic is required" }, { status: 400 });
        }
        const view = await dismissProfileReminder(workspaceId, body.topic);
        return jsonResponse(view);
      }

      const current = await loadProfileSnapshot(workspaceId);

      if (body.action === "approve" || body.action === "save") {
        const applied = body.draft ? replaceSnapshot(current, body.draft) : { ok: true as const, snapshot: current, skipped: false };
        if (!applied.ok) return jsonResponse({ error: applied.error }, { status: 400 });
        if (body.action === "approve") {
          const approved = await approveBusinessProfile(
            workspaceId,
            applied.snapshot,
            auth.workspace.name,
          );
          return jsonResponse({
            ...approved.view,
            workspaceName: approved.workspaceName,
            renamed: approved.renamed,
          });
        }
        await saveProfileSnapshot(workspaceId, applied.snapshot);
        return jsonResponse(await loadProfileView(workspaceId));
      }

      if (!body.step || !isProfileTopic(body.step.step)) {
        return jsonResponse({ error: "step is required" }, { status: 400 });
      }
      const applied = applyAnswer(current, body.step);
      if (!applied.ok) return jsonResponse({ error: applied.error }, { status: 400 });
      if (!applied.skipped) await saveProfileSnapshot(workspaceId, applied.snapshot);
      return jsonResponse(await loadProfileView(workspaceId));
    }

    // POST /api/onboarding/submit  { section, data }
    if (req.method === "POST" && action === "submit") {
      const denied = withRole(auth, ["owner", "admin"]);
      if (denied) return denied;

      const body = (await req.json().catch(() => ({}))) as {
        section?: string;
        data?: unknown;
      };
      if (!body.section) {
        return jsonResponse({ error: "section is required" }, { status: 400 });
      }
      const payload = { section: body.section, data: body.data } as WizardSectionPayload;
      const status = await submitSection(workspaceId, payload);
      return jsonResponse({ ok: true, status });
    }

    return jsonResponse({ error: "Not found" }, { status: 404 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Request failed";
    if (message.startsWith("WIZARD_INVALID:") || message.startsWith("PROFILE_INVALID:")) {
      return jsonResponse({ error: message.replace(/^PROFILE_INVALID:/, "") }, { status: 400 });
    }
    if (error instanceof ProfileMigrationRequired) {
      return jsonResponse(
        {
          error:
            "Apply migration 024_business_profile_interview.sql in Supabase, then try again.",
        },
        { status: 503 },
      );
    }
    console.error("onboarding.ts request failed:", error);
    return jsonResponse({ error: publicErrorMessage(error, "Request failed") }, { status: 500 });
  }
}

export const config: Config = {
  path: [
    "/api/onboarding",
    "/api/onboarding/:action",
    "/api/onboarding/wizard/:action",
  ],
};

export default withObservability(handler);
