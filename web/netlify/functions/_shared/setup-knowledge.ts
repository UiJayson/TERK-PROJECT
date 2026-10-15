/**
 * Five facts a new owner can give the assistant. They are ordinary knowledge
 * items: the test chat retrieves them with retrieveKnowledgeForQuery, and the
 * onboarding wizard is not involved.
 */

export interface SetupAnswers {
  businessName: string;
  description: string;
  hours: string;
  price: string;
  contact: string;
}

const DEFAULT_WORKSPACE_NAMES = new Set([
  "harbor workspace",
  "my workspace",
  "workspace",
  "new workspace",
  "untitled",
  "ai business os",
  "company",
  "my company",
]);

export function isDefaultWorkspaceName(name: string): boolean {
  const normalized = name.trim().toLowerCase();
  return normalized.length === 0 || DEFAULT_WORKSPACE_NAMES.has(normalized);
}

export function itemFingerprint(item: {
  section: string;
  title: string;
  content: string;
}): string {
  return `${item.section}\n${item.title.trim()}\n${item.content.trim()}`;
}

/** True when the workspace has no owner-written facts yet. */
export function workspaceNeedsSetup(
  items: Array<{ section: string; title: string; content: string }>,
  seedFingerprints: ReadonlySet<string>,
): boolean {
  if (items.length === 0) return true;
  return items.every((item) => seedFingerprints.has(itemFingerprint(item)));
}

function parsePrice(text: string): number | null {
  const match = text.replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);
  if (!match?.[1]) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

export function buildSetupItems(
  answers: SetupAnswers,
  now = new Date().toISOString(),
): Array<{
  section: "company" | "pricing";
  type: "service" | "faq" | "pricing";
  tags: string[];
  title: string;
  content: string;
  price: number | null;
  createdAt: string;
  updatedAt: string;
}> {
  const stamp = { createdAt: now, updatedAt: now, tags: ["setup"] };
  return [
    {
      ...stamp,
      section: "company",
      type: "service",
      title: "Business name",
      content: answers.businessName.trim(),
      price: null,
    },
    {
      ...stamp,
      section: "company",
      type: "service",
      title: "What the business does",
      content: answers.description.trim(),
      price: null,
    },
    {
      ...stamp,
      section: "company",
      type: "faq",
      title: "Opening hours",
      content: answers.hours.trim(),
      price: null,
    },
    {
      ...stamp,
      section: "pricing",
      type: "pricing",
      title: "Price",
      content: answers.price.trim(),
      price: parsePrice(answers.price),
    },
    {
      ...stamp,
      section: "company",
      type: "service",
      title: "Phone or WhatsApp",
      content: answers.contact.trim(),
      price: null,
    },
  ];
}
