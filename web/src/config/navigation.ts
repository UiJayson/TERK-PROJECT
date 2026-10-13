export interface NavItem {
  label: string;
  path: string;
  icon: string;
  /** restrict visibility to these roles (default: everyone) */
  roles?: readonly string[];
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

/**
 * Hidden from the sidebar and mobile nav while the core loop is the product.
 * Routes stay registered, so these URLs still render if opened directly.
 * Remove a path from this list to show it again.
 */
export const hiddenNavPaths = new Set<string>([
  "/app/analytics",
  "/app/channels",
  "/app/onboarding",
  "/app/validation",
  "/app/deployment",
  "/app/modules",
  "/app/integrations",
  "/app/billing",
  "/app/system-health",
  "/app/admin/health",
]);

/** Product Catalog, Marketing, BI, and Workflows on My Agents. */
export const showExtraAgentTabs = false;

/** Sectioned sidebar navigation. Every path maps to a real registered route. */
const allNavSections: NavSection[] = [
  {
    label: "Home",
    items: [
      { label: "Overview", path: "/app", icon: "home" },
      { label: "Analytics", path: "/app/analytics", icon: "chart" },
    ],
  },
  {
    label: "Agents",
    items: [{ label: "My Agents", path: "/app/agents", icon: "agents" }],
  },
  {
    label: "Operations",
    items: [
      { label: "Conversations", path: "/app/conversations", icon: "chat" },
      { label: "Leads", path: "/app/leads", icon: "users" },
      { label: "Knowledge Base", path: "/app/knowledge", icon: "book" },
      { label: "Channels", path: "/app/channels", icon: "channels" },
    ],
  },
  {
    label: "Setup",
    items: [
      { label: "Onboarding", path: "/app/onboarding", icon: "book" },
      { label: "Validation", path: "/app/validation", icon: "chat" },
      { label: "Deployment gate", path: "/app/deployment", icon: "spark" },
      { label: "Modules", path: "/app/modules", icon: "plug" },
    ],
  },
  {
    label: "Workspace",
    items: [
      { label: "Integrations", path: "/app/integrations", icon: "plug" },
      { label: "Billing", path: "/app/billing", icon: "card" },
      { label: "System Health", path: "/app/system-health", icon: "spark", roles: ["owner"] },
      { label: "Admin Health", path: "/app/admin/health", icon: "spark", roles: ["owner"] },
      { label: "Settings", path: "/app/settings", icon: "gear" },
    ],
  },
];

function visibleNavItems(items: NavItem[]): NavItem[] {
  return items.filter((item) => !hiddenNavPaths.has(item.path));
}

export const navSections: NavSection[] = allNavSections
  .map((section) => ({ ...section, items: visibleNavItems(section.items) }))
  .filter((section) => section.items.length > 0);

/** Flat list (used for page titles and the mobile drawer). */
export const appNavItems: NavItem[] = navSections.flatMap((section) => section.items);

/** Mobile bottom navigation: the five highest-traffic destinations. */
export const bottomNavItems: NavItem[] = visibleNavItems([
  { label: "Home", path: "/app", icon: "home" },
  { label: "Chats", path: "/app/conversations", icon: "chat" },
  { label: "Agents", path: "/app/agents", icon: "agents" },
  { label: "Analytics", path: "/app/analytics", icon: "chart" },
  { label: "Settings", path: "/app/settings", icon: "gear" },
]);
