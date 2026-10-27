import type { Config, Context } from "@netlify/functions";
import { publicErrorMessage } from "./_shared/db-errors.ts";
import { withObservability } from "./_shared/observability.ts";
import {
  jsonResponse,
  optionsResponse,
  requireAuthWithWorkspaceAccess,
  withRole,
} from "./_shared/auth-http.ts";
import { processDocumentUpload } from "./_shared/onboarding/ingestion/pipeline.ts";
import { extractDocumentProfile } from "./_shared/onboarding/document-profile-extract.ts";
import { unavailableDocumentPlan } from "./_shared/onboarding/document-profile.ts";
import {
  ProfileMigrationRequired,
  loadProfileSnapshot,
  saveProfileSnapshot,
} from "./_shared/onboarding/profile-store.ts";
import { createKnowledgeItem } from "./_shared/knowledge-items-store.ts";
import { sanitizeText } from "./_shared/sanitize.ts";
import {
  listDocuments,
  listFlaggedChunks,
  resolveChunkContradiction,
} from "./_shared/onboarding/ingestion/document-store.ts";

/**
 * Document upload + contradiction review. Owners can upload a business
 * document as their profile, without finishing every wizard section first.
 * Clean text is also saved as a knowledge item so the receptionist can use it.
 */
async function handler(req: Request, context: Context) {
  if (req.method === "OPTIONS") return optionsResponse();

  const auth = await requireAuthWithWorkspaceAccess(req);
  if (auth instanceof Response) return auth;
  const workspaceId = auth.workspace.id;
  const action = context.params?.action;

  try {
    // GET /api/knowledge-onboarding/documents
    if (req.method === "GET" && action === "documents") {
      const documents = await listDocuments(workspaceId);
      return jsonResponse({ documents });
    }

    // GET /api/knowledge-onboarding/contradictions
    if (req.method === "GET" && action === "contradictions") {
      const chunks = await listFlaggedChunks(workspaceId);
      return jsonResponse({ chunks });
    }

    // POST /api/knowledge-onboarding/upload
    if (req.method === "POST" && action === "upload") {
      const denied = withRole(auth, ["owner", "admin"]);
      if (denied) return denied;

      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) {
        return jsonResponse({ error: "file field is required (multipart)" }, { status: 400 });
      }
      if (file.size > 8 * 1024 * 1024) {
        return jsonResponse({ error: "File is too large. The limit is 8 MB." }, { status: 400 });
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      const result = await processDocumentUpload({
        workspaceId,
        filename: file.name,
        mimeType: file.type,
        buffer,
      });
      let knowledgeSaved = false;
      const extracted = sanitizeText(result.text, 20_000);
      if (extracted) {
        try {
          await createKnowledgeItem(workspaceId, {
            section: "documents",
            type: "document",
            tags: ["upload"],
            title: sanitizeText(file.name, 200) || "Business document",
            content: extracted,
            document: {
              filename: sanitizeText(file.name, 255),
              mimeType: file.type || "application/octet-stream",
              size: file.size,
            },
          });
          knowledgeSaved = true;
        } catch (error) {
          console.error("profile document knowledge item failed:", error);
        }
      }
      const { text: extractedText, ...publicResult } = result;
      let profilePlan = unavailableDocumentPlan();
      try {
        const existing = await loadProfileSnapshot(workspaceId);
        profilePlan = await extractDocumentProfile(extractedText, existing);
      } catch (error) {
        console.error("document profile read failed:", error);
      }
      let profileSaved = false;
      if (profilePlan.engine === "ready") {
        try {
          await saveProfileSnapshot(workspaceId, profilePlan.snapshot);
          profileSaved = true;
        } catch (error) {
          if (!(error instanceof ProfileMigrationRequired)) {
            console.error("document profile save failed:", error);
          }
        }
      }
      return jsonResponse({
        ok: true,
        result: publicResult,
        knowledgeSaved,
        profilePlan: {
          engine: profilePlan.engine,
          topics: profilePlan.topics,
          snapshot: profilePlan.snapshot,
          saved: profileSaved,
        },
      });
    }

    // POST /api/knowledge-onboarding/resolve  { chunkId, action, correctedText? }
    if (req.method === "POST" && action === "resolve") {
      const denied = withRole(auth, ["owner", "admin"]);
      if (denied) return denied;

      const body = (await req.json().catch(() => ({}))) as {
        chunkId?: string;
        action?: "confirm" | "discard" | "edit";
        correctedText?: string;
      };
      if (!body.chunkId || !body.action) {
        return jsonResponse({ error: "chunkId and action are required" }, { status: 400 });
      }
      await resolveChunkContradiction(
        workspaceId,
        body.chunkId,
        body.action,
        body.correctedText,
      );
      const remaining = await listFlaggedChunks(workspaceId);
      return jsonResponse({ ok: true, remaining });
    }

    return jsonResponse({ error: "Not found" }, { status: 404 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Request failed";
    if (message === "UNSUPPORTED_FILE_TYPE") {
      return jsonResponse(
        { error: "Unsupported file type. Upload PDF, DOCX, or TXT." },
        { status: 400 },
      );
    }
    console.error("knowledge-onboarding.ts request failed:", error);
    return jsonResponse({ error: publicErrorMessage(error, "Request failed") }, { status: 500 });
  }
}

export const config: Config = {
  path: [
    "/api/knowledge-onboarding",
    "/api/knowledge-onboarding/:action",
    "/api/knowledge/onboarding/:action",
  ],
};

export default withObservability(handler);
