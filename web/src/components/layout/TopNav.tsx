import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { NavIcon } from "../ui/NavIcon";
import { NotificationBell } from "./NotificationBell";
import { WorkspaceSearch } from "./WorkspaceSearch";

interface TopNavProps {
  title: string;
  menuOpen: boolean;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onMenuClick: () => void;
}

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function TopNav({ title, menuOpen, theme, onToggleTheme, onMenuClick }: TopNavProps) {
  const { user, workspace, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpenAccount, setMenuOpenAccount] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpenAccount(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpenAccount(false);
        if (menuOpenAccount) menuRef.current?.querySelector("button")?.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpenAccount]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      navigate("/login", { replace: true });
    } finally {
      setLoggingOut(false);
      setMenuOpenAccount(false);
    }
  }

  return (
    <header className="topnav">
      <div className="topnav__left">
        <button
          type="button"
          className="topnav__menu"
          onClick={onMenuClick}
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={menuOpen}
          aria-controls="app-sidebar"
        >
          <NavIcon name="menu" />
        </button>
        <div className="topnav__breadcrumb">
          <NavIcon name="layout" size={17} />
          <span className="topnav__workspace">{workspace?.name ?? "Workspace"}</span>
          <span aria-hidden="true" className="topnav__separator">/</span>
          <span className="topnav__title">{title}</span>
        </div>
      </div>

      <div className="topnav__right">
        <WorkspaceSearch />
        <button
          type="button"
          className="topnav__icon-btn"
          onClick={onToggleTheme}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        >
          <NavIcon name={theme === "dark" ? "sun" : "moon"} size={17} />
        </button>
        <NotificationBell />

        <div className="topnav__account" ref={menuRef}>
          <button
            type="button"
            className="topnav__avatar"
            aria-label="Account menu"
            aria-haspopup="true"
            aria-expanded={menuOpenAccount}
            onClick={() => setMenuOpenAccount((value) => !value)}
          >
            {user ? initials(user.name) : "?"}
          </button>

          {menuOpenAccount ? (
            <div className="topnav__dropdown" aria-label="Account">
              <p className="topnav__dropdown-name">{user?.name}</p>
              <p className="topnav__dropdown-email">{user?.email}</p>
              <Link to="/app/settings" className="topnav__dropdown-action" onClick={() => setMenuOpenAccount(false)}>Account settings</Link>
              <button
                type="button"
                className="topnav__dropdown-action"
                onClick={() => void handleLogout()}
                disabled={loggingOut}
              >
                {loggingOut ? "Signing out…" : "Log out"}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
