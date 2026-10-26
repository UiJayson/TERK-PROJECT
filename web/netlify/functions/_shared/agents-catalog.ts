export type AgentId = "reception" | "sales" | "marketing";

export interface AgentDefinition {
  id: AgentId;
  name: string;
  role: string;
  description: string;
  model: string;
  knowledgeSources: string[];
  channels: string[];
  promptPath: string;
}

/** Static catalog — mirrors existing agent architecture. Not per-tenant. */
export const AGENT_CATALOG: Record<AgentId, AgentDefinition> = {
  reception: {
    id: "reception",
    name: "TERK Receptionist",
    role: "Receptionist",
    description: "Welcome visitors, answer FAQs, collect intake, and route conversations.",
    model: "TERK",
    knowledgeSources: [
      "shared/company.md",
      "shared/faq.md",
      "shared/products.md",
      "shared/policies.md",
      "shared/brand_voice.md",
      "shared/sops.md",
      "shared/documents.md",
    ],
    channels: ["website_chat"],
    promptPath: "agents/receptionist/agent.md",
  },
  sales: {
    id: "sales",
    name: "TERK Sales",
    role: "Sales",
    description: "Recommend products, handle objections, explain benefits, and encourage checkout.",
    model: "TERK",
    knowledgeSources: [
      "shared/company.md",
      "shared/products.md",
      "shared/pricing.md",
      "shared/faq.md",
      "shared/policies.md",
      "shared/brand_voice.md",
      "shared/sops.md",
      "shared/documents.md",
    ],
    channels: ["website_chat"],
    promptPath: "agents/sales/agent.md",
  },
  marketing: {
    id: "marketing",
    name: "TERK Marketing",
    role: "Marketing",
    description: "Create captions, campaign ideas, and brand-aligned content drafts.",
    model: "TERK",
    knowledgeSources: [
      "shared/brand_voice.md",
      "shared/products.md",
      "shared/pricing.md",
      "shared/policies.md",
      "shared/sops.md",
      "shared/documents.md",
    ],
    channels: ["website_chat"],
    promptPath: "agents/marketing/agent.md",
  },
};

export const AGENT_IDS: AgentId[] = ["reception", "sales", "marketing"];

export function isAgentId(value: string): value is AgentId {
  return AGENT_IDS.includes(value as AgentId);
}
