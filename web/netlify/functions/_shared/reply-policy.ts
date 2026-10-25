import { bundledContent } from "./content-bundle.ts";
import type { AgentResponse } from "./types.ts";

/** Customer-facing sentence when this workspace has no verified fact. */
export const SAFE_UNKNOWN_REPLY =
  "I don't have that information right now. Let me connect you with the team.";

/**
 * Appended to every production system prompt. Demo business facts are not
 * examples the model may copy.
 */
export const GROUNDING_RULES = [
  "Grounding rules (hard):",
  "- Never invent prices, services, policies, or hours.",
  "- Use only facts in the verified tenant knowledge included in this turn.",
  "- Do not use example businesses, sample prices, or hours from training data.",
  `- If the customer asked for a fact that is not in that knowledge, set response to exactly: "${SAFE_UNKNOWN_REPLY}"`,
  "- In that case set handoff_request.target_agent to human_review and do not guess.",
].join("\n");

const GREETING_ONLY =
  /^(?:hi|hello|hey|hiya|good\s+(?:morning|afternoon|evening)|thanks|thank you|ok|okay)[.!?\s]*$/i;

const FACT_REQUEST =
  /\?|\b(?:hours?|open|opening|close|closed|price|pricing|cost|how much|polic(?:y|ies)|refund|address|where|located|location|services?|do you|can you|what|when|which|available|availability)\b/i;

/** Greetings and contact details do not need a business fact. Questions do. */
export function messageNeedsVerifiedFacts(message: string): boolean {
  const text = message.trim();
  if (!text || GREETING_ONLY.test(text)) return false;
  return FACT_REQUEST.test(text);
}

function normalizeFacts(text: string): string {
  return text
    .toLowerCase()
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ");
}

/**
 * Fingerprints of the bundled Harbor Workspace sample. Matching text is not
 * tenant knowledge and must not be sent to a customer.
 */
const DEMO_FACT_MARKERS = [
  "harbor workspace",
  "riverside lane",
  "greater manchester",
  "manchester, m1 4ab",
  "£199/month",
  "199/month",
  "hot desk is £199",
  "8:00 am - 8:00 pm",
  "8 am-8 pm",
  "8 am - 8 pm",
  "monday-friday 8 am-8 pm",
  "hot desk / dedicated / private office",
];

const DEMO_BUNDLE_FILES = [
  "shared/company.md",
  "shared/products.md",
  "shared/pricing.md",
  "shared/faq.md",
  "shared/policies.md",
  "shared/brand_voice.md",
  "shared/documents.md",
];

export function containsHarborDemoFacts(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const normalized = normalizeFacts(trimmed);
  if (DEMO_FACT_MARKERS.some((marker) => normalized.includes(normalizeFacts(marker)))) {
    return true;
  }
  for (const file of DEMO_BUNDLE_FILES) {
    const sample = bundledContent[file]?.trim();
    if (!sample) continue;
    if (trimmed === sample) return true;
    if (trimmed.length >= 80 && normalizeFacts(sample).includes(normalized)) return true;
  }
  return false;
}

export function filterVerifiedKnowledge<T extends { title?: string; content: string }>(
  items: readonly T[],
): T[] {
  return items.filter((item) => {
    const text = `${item.title ?? ""}\n${item.content}`.trim();
    return text.length > 0 && !containsHarborDemoFacts(text);
  });
}

/** Procedure only. Business facts stay in the tenant's own knowledge items. */
export function genericSopMarkdown(): string {
  return [
    "# Standard Operating Procedures",
    "",
    "Use only facts saved for this business. Never invent prices, services, policies, or hours.",
    "",
    "## Unknown answers",
    "",
    `If the customer's question is not answered by those facts, reply exactly: "${SAFE_UNKNOWN_REPLY}"`,
    "Then hand off to a person.",
    "",
    "## Handoff",
    "",
    "Hand off to a person when the customer asks for one, is upset, or the answer is not in the saved facts.",
    "Do not quote sample businesses, sample prices, or sample opening hours.",
  ].join("\n");
}

export function describeAIConfigError(input: {
  provider: string;
  anthropicConfigured: boolean;
  openaiConfigured: boolean;
  openaiBaseUrlConfigured: boolean;
}): string {
  const provider = input.provider || "anthropic";
  if (provider === "openai" && !input.openaiConfigured) {
    return "AI engine is not configured. AI_PROVIDER=openai requires OPENAI_API_KEY.";
  }
  if (provider === "netlify" && (!input.openaiConfigured || !input.openaiBaseUrlConfigured)) {
    return "AI engine is not configured. AI_PROVIDER=netlify requires OPENAI_API_KEY and OPENAI_BASE_URL.";
  }
  if (provider === "anthropic" && !input.anthropicConfigured && !input.openaiConfigured) {
    return "AI engine is not configured. AI_PROVIDER=anthropic requires ANTHROPIC_API_KEY, or OPENAI_API_KEY as fallback.";
  }
  if (!input.anthropicConfigured && !input.openaiConfigured) {
    return "AI engine is not configured. Set ANTHROPIC_API_KEY or OPENAI_API_KEY.";
  }
  return "AI engine configuration is invalid. Check AI_PROVIDER, ANTHROPIC_API_KEY, OPENAI_API_KEY, and OPENAI_BASE_URL. Secret values are not logged.";
}

export function safeUnknownAgentResponse(userMessage: string, reason: string): AgentResponse {
  return {
    response: SAFE_UNKNOWN_REPLY,
    handoff_request: {
      handoff_requested: true,
      target_agent: "human_review",
      reason,
      conversation_summary: userMessage.slice(0, 500),
    },
    action_log: [reason],
    citations: [],
  };
}
