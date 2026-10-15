/**
 * Setup facts are ordinary knowledge items. "what are your hours?" must rank
 * the owner's hours above the untouched Harbor Workspace FAQ, and a workspace
 * that already has its own facts is not treated as empty.
 */
import { extractKeywords, scoreItem } from "../netlify/functions/_shared/knowledge.ts";
import {
  currentWorkspaceNeedsSetup,
  untouchedBundleSeed,
} from "../netlify/functions/_shared/knowledge-items-store.ts";
import {
  buildSetupItems,
  isDefaultWorkspaceName,
  workspaceNeedsSetup,
} from "../netlify/functions/_shared/setup-knowledge.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function score(title: string, content: string, query: string): number {
  return scoreItem(
    { title, content, tags: [] },
    extractKeywords(query),
    query.trim().toLowerCase(),
  );
}

const answers = {
  businessName: "Bloom & Vine",
  description: "A flower studio on the island.",
  hours: "Tuesday to Saturday, 10:00 to 18:00",
  price: "A wrapped bouquet is 25",
  contact: "+234 800 000 0000",
};

const hoursItem = buildSetupItems(answers).find((item) => item.title === "Opening hours");
assert(Boolean(hoursItem), "setup writes an Opening hours fact");

const query = "what are your hours?";
const ownerScore = score(hoursItem!.title, hoursItem!.content, query);
const seedFaq = untouchedBundleSeed().find((item) => item.section === "faqs");
assert(Boolean(seedFaq), "bundle seed includes an FAQ");
const seedScore = score(seedFaq!.title, seedFaq!.content, query);
assert(ownerScore > seedScore, `owner hours outrank the seed FAQ (${ownerScore} vs ${seedScore})`);
assert(ownerScore > 0, "hours question matches the saved hours fact");

assert(currentWorkspaceNeedsSetup([]), "empty workspace needs setup");
assert(currentWorkspaceNeedsSetup(untouchedBundleSeed()), "untouched seed still needs setup");
assert(
  !currentWorkspaceNeedsSetup([
    ...untouchedBundleSeed(),
    { section: "company", title: "Our studio", content: "We arrange flowers." },
  ]),
  "owner-written facts hide setup",
);

const seeds = new Set(["company\nCompany Information\nplaceholder"]);
assert(workspaceNeedsSetup([], seeds), "no rows needs setup");
assert(
  !workspaceNeedsSetup(
    [{ section: "company", title: "Business name", content: "Bloom & Vine" }],
    seeds,
  ),
  "a saved business name is enough to leave setup",
);

assert(isDefaultWorkspaceName("Harbor Workspace"), "Harbor Workspace is a default name");
assert(isDefaultWorkspaceName("  "), "blank name is a default");
assert(!isDefaultWorkspaceName("Bloom & Vine"), "a real workspace name stays");

const price = buildSetupItems(answers).find((item) => item.title === "Price");
assert(price?.price === 25, "a numeric price is stored on the pricing item");
assert(
  buildSetupItems(answers).every((item) => item.tags.includes("setup")),
  "setup facts are tagged so a later save can replace them",
);

console.log("setup-knowledge.test.ts: ok");
