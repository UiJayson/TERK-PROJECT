import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { CorbelLookContext } from "./palette";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import {
  Bell,
  BookOpen,
  ChevronDown,
  Home,
  MessageSquare,
  Moon,
  MoreHorizontal,
  Settings,
  Sun,
  Megaphone,
  BadgeDollarSign,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { usePermissions } from "../auth/usePermissions";
import { pageTitleForPath } from "../config/navigation";
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type DashboardNotification,
} from "../api/notifications";
import { useWaitingChats } from "../components/layout/useWaitingChats";
import { InstallPrompt } from "../pwa/InstallPrompt";
import { UpdateToast } from "../pwa/UpdateToast";
import { PALETTE_KEY, readPalette, type CorbelPalette } from "./palette";
import { Avatar, PillTabs, RiseTitle, TerkMark, useMedia, type PillItem } from "./primitives";
import { hueOf, relativeFromIso } from "./derive";

const THEME_KEY = "harbor:theme";

function readTheme(): "light" | "dark" {
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === "light" || stored === "dark") return stored;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

interface NavTab {
  id: string;
  label: string;
  path?: string;
  soon?: boolean;
  roles?: readonly string[];
}

export function TerkCorbelShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, workspace, logout } = useAuth();
  const { role } = usePermissions();
  const waiting = useWaitingChats();
  const reduce = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const [theme, setTheme] = useState<"light" | "dark">(readTheme);
  const [palette, setPalette] = useState<CorbelPalette>(readPalette);
  const [bell, setBell] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [notes, setNotes] = useState<DashboardNotification[]>([]);
  const wideTabs = useMedia("(min-width: 1440px)");
  const phone = useMedia("(max-width: 1023.98px)");

  const tabs = useMemo<NavTab[]>(() => {
    const items: NavTab[] = [
      { id: "home", label: "Home", path: "/app" },
      { id: "chats", label: "Chats", path: "/app/conversations" },
      { id: "knowledge", label: "Knowledge", path: "/app/knowledge" },
      { id: "account", label: "Account", path: "/app/settings" },
    ];
    if (role === "owner" || role === "admin") {
      items.push({ id: "setup", label: "Setup", path: "/app/onboarding" });
      items.push({ id: "whatsapp", label: "WhatsApp", path: "/app/integrations" });
    }
    items.push({ id: "sales", label: "Sales", soon: true });
    items.push({ id: "marketing", label: "Marketing", soon: true });
    return items;
  }, [role]);

  const active = tabs.find((tab) => tab.path && (tab.path === "/app" ? location.pathname === "/app" : location.pathname === tab.path || location.pathname.startsWith(`${tab.path}/`)));
  const title = pageTitleForPath(location.pathname);
  const restyled = location.pathname === "/app" || location.pathname === "/app/conversations" || location.pathname === "/app/settings";
  const look = { theme, palette, setTheme: (next: "light" | "dark") => setThemeTo(next), setPalette: setPaletteTo };

  const loadNotes = useCallback(() => {
    void fetchNotifications()
      .then((data) => setNotes(data.notifications))
      .catch(() => setNotes([]));
  }, []);

  useEffect(() => {
    loadNotes();
  }, [loadNotes, location.pathname]);

  useEffect(() => {
    if (!bell) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setBell(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bell]);

  function go(path: string) {
    setBell(false);
    setMoreOpen(false);
    setMenuOpen(false);
    navigate(path);
  }

  function setThemeTo(next: "light" | "dark", btn?: HTMLElement | null) {
    if (next === theme) return;
    const flip = () => {
      localStorage.setItem(THEME_KEY, next);
      setTheme(next);
    };
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
    if (!doc.startViewTransition || reduce || !btn) {
      flip();
      return;
    }
    const rect = btn.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const end = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    doc.startViewTransition(flip).ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
        { duration: 620, easing: "cubic-bezier(.65,0,.35,1)", pseudoElement: "::view-transition-new(root)" },
      );
    }).catch(() => undefined);
  }

  function setPaletteTo(next: CorbelPalette) {
    localStorage.setItem(PALETTE_KEY, next);
    setPalette(next);
  }

  const shownTabs = wideTabs ? tabs : tabs.slice(0, 4);
  const overTabs = wideTabs ? [] : tabs.slice(4);
  const tabItems: PillItem<string>[] = [
    ...shownTabs.map((tab) => ({
      id: tab.id,
      label: tab.soon ? `${tab.label}` : tab.label,
      count: tab.id === "chats" && waiting > 0 ? waiting : undefined,
      disabled: tab.soon,
      locked: tab.soon,
      sr: tab.soon ? ", coming soon" : undefined,
    })),
    ...(overTabs.length
      ? [{
          id: "more",
          label: "More",
          current: false,
          trail: <ChevronDown size={14} strokeWidth={2.4} aria-hidden="true" className={`-ml-0.5 transition-transform ${menuOpen ? "rotate-180" : ""}`} />,
          attrs: { "aria-expanded": menuOpen },
        }]
      : []),
  ];

  const unread = notes.filter((note) => !note.isRead).length;
  const storeName = workspace?.name?.trim() || "TERK";
  const ownerName = user?.name?.trim() || "You";

  return (
    <CorbelLookContext.Provider value={look}>
    <MotionConfig reducedMotion="user">
      <div ref={rootRef} data-theme={theme} data-palette={palette} className="cb relative isolate w-full min-w-0 overflow-x-clip lg:h-[100dvh] lg:overflow-hidden">
        <a href="#main-content" className="skip-link">Skip to main content</a>
        <div className="cb-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden lg:absolute" aria-hidden="true"><i /><i /><i /></div>
        <div className="relative mx-auto flex w-full max-w-[100rem] flex-col lg:h-full">
          <div className="fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 flex justify-center lg:absolute lg:inset-x-auto lg:bottom-0 lg:left-5 lg:top-0 lg:items-center">
            <motion.nav
              aria-label="Workspace"
              className="relative flex gap-1 rounded-full bg-[var(--cb-dock)] p-1.5 text-[var(--cb-on-dock)] shadow-[0_20px_40px_-18px_rgba(10,20,30,.5)] lg:flex-col lg:p-2"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
            >
              <button type="button" onClick={() => go("/app")} aria-current={location.pathname === "/app" ? "page" : undefined} aria-label="Home" className="cb-dock-btn lg:hidden">
                <Home size={18} aria-hidden="true" />
              </button>
              <button type="button" onClick={() => go("/app/conversations")} aria-current={location.pathname.startsWith("/app/conversations") ? "page" : undefined} aria-label={waiting ? `Chats, ${waiting} waiting` : "Chats"} className="cb-dock-btn lg:hidden">
                <MessageSquare size={18} aria-hidden="true" />
                {waiting > 0 ? <span className="absolute right-px top-0.5 h-[18px] min-w-[18px] rounded-full bg-[var(--cb-coral)] px-[5px] text-center text-[11px] font-bold leading-[18px] text-[#14202a]">{waiting}</span> : null}
              </button>
              <button type="button" onClick={() => go("/app/knowledge")} aria-current={location.pathname.startsWith("/app/knowledge") ? "page" : undefined} aria-label="Knowledge" className="cb-dock-btn lg:hidden">
                <BookOpen size={18} aria-hidden="true" />
              </button>
              <button type="button" onClick={() => go("/app/settings")} aria-current={location.pathname.startsWith("/app/settings") ? "page" : undefined} aria-label="Account" className="cb-dock-btn lg:hidden">
                <Settings size={18} aria-hidden="true" />
              </button>
              <button type="button" onClick={() => setMoreOpen((open) => !open)} aria-expanded={moreOpen} aria-label="More pages" className="cb-dock-btn lg:hidden">
                <MoreHorizontal size={18} aria-hidden="true" />
              </button>
              <span className="mx-1 my-2.5 hidden w-px bg-white/15 lg:block lg:h-px lg:w-auto" aria-hidden="true" />
              {tabs.filter((tab) => tab.path).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => tab.path && go(tab.path)}
                  aria-label={tab.label}
                  aria-current={active?.id === tab.id ? "page" : undefined}
                  className="cb-dock-btn max-lg:hidden"
                >
                  {tab.id === "home" ? <Home size={18} /> : tab.id === "chats" ? <MessageSquare size={18} /> : tab.id === "knowledge" ? <BookOpen size={18} /> : tab.id === "whatsapp" ? <MessageSquare size={18} /> : <Settings size={18} />}
                  <span className="cb-tipr">{tab.label}</span>
                </button>
              ))}
              <button type="button" disabled className="cb-dock-btn cb-soon max-lg:hidden" aria-label="Sales, coming soon">
                <BadgeDollarSign size={18} aria-hidden="true" />
                <span className="cb-tipr">Sales · Coming soon</span>
              </button>
              <button type="button" disabled className="cb-dock-btn cb-soon max-lg:hidden" aria-label="Marketing, coming soon">
                <Megaphone size={18} aria-hidden="true" />
                <span className="cb-tipr">Marketing · Coming soon</span>
              </button>
              <span className="mx-1 my-2.5 w-px bg-white/15 lg:mx-2.5 lg:my-1 lg:h-px lg:w-auto" aria-hidden="true" />
              <button type="button" onClick={() => setBell((open) => !open)} aria-expanded={bell} aria-label="Notifications" className="cb-dock-btn">
                <Bell size={18} aria-hidden="true" />
                {unread > 0 ? <span className="absolute right-[11px] top-[10px] h-2 w-2 rounded-full bg-[var(--cb-down)]" aria-hidden="true" /> : null}
                <span className="cb-tipr">Notifications</span>
              </button>
              <button type="button" onClick={(event) => setThemeTo(theme === "dark" ? "light" : "dark", event.currentTarget)} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} className="cb-dock-btn">
                {theme === "dark" ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
                <span className="cb-tipr">Theme</span>
              </button>

              <AnimatePresence>
                {bell ? (
                  <div className="absolute bottom-[calc(100%+10px)] left-1/2 w-[min(360px,calc(100vw-24px))] -translate-x-1/2 lg:bottom-auto lg:left-[calc(100%+14px)] lg:top-1/2 lg:translate-x-0 lg:-translate-y-1/2">
                    <motion.div role="dialog" aria-label="Notifications" className="cb-float overflow-hidden rounded-[22px] text-[var(--cb-text)]" initial={{ opacity: 0, scale: 0.95, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97, y: 4 }}>
                      <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-4 py-3.5">
                        <b className="text-sm font-bold">Notifications</b>
                        <button type="button" className="text-[12.5px] font-semibold text-[var(--cb-primary-ink)]" onClick={() => void markAllNotificationsRead().then(loadNotes)}>Mark all read</button>
                      </div>
                      {notes.length === 0 ? <p className="cb-muted px-4 py-6 text-[13px]">No notifications yet.</p> : (
                        <ul className="m-0 max-h-80 list-none overflow-y-auto p-0">
                          {notes.slice(0, 8).map((note) => (
                            <li key={note.id}>
                              <button
                                type="button"
                                className={`flex w-full gap-[11px] border-b border-[var(--cb-line)] px-4 py-3 text-left ${note.isRead ? "" : "bg-[color-mix(in_srgb,var(--cb-primary-soft)_55%,transparent)]"}`}
                                onClick={() => {
                                  void markNotificationRead(note.id).then(loadNotes);
                                  if (note.link) go(note.link);
                                }}
                              >
                                <span className="min-w-0">
                                  <p className="text-[13.5px]">{note.title}</p>
                                  <small className="cb-faint text-xs">{relativeFromIso(note.createdAt)}{note.isRead ? "" : " · new"}</small>
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </motion.div>
                  </div>
                ) : null}
              </AnimatePresence>
            </motion.nav>
          </div>

          <motion.header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3.5 px-4 pb-3 pt-4 sm:px-6 lg:grid-cols-[auto_1fr_auto] lg:gap-5 lg:pb-5 lg:pl-[104px] lg:pr-7 lg:pt-[22px]" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}>
            <button type="button" onClick={() => go("/app")} className="inline-flex min-w-0 items-center gap-2.5 rounded-[14px] text-left" aria-label={`${storeName}: home`}>
              <span className="grid h-10 w-10 flex-none place-items-center rounded-[13px] bg-[var(--cb-pill)] text-[var(--cb-on-pill)]"><TerkMark className="h-5 w-5" /></span>
              <span className="grid min-w-0 leading-[1.2]">
                <b className="truncate text-[17px] font-bold tracking-[-0.02em] max-md:text-[15px]">{storeName}</b>
                <small className="cb-muted whitespace-nowrap text-xs max-xl:hidden">Your front desk</small>
              </span>
            </button>
            <div className="relative hidden min-w-0 justify-self-center lg:block">
              <PillTabs
                variant="ink"
                label="Primary"
                value={menuOpen ? "more" : active?.id ?? null}
                onSelect={(id) => {
                  if (id === "more") {
                    setMenuOpen((open) => !open);
                    return;
                  }
                  const tab = tabs.find((item) => item.id === id);
                  if (tab?.path) go(tab.path);
                }}
                items={tabItems}
              />
              {menuOpen && overTabs.length > 0 ? (
                <div className="cb-float absolute right-0 top-[calc(100%+8px)] z-20 grid min-w-44 gap-1 rounded-[16px] p-2">
                  {overTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      disabled={tab.soon}
                      className={`rounded-[10px] px-3 py-2 text-left text-[13px] font-semibold ${tab.soon ? "cb-soon" : "hover:bg-[var(--cb-well)]"}`}
                      onClick={() => tab.path && go(tab.path)}
                    >
                      {tab.label}{tab.soon ? " · Coming soon" : ""}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="relative flex items-center gap-2.5 justify-self-end">
              <button type="button" className="grid h-11 w-11 place-items-center rounded-full bg-[var(--cb-glass-2)] p-0.5 shadow-[inset_0_0_0_1px_var(--cb-rim)]" aria-label="Account menu" aria-expanded={menuOpen && phone} onClick={() => setMenuOpen((open) => !open)}>
                <Avatar name={ownerName} hue={hueOf(ownerName)} size={38} />
              </button>
              {menuOpen && phone ? (
                <div className="cb-float absolute right-0 top-[calc(100%+8px)] z-30 grid min-w-44 gap-1 rounded-[16px] p-2">
                  <button type="button" className="rounded-[10px] px-3 py-2 text-left text-[13px] font-semibold hover:bg-[var(--cb-well)]" onClick={() => go("/app/settings")}>Account</button>
                  <button type="button" className="rounded-[10px] px-3 py-2 text-left text-[13px] font-semibold hover:bg-[var(--cb-well)]" onClick={() => void logout()}>Log out</button>
                </div>
              ) : null}
              {!phone ? (
                <button type="button" className="cb-btn cb-btn-sm" onClick={() => void logout()}>Log out</button>
              ) : null}
            </div>
          </motion.header>

          <main id="main-content" className="cb-scroll min-w-0 flex-1 px-4 pb-[calc(132px+env(safe-area-inset-bottom))] sm:px-6 lg:overflow-y-auto lg:pb-10 lg:pl-[104px] lg:pr-7" tabIndex={-1}>
            <div className="mb-5 flex min-h-12 flex-wrap items-center gap-x-[clamp(20px,2.4vw,36px)] gap-y-3 max-md:mb-4">
              <RiseTitle key={title} text={title} />
              {waiting > 0 ? (
                <button type="button" onClick={() => go("/app/conversations")} className="ml-auto inline-flex h-[34px] items-center gap-[7px] rounded-full bg-[var(--cb-mint)] pl-3 pr-[13px] text-[13.5px] font-semibold text-[#14202a]">
                  <span className="cb-ping relative h-[7px] w-[7px] rounded-full bg-current" aria-hidden="true" />
                  {waiting} waiting on you
                </button>
              ) : null}
            </div>
            <div className="app-shell cb-pwa" data-theme={theme}>
              <UpdateToast />
            </div>
            {restyled ? <Outlet /> : (
              <div className="app-shell cb-legacy" data-theme={theme}>
                <Outlet />
              </div>
            )}
          </main>
        </div>

        {moreOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden">
            <button type="button" className="absolute inset-0 bg-black/40" aria-label="Close more pages" onClick={() => setMoreOpen(false)} />
            <div className="cb-float absolute inset-x-3 bottom-[88px] grid gap-1 rounded-[22px] p-3">
              {tabs.filter((tab) => tab.soon || (tab.path && !["/app", "/app/conversations", "/app/knowledge", "/app/settings"].includes(tab.path))).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  disabled={tab.soon}
                  className={`rounded-[12px] px-3 py-3 text-left text-[14px] font-semibold ${tab.soon ? "cb-soon" : ""}`}
                  onClick={() => tab.path && go(tab.path)}
                >
                  {tab.label}{tab.soon ? " · Coming soon" : ""}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="app-shell cb-pwa" data-theme={theme}>
          <InstallPrompt />
        </div>
      </div>
    </MotionConfig>
    </CorbelLookContext.Provider>
  );
}
