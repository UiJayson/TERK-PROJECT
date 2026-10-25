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
  "/app/leads",
  "/app/channels",
  "/app/validation",
  "/app/deployment",
  "/app/modules",
  "/app/billing",
  "/app/system-health",
  "/app/admin/health",
]);

/** Product Catalog, Marketing, BI, and Workflows on My Agents. */
export const showExtraAgentTabs = false;

/** Four places on the phone bar. Setup and WhatsApp stay in the sidebar for owner and admin. */
const primaryNav: NavItem[] = [
  { label: "Home", path: "/app", icon: "home" },
  { label: "Chats", path: "/app/conversations", icon: "chat" },
  { label: "Knowledge", path: "/app/knowledge", icon: "book" },
  { label: "Account", path: "/app/settings", icon: "gear" },
];

const ownerSetupNav: NavItem[] = [
  { label: "Setup", path: "/app/onboarding", icon: "book", roles: ["owner", "admin"] },
  { label: "WhatsApp", path: "/app/integrations", icon: "whatsapp", roles: ["owner", "admin"] },
];

/** Titles for routes that stay reachable by URL but are not in the nav. */
const hiddenRouteTitles: NavItem[] = [
  { label: "Analytics", path: "/app/analytics", icon: "chart" },
  { label: "Leads", path: "/app/leads", icon: "users" },
  { label: "Channels", path: "/app/channels", icon: "channels" },
  { label: "Validation", path: "/app/validation", icon: "chat" },
  { label: "Deployment", path: "/app/deployment", icon: "spark" },
  { label: "Modules", path: "/app/modules", icon: "plug" },
  { label: "Billing", path: "/app/billing", icon: "card" },
  { label: "System Health", path: "/app/system-health", icon: "spark" },
  { label: "Admin Health", path: "/app/admin/health", icon: "spark" },
  { label: "Setup", path: "/app/setup", icon: "book" },
  { label: "My Agents", path: "/app/agents", icon: "agents" },
];

/** Flat sidebar. An empty section label keeps the list from looking like an ops console. */
export const navSections: NavSection[] = [{ label: "", items: [...primaryNav, ...ownerSetupNav] }];

/** Flat list (used for page titles and the mobile drawer search). */
export const appNavItems: NavItem[] = [...primaryNav, ...ownerSetupNav];

/** Mobile bottom navigation matches the four primary places. */
export const bottomNavItems: NavItem[] = primaryNav;

export function pageTitleForPath(pathname: string): string {
  const routes = [...appNavItems, ...hiddenRouteTitles].sort(
    (a, b) => b.path.length - a.path.length,
  );
  const match = routes.find((item) =>
    item.path === "/app" ? pathname === "/app" : pathname === item.path || pathname.startsWith(`${item.path}/`),
  );
  return match?.label ?? "Harbor AI";
}
