/**
 * Track 1 — deterministic answers from the verified business profile.
 * Refunds, hours, prices, delivery, payments, location, and contacts never
 * go through the model. A missing fact returns no match so the caller can
 * escalate instead of guessing.
 */

import { answerTrack1 } from "../profile-store.ts";
import type { ProfileAnswer } from "../profile-interview.ts";

export interface Track1Answer {
  matched: true;
  answer: string;
  category: ProfileAnswer["category"];
  source: "structured_db";
}

export type Track1Result = Track1Answer | { matched: false };

export async function retrieveTrack1(
  workspaceId: string,
  query: string,
): Promise<Track1Result> {
  const answer = await answerTrack1(workspaceId, query);
  if (!answer) return { matched: false };
  return {
    matched: true,
    answer: answer.answer,
    category: answer.category,
    source: "structured_db",
  };
}
