import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { CorbelLookContext } from "./palette";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import {
  BadgeDollarSign,
  Bell,
  BookOpen,
  ChevronDown,
  LogOut,
  Megaphone,
  MessageSquare,
  Moon,
  MoreHorizontal,
  Settings,
  Sun,
  Wrench,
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
import { Avatar, BACK, EXPO, PillTabs, RiseTitle, TerkMark, useMedia, type PillItem } from "./primitives";
import { hueOf, relativeFromIso } from "./derive";
import { AccountMenu, MoreMenu, MoreSheet, type MoreItem } from "./overlays";
import { CorbelToastProvider } from "./toast";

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
  icon: MoreItem["icon"];
}

export function TerkCorbelShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, workspace, logout } = useAuth();
  const { role } = usePermissions();
  const waiting = useWaitingChats();
  const reduce = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const tabsWrap = useRef<HTMLDivElement>(null);
  const moreTabRef = useRef<HTMLElement | null>(null);
  const sheetBtnRef = useRef<HTMLButtonElement | null>(null);
  const accountBtnRef = useRef<HTMLButtonElement | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">(readTheme);
  const [palette, setPalette] = useState<CorbelPalette>(readPalette);
  const [bell, setBell] = useState(false);
  const [moreMenu, setMoreMenu] = useState(false);
  const [moreSheet, setMoreSheet] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [notes, setNotes] = useState<DashboardNotification[]>([]);
  const wideTabs = useMedia("(min-width: 1440px)");
  const ownerAdmin = role === "owner" || role === "admin";
  const phone = useMedia("(max-width: 900px)");
  const phoneThread = phone && location.pathname.startsWith("/app/conversations") && Boolean(searchParams.get("conversation") || searchParams.get("id"));

  const tabs = useMemo<NavTab[]>(() => {
    const items: NavTab[] = [
      { id: "home", label: "Home", path: "/app", icon: MessageSquare },
      { id: "chats", label: "Chats", path: "/app/conversations", icon: MessageSquare },
      { id: "knowledge", label: "Knowledge", path: "/app/knowledge", icon: BookOpen },
      { id: "account", label: "Account", path: "/app/settings", icon: Settings },
    ];
    if (ownerAdmin) {
      items.push({ id: "setup", label: "Setup", path: "/app/onboarding", icon: Wrench });
      items.push({ id: "whatsapp", label: "WhatsApp", path: "/app/integrations", icon: MessageSquare });
    }
    items.push({ id: "sales", label: "Sales", soon: true, icon: BadgeDollarSign });
    items.push({ id: "marketing", label: "Marketing", soon: true, icon: Megaphone });
    return items;
  }, [ownerAdmin]);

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
    const onDown = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest("[data-cb-bell]")) setBell(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [bell]);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [location.pathname]);

  function go(path: string) {
    setBell(false);
    setMoreMenu(false);
    setMoreSheet(false);
    setAccountOpen(false);
    navigate(path);
  }

  async function signOut() {
    setAccountOpen(false);
    setMoreSheet(false);
    await logout();
    navigate("/login", { replace: true });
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
  const curInMore = Boolean(active && overTabs.some((tab) => tab.id === active.id));
  const tabItems: PillItem<string>[] = [
    ...shownTabs.map((tab) => ({
      id: tab.id,
      label: tab.label,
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
          trail: <ChevronDown size={14} strokeWidth={2.4} aria-hidden="true" className={`-ml-0.5 transition-transform ${moreMenu ? "rotate-180" : ""}`} />,
          sr: curInMore && active ? `, showing ${active.label}` : undefined,
          attrs: { "aria-expanded": moreMenu, "aria-controls": moreMenu ? "cb-more-menu" : undefined },
        }]
      : []),
  ];

  const moreItems: MoreItem[] = overTabs.map((tab) => ({
    id: tab.id,
    label: tab.label,
    icon: tab.icon,
    path: tab.path,
    soon: tab.soon,
  }));

  const phoneGroups = [
    {
      id: "pages",
      label: "Pages",
      items: tabs.filter((tab) => tab.path && tab.id !== "home" && tab.id !== "chats").map((tab) => ({
        id: tab.id,
        label: tab.label,
        icon: tab.icon,
        path: tab.path,
      })),
    },
    {
      id: "soon",
      label: "Coming soon",
      items: tabs.filter((tab) => tab.soon).map((tab) => ({
        id: tab.id,
        label: tab.label,
        icon: tab.icon,
        soon: true,
      })),
    },
    {
      id: "session",
      label: "Session",
      items: [{ id: "logout", label: "Log out", icon: LogOut }],
    },
  ];

  const unread = notes.filter((note) => !note.isRead).length;
  const storeName = workspace?.name?.trim() || "TERK";
  const ownerName = user?.name?.trim() || "You";
  const inSheet = Boolean(active && active.id !== "home" && active.id !== "chats");

  return (
    <CorbelLookContext.Provider value={look}>
      <MotionConfig reducedMotion="user">
        <CorbelToastProvider>
          <div ref={rootRef} data-theme={theme} data-palette={palette} className="cb relative isolate w-full min-w-0 overflow-x-clip lg:h-[100dvh] lg:overflow-hidden">
            <a href="#main-content" className="skip-link">Skip to main content</a>
            <div className="cb-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden lg:absolute" aria-hidden="true"><i /><i /><i /></div>
            <div className="relative mx-auto flex w-full max-w-[100rem] flex-col lg:h-full">
              <div className="fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 flex justify-center lg:absolute lg:inset-x-auto lg:bottom-0 lg:left-5 lg:top-0 lg:items-center">
                <motion.nav
                  aria-label="Workspace and tools"
                  data-cb-bell=""
                  className="relative flex gap-1 rounded-full bg-[var(--cb-dock)] p-1.5 text-[var(--cb-on-dock)] shadow-[0_20px_40px_-18px_rgba(10,20,30,.5)] lg:flex-col lg:p-2 [.cb[data-theme=dark]_&]:shadow-[inset_0_0_0_1px_var(--cb-line),0_20px_40px_-18px_rgba(0,0,0,.6)] [.cb[data-theme=dark]_&]:backdrop-blur-[18px]"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.7, ease: EXPO, delay: 0.1 }}
                >
                  <button type="button" onClick={() => go("/app")} aria-current={location.pathname === "/app" ? "page" : undefined} aria-label="Home" className="cb-dock-btn cb-dock-phone">
                    <TerkMark className="h-[18px] w-[18px]" />
                  </button>
                  <button type="button" onClick={() => go("/app/conversations")} aria-current={location.pathname.startsWith("/app/conversations") ? "page" : undefined} aria-label={waiting ? `Chats, ${waiting} waiting` : "Chats"} className="cb-dock-btn cb-dock-phone">
                    <MessageSquare size={18} aria-hidden="true" />
                    {waiting > 0 ? <span className="absolute right-px top-0.5 h-[18px] min-w-[18px] rounded-full bg-[var(--cb-coral)] px-[5px] text-center text-[11px] font-bold leading-[18px] text-[#14202a]">{waiting}</span> : null}
                  </button>
                  <span className="cb-dock-phone mx-1 my-2.5 w-px bg-white/15" aria-hidden="true" />

                  <button type="button" onClick={() => go("/app/settings")} aria-current={location.pathname.startsWith("/app/settings") ? "page" : undefined} aria-label="Account" className="cb-dock-btn cb-dock-desk">
                    <Settings size={18} aria-hidden="true" />
                    <span className="cb-tipr">Account</span>
                  </button>
                  {ownerAdmin ? (
                    <button type="button" onClick={() => go("/app/onboarding")} aria-current={location.pathname.startsWith("/app/onboarding") ? "page" : undefined} aria-label="Setup" className="cb-dock-btn cb-dock-desk">
                      <Wrench size={18} aria-hidden="true" />
                      <span className="cb-tipr">Setup</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    ref={sheetBtnRef}
                    onClick={() => {
                      setBell(false);
                      setMoreSheet((open) => !open);
                    }}
                    aria-label={inSheet && active ? `More pages, showing ${active.label}` : "More pages"}
                    aria-expanded={moreSheet}
                    aria-haspopup="dialog"
                    aria-controls={moreSheet ? "cb-more-sheet" : undefined}
                    data-on={inSheet ? "true" : undefined}
                    className="cb-dock-btn cb-dock-phone"
                  >
                    <MoreHorizontal size={18} aria-hidden="true" />
                  </button>

                  <span className="mx-1 my-2.5 w-px bg-white/15 lg:mx-2.5 lg:my-1 lg:h-px lg:w-auto" aria-hidden="true" />
                  <button type="button" onClick={() => setBell((open) => !open)} aria-expanded={bell} aria-haspopup="dialog" aria-label="Notifications" className="cb-dock-btn">
                    <Bell size={18} aria-hidden="true" />
                    {unread > 0 ? <span className="absolute right-[11px] top-[10px] h-2 w-2 rounded-full bg-[var(--cb-down)] shadow-[0_0_0_2px_var(--cb-dock)]" aria-hidden="true" /> : null}
                    <span className="cb-tipr">Notifications</span>
                  </button>
                  <button type="button" onClick={(event) => setThemeTo(theme === "dark" ? "light" : "dark", event.currentTarget)} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} className="cb-dock-btn">
                    <motion.span key={theme} className="inline-flex" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.45, ease: BACK }}>
                      {theme === "dark" ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
                    </motion.span>
                    <span className="cb-tipr">Theme</span>
                  </button>

                  <AnimatePresence>
                    {bell ? (
                      <div className="absolute bottom-[calc(100%+10px)] left-1/2 w-[min(360px,calc(100vw-24px))] -translate-x-1/2 lg:bottom-auto lg:left-[calc(100%+14px)] lg:top-1/2 lg:translate-x-0 lg:-translate-y-1/2">
                        <motion.div
                          role="dialog"
                          aria-label="Notifications"
                          className="cb-float overflow-hidden rounded-[22px] text-[var(--cb-text)]"
                          initial={{ opacity: 0, scale: 0.95, y: 8 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.97, y: 4, transition: { duration: 0.15 } }}
                          transition={{ duration: 0.35, ease: BACK }}
                        >
                          <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-4 py-3.5">
                            <b className="text-sm font-bold">Notifications</b>
                            <button type="button" className="text-[12.5px] font-semibold text-[var(--cb-primary-ink)] hover:underline" onClick={() => void markAllNotificationsRead().then(loadNotes)}>Mark all read</button>
                          </div>
                          {notes.length === 0 ? <p className="cb-muted px-4 py-6 text-[13px]">No notifications yet.</p> : (
                            <ul className="m-0 max-h-80 list-none overflow-y-auto p-0">
                              {notes.slice(0, 8).map((note, i) => (
                                <motion.li key={note.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 + i * 0.04, duration: 0.4 }}>
                                  <button
                                    type="button"
                                    className={`flex w-full gap-[11px] border-b border-[var(--cb-line)] px-4 py-3 text-left last:border-b-0 ${note.isRead ? "" : "bg-[color-mix(in_srgb,var(--cb-primary-soft)_55%,transparent)]"}`}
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
                                </motion.li>
                              ))}
                            </ul>
                          )}
                        </motion.div>
                      </div>
                    ) : null}
                  </AnimatePresence>
                </motion.nav>
              </div>

              <motion.header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3.5 px-4 pb-3 pt-4 sm:px-6 lg:grid-cols-[auto_1fr_auto] lg:gap-5 lg:pb-5 lg:pl-[104px] lg:pr-7 lg:pt-[22px]" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EXPO }}>
                <button type="button" onClick={() => go("/app")} className="inline-flex min-w-0 items-center gap-2.5 rounded-[14px] text-left" aria-label={`${storeName}: home`}>
                  <span className="grid h-10 w-10 flex-none place-items-center rounded-[13px] bg-[var(--cb-pill)] text-[var(--cb-on-pill)]"><TerkMark className="h-5 w-5" /></span>
                  <span className="grid min-w-0 leading-[1.2]">
                    <b className="truncate text-[17px] font-bold tracking-[-0.02em] max-md:text-[15px]">{storeName}</b>
                    <small className="cb-muted whitespace-nowrap text-xs max-xl:hidden">Your front desk</small>
                  </span>
                </button>
                <div ref={tabsWrap} className="relative hidden min-w-0 justify-self-center lg:block">
                  <PillTabs
                    variant="ink"
                    label="Primary"
                    value={curInMore ? "more" : active?.id ?? null}
                    onSelect={(id) => {
                      if (id === "more") {
                        moreTabRef.current = tabsWrap.current?.querySelector<HTMLElement>('[data-tab="more"]') ?? null;
                        setMoreMenu((open) => !open);
                        return;
                      }
                      const tab = tabs.find((item) => item.id === id);
                      if (tab?.path) go(tab.path);
                    }}
                    items={tabItems}
                  />
                  <AnimatePresence>
                    {moreMenu && overTabs.length > 0 ? (
                      <MoreMenu
                        items={moreItems}
                        currentId={active?.id ?? null}
                        onGo={go}
                        onClose={() => setMoreMenu(false)}
                        triggerRef={moreTabRef}
                      />
                    ) : null}
                  </AnimatePresence>
                </div>
                <div className="relative flex items-center gap-2.5 justify-self-end">
                  <button
                    type="button"
                    ref={accountBtnRef}
                    className="grid h-11 w-11 place-items-center rounded-full bg-[var(--cb-glass-2)] p-0.5 shadow-[inset_0_0_0_1px_var(--cb-rim)]"
                    aria-label="Account menu"
                    aria-expanded={accountOpen}
                    aria-haspopup="menu"
                    aria-controls={accountOpen ? "cb-account-menu" : undefined}
                    onClick={() => setAccountOpen((open) => !open)}
                  >
                    <Avatar name={ownerName} hue={hueOf(ownerName)} size={38} />
                  </button>
                  <AnimatePresence>
                    {accountOpen ? (
                      <AccountMenu
                        onAccount={() => go("/app/settings")}
                        onLogout={() => void signOut()}
                        onClose={() => setAccountOpen(false)}
                        triggerRef={accountBtnRef}
                      />
                    ) : null}
                  </AnimatePresence>
                </div>
              </motion.header>

              <main id="main-content" ref={mainRef} className="cb-scroll min-w-0 flex-1 px-4 pb-[calc(148px+env(safe-area-inset-bottom))] sm:px-6 lg:overflow-y-auto lg:pb-10 lg:pl-[104px] lg:pr-7" tabIndex={-1}>
                <div className={`mb-5 flex min-h-12 flex-wrap items-center gap-x-[clamp(20px,2.4vw,36px)] gap-y-3 max-md:mb-4 ${phoneThread ? "hidden" : ""}`}>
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
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={location.pathname} exit={{ opacity: 0, y: -8, transition: { duration: 0.2 } }}>
                    {restyled ? <Outlet /> : (
                      <div className="app-shell cb-legacy" data-theme={theme}>
                        <Outlet />
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>
              </main>
            </div>

            <AnimatePresence>
              {moreSheet ? (
                <MoreSheet
                  groups={phoneGroups}
                  currentId={active?.id ?? null}
                  onGo={go}
                  onLogout={() => void signOut()}
                  onClose={() => setMoreSheet(false)}
                  triggerRef={sheetBtnRef}
                />
              ) : null}
            </AnimatePresence>

            <div className="app-shell cb-pwa" data-theme={theme}>
              <InstallPrompt />
            </div>
          </div>
        </CorbelToastProvider>
      </MotionConfig>
    </CorbelLookContext.Provider>
  );
}
