/*
 * Static content for the Terk landing page.
 * All agent "conversations" here are scripted, illustrative copy. Nothing in this
 * file calls a backend or a real agent. The on-page previews that consume it are
 * simulated front-end demonstrations only.
 */
import type { IconName } from "./icons";

export type AgentId = "reception" | "sales" | "marketing";

export interface Agent {
  id: AgentId;
  name: string;
  role: string;
  summary: string;
  handles: string[];
  icon: IconName;
}

export const AGENTS: Agent[] = [
  {
    id: "reception",
    name: "TERK Receptionist",
    role: "Front desk",
    summary:
      "Greets every visitor, answers questions from your knowledge base, and books appointments against real availability.",
    handles: ["FAQs", "Bookings", "Hours", "Handoff"],
    icon: "messageCircle",
  },
  {
    id: "sales",
    name: "TERK Sales",
    role: "Pipeline",
    summary:
      "Quotes only from your approved catalog and captures budget, timeline, and intent on every inbound lead.",
    handles: ["Quotes", "Lead capture", "Follow-up"],
    icon: "zap",
  },
  {
    id: "marketing",
    name: "TERK Marketing",
    role: "Campaigns",
    summary:
      "Drafts campaigns and lead magnets in your brand voice. It never replies to live customer messages.",
    handles: ["Campaigns", "Brand voice", "Drafts"],
    icon: "sparkles",
  },
];

export interface Channel {
  label: string;
  icon: IconName;
}

export const CHANNELS: Channel[] = [
  { label: "WhatsApp", icon: "messageCircle" },
  { label: "Instagram", icon: "instagram" },
  { label: "Web chat", icon: "globe" },
  { label: "Email", icon: "mail" },
  { label: "SMS", icon: "send" },
];

export interface Feature {
  title: string;
  body: string;
  icon: IconName;
}

export const FEATURES: Feature[] = [
  {
    title: "One shared memory",
    body: "Customer profiles and history persist across WhatsApp, Instagram, web chat, and email. No one repeats themselves.",
    icon: "brain",
  },
  {
    title: "Routing that just works",
    body: "Every message reaches the right agent, with clean handoffs between them in the middle of a conversation.",
    icon: "route",
  },
  {
    title: "Approved knowledge only",
    body: "Agents answer from your documents, catalog, and policies. No invented prices and no guesses.",
    icon: "bookCheck",
  },
  {
    title: "Human escalation, early",
    body: "Frustration is caught early and handed to your team with the full conversation attached.",
    icon: "userCheck",
  },
];

export interface Step {
  title: string;
  body: string;
  icon: IconName;
}

export const STEPS: Step[] = [
  {
    title: "Upload your knowledge",
    body: "Drop in your documents, catalog, and policies once. That becomes the single source every agent reads from.",
    icon: "upload",
  },
  {
    title: "Connect your channels",
    body: "Link WhatsApp, Instagram, web chat, and email. Your existing numbers and handles stay exactly as they are.",
    icon: "plugZap",
  },
  {
    title: "Agents answer and route",
    body: "TERK Receptionist, TERK Sales, and TERK Marketing pick up messages, answer from approved knowledge, and hand off between each other.",
    icon: "route",
  },
  {
    title: "You approve and step in",
    body: "Anything sensitive waits for your yes. When a chat needs a human, it reaches your team with full context.",
    icon: "userCheck",
  },
];

export interface Faq {
  question: string;
  answer: string;
}

export const FAQS: Faq[] = [
  {
    question: "Will agents make up answers or prices?",
    answer:
      "No. Agents only answer from the documents, catalog, and policies you upload. When something is not in your knowledge base, they say so and offer to connect a person instead of guessing.",
  },
  {
    question: "What happens when a customer gets frustrated?",
    answer:
      "Terk watches for signs a conversation is going sideways and hands it to your team early, with the full transcript attached so the person has context from the first reply.",
  },
  {
    question: "Do I have to change my phone numbers or handles?",
    answer:
      "No. You connect the WhatsApp, Instagram, web chat, and email channels you already use. Customers keep reaching you the same way they always have.",
  },
  {
    question: "Can I control what goes out?",
    answer:
      "Yes. You decide which actions send automatically and which wait for your approval. Sensitive steps, like quotes outside a range, can always pause for a human yes.",
  },
];

/* ---- Scripted conversations (illustrative, not recorded, not live) ---- */

export type Speaker = "customer" | "agent" | "note";

export interface ScriptLine {
  speaker: Speaker;
  agent?: AgentId;
  text: string;
}

/** Hero preview: shows a routed conversation with a human-approval moment. */
export const HERO_SCRIPT: ScriptLine[] = [
  { speaker: "customer", text: "Hi, do you have the walnut dining table in stock, and can someone deliver this week?" },
  {
    speaker: "agent",
    agent: "reception",
    text: "Hi! Happy to help. I will pull up the walnut table and pass pricing to our Sales specialist.",
  },
  { speaker: "note", text: "Routed to Sales, with the full thread attached" },
  {
    speaker: "agent",
    agent: "sales",
    text: "The walnut table is in stock. It is 1,240 with free delivery Thursday or Friday. Want me to hold one?",
  },
  { speaker: "customer", text: "Yes please, Thursday works." },
  {
    speaker: "agent",
    agent: "sales",
    text: "Holding it for Thursday. I will send a confirmation once your slot is booked.",
  },
];

/** Per-agent scripts for the interactive showcase tabs. */
export const AGENT_SCRIPTS: Record<AgentId, ScriptLine[]> = {
  reception: [
    { speaker: "customer", text: "What time do you close on Saturdays?" },
    {
      speaker: "agent",
      agent: "reception",
      text: "We are open Saturdays from 9:00 to 5:00. Would you like me to book you a visit?",
    },
    { speaker: "customer", text: "Yes, around 2pm." },
    {
      speaker: "agent",
      agent: "reception",
      text: "Booked for Saturday at 2:00. You will get a reminder the morning of.",
    },
  ],
  sales: [
    { speaker: "customer", text: "Can you quote 20 oak chairs for an office?" },
    {
      speaker: "agent",
      agent: "sales",
      text: "The oak chair is 180 each. For 20 that is 3,600 before any volume discount.",
    },
    { speaker: "note", text: "Volume pricing needs a human yes" },
    {
      speaker: "agent",
      agent: "sales",
      text: "I have flagged this for our team to confirm a bulk rate. Expect a reply within the hour.",
    },
  ],
  marketing: [
    { speaker: "note", text: "Marketing drafts internally. It never replies to live customers." },
    {
      speaker: "agent",
      agent: "marketing",
      text: "Drafted a spring launch email in your brand voice: subject, body, and a lead magnet.",
    },
    {
      speaker: "agent",
      agent: "marketing",
      text: "Held for your review. Nothing sends until you approve it.",
    },
  ],
};
