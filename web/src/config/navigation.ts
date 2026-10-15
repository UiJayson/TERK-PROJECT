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

/**
 * Four places, plus My Agents while the test chat still lives on that page.
 * Home links to it with the words "Try the assistant".
 */
const primaryNav: NavItem[] = [
  { label: "Home", path: "/app", icon: "home" },
  { label: "Chats", path: "/app/conversations", icon: "chat" },
  { label: "Knowledge", path: "/app/knowledge", icon: "book" },
  { label: "Account", path: "/app/settings", icon: "gear" },
  { label: "My Agents", path: "/app/agents", icon: "agents" },
];

/** Titles for routes that stay reachable by URL but are not in the nav. */
const hiddenRouteTitles: NavItem[] = [
  { label: "Analytics", path: "/app/analytics", icon: "chart" },
  { label: "Leads", path: "/app/leads", icon: "users" },
  { label: "Channels", path: "/app/channels", icon: "channels" },
  { label: "Onboarding", path: "/app/onboarding", icon: "book" },
  { label: "Validation", path: "/app/validation", icon: "chat" },
  { label: "Deployment", path: "/app/deployment", icon: "spark" },
  { label: "Modules", path: "/app/modules", icon: "plug" },
  { label: "Integrations", path: "/app/integrations", icon: "plug" },
  { label: "Billing", path: "/app/billing", icon: "card" },
  { label: "System Health", path: "/app/system-health", icon: "spark" },
  { label: "Admin Health", path: "/app/admin/health", icon: "spark" },
  { label: "Setup", path: "/app/setup", icon: "book" },
];

/** Flat sidebar. An empty section label keeps the list from looking like an ops console. */
export const navSections: NavSection[] = [{ label: "", items: primaryNav }];

/** Flat list (used for page titles and the mobile drawer). */
export const appNavItems: NavItem[] = primaryNav;

/** Mobile bottom navigation matches the four primary places. My Agents stays in the drawer. */
export const bottomNavItems: NavItem[] = primaryNav.filter((item) => item.path !== "/app/agents");

export function pageTitleForPath(pathname: string): string {
  const routes = [...appNavItems, ...hiddenRouteTitles].sort(
    (a, b) => b.path.length - a.path.length,
  );
  const match = routes.find((item) =>
    item.path === "/app" ? pathname === "/app" : pathname === item.path || pathname.startsWith(`${item.path}/`),
  );
  return match?.label ?? "Harbor AI";
}
