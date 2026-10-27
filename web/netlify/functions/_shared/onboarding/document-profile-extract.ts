/**
 * Ask the configured assistant to copy profile facts out of a document.
 * If that call cannot run, the owner is asked every question and nothing is filled in.
 */

import { generateResponse, isAIEngineConfigured } from "../ai-engine.ts";
import {
  parseDocumentModelJson,
  planFromExtraction,
  unavailableDocumentPlan,
  type DocumentProfilePlan,
} from "./document-profile.ts";
import { emptySnapshot, type ProfileSnapshot } from "./profile-interview.ts";

const SYSTEM_PROMPT = [
  "You copy facts out of one business document for TERK.",
  "Return a JSON object and nothing else.",
  "Copy phrases exactly as written. Do not rephrase, summarise, translate, or fill gaps.",
  "If the document does not state a fact, use an empty string or an empty array.",
  "Never use an example, a guess, or knowledge from outside the document.",
  "Keys: businessName, description, prices (array of {name, price}), location, areasServed, deliveryAreas, refundPolicy, handoverWhen, handoverName, handoverPhone.",
  "description is the sentence that says what the business sells or does.",
  "price is the number written next to that item, digits only.",
  "handoverPhone is the phone number written for the owner, copied as written.",
].join(" ");

export async function extractDocumentProfile(
  text: string,
  existing: ProfileSnapshot = emptySnapshot(),
): Promise<DocumentProfilePlan> {
  const source = text.replace(/\u0000/g, "").trim();
  if (!source) return unavailableDocumentPlan(existing);
  if (!isAIEngineConfigured()) return unavailableDocumentPlan(existing);

  try {
    const result = await generateResponse({
      systemPrompt: SYSTEM_PROMPT,
      messages: [{ role: "user", content: source.slice(0, 12_000) }],
      temperature: 0,
      maxTokens: 1200,
      jsonMode: true,
      operation: "chat",
    });
    const raw = parseDocumentModelJson(result.content);
    if (!raw) return unavailableDocumentPlan(existing);
    return planFromExtraction({ text: source, raw, existing });
  } catch (error) {
    console.error("document profile extraction failed:", error);
    return unavailableDocumentPlan(existing);
  }
}
