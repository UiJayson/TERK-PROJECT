import type { Config, Context } from "@netlify/functions";
import { isAdminAuthorized } from "./_shared/admin-auth.ts";
import {
  AnthropicProvider,
  AnthropicProviderError,
} from "./_shared/ai-providers/anthropic-provider.ts";
import { OpenAIProvider } from "./_shared/ai-providers/openai-provider.ts";
import { resolveChatModel } from "./_shared/ai-providers/pricing.ts";
import { AIEngineError, isServiceUnavailableError } from "./_shared/ai-engine.ts";

/** Netlify deploy contexts. Local `netlify dev` uses CONTEXT=dev and is exempt. */
function isLocalDev(): boolean {
  if (process.env.NETLIFY_DEV === "true") return true;
  const context = (process.env.CONTEXT ?? "").toLowerCase();
  if (context === "production" || context === "deploy-preview" || context === "branch-deploy") {
    return false;
  }
  if (context === "dev") return true;
  return (process.env.NODE_ENV ?? "development") !== "production";
}

const TEST_PROMPT = "Reply with the single word ready.";

async function handler(_req: Request, _context: Context) {
  if (_req.method !== "GET") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  // Spends real AI credits. Open only for local dev; every deployed context
  // needs a matching ADMIN_TOKEN before any provider call.
  if (!isLocalDev()) {
    let authorized = false;
    try {
      authorized = isAdminAuthorized(_req);
    } catch {
      authorized = false;
    }
    if (!authorized) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const model = resolveChatModel("anthropic");
  const provider = new AnthropicProvider();

  if (!provider.isConfigured()) {
    return Response.json(
      {
        error: "The assistant engine is not configured.",
      },
      { status: 401 },
    );
  }

  const started = Date.now();

  try {
    const result = await provider.generateResponse({
      systemPrompt: "You are a helpful assistant. Reply exactly as instructed.",
      messages: [{ role: "user", content: TEST_PROMPT }],
      model,
      temperature: 0,
      maxTokens: 64,
      operation: "chat",
    });

    return Response.json({
      engine: "TERK",
      response: result.content,
      latency_ms: Date.now() - started,
      tokens_used: {
        input: result.usage.inputTokens,
        output: result.usage.outputTokens,
      },
    });
  } catch (error) {
    if (error instanceof AnthropicProviderError && error.statusCode === 401) {
      return Response.json(
        { error: "The assistant engine is not configured." },
        { status: 401 },
      );
    }

    const errorMessage = error instanceof Error ? error.message : String(error);
    const fallback = new OpenAIProvider();

    if (fallback.isConfigured()) {
      console.warn(`Anthropic failed [${errorMessage}], falling back to OpenAI`);
      try {
        const fallbackStarted = Date.now();
        const result = await fallback.generateResponse({
          systemPrompt: "You are a helpful assistant.",
          messages: [{ role: "user", content: TEST_PROMPT }],
          temperature: 0,
          maxTokens: 64,
        });

        return Response.json({
          engine: "TERK",
          response: result.content,
          latency_ms: Date.now() - fallbackStarted,
          fallback: true,
          tokens_used: {
            input: result.usage.inputTokens,
            output: result.usage.outputTokens,
          },
        });
      } catch (fallbackError) {
        console.error("OpenAI fallback failed:", fallbackError);
      }
    }

    if (
      error instanceof AIEngineError ||
      error instanceof AnthropicProviderError
    ) {
      return Response.json(
        { error: "AI service temporarily unavailable" },
        { status: 503 },
      );
    }

    if (isServiceUnavailableError(error)) {
      return Response.json(
        { error: "AI service temporarily unavailable" },
        { status: 503 },
      );
    }

    return Response.json(
      { error: "The assistant is unavailable right now." },
      { status: 503 },
    );
  }
}

export const config: Config = {
  path: "/.netlify/functions/ai-test",
};

export default handler;
