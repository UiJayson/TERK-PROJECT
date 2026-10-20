import { NavLink, Link, useLocation } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { hiddenNavPaths, navSections, type NavItem } from "../../config/navigation";
import { NavIcon } from "../ui/NavIcon";

interface SidebarProps {
  open: boolean;
  collapsed: boolean;
  waitingChats?: number;
  onNavigate: () => void;
  onClose: () => void;
  onToggleCollapse: () => void;
}

export function Sidebar({
  open,
  collapsed,
  waitingChats = 0,
  onNavigate,
  onClose,
  onToggleCollapse,
}: SidebarProps) {
  const { workspace, role } = useAuth();
  const { pathname } = useLocation();
  const sections = navSections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => !item.roles || (role && item.roles.includes(role))),
    }))
    .filter((section) => section.items.length > 0);

  const showUpgrade =
    (role === "owner" || role === "admin") && !hiddenNavPaths.has("/app/billing");

  const renderLink = (item: NavItem) => (
    <NavLink
      key={item.path}
      to={item.path}
      end={item.path === "/app"}
      className={({ isActive }) => `sidebar__link ${isActive ? "is-active" : ""}`}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
    >
      <NavIcon name={item.icon} />
      <span>{item.label}</span>
      {item.path === "/app/conversations" && waitingChats > 0 ? (
        <span className="sidebar__badge" aria-label={`${waitingChats} waiting on you`}>
          {waitingChats}
        </span>
      ) : null}
    </NavLink>
  );

  return (
    <>
      <div
        className={`sidebar-backdrop ${open ? "is-visible" : ""}`}
        onClick={onClose}
        aria-hidden={!open}
      />
      <aside className={`sidebar ${open ? "is-open" : ""}`} aria-label="Main navigation" id="app-sidebar">
        <div className="sidebar__brand">
          <span className="sidebar__mark" aria-hidden="true">H</span>
          <p className="sidebar__product">Harbor AI</p>
          <button
            type="button"
            className="sidebar__collapse"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <NavIcon name={collapsed ? "expand" : "collapse"} />
          </button>
          <button type="button" className="sidebar__mobile-close" onClick={onClose} aria-label="Close navigation">
            <NavIcon name="close" />
          </button>
        </div>
        <Link to="/app/settings" className="workspace-switcher" onClick={onNavigate} title={workspace?.name}>
          <span className="workspace-switcher__avatar">{workspace?.name?.slice(0, 1) ?? "W"}</span>
          <span className="workspace-switcher__copy">
            <strong>{workspace?.name ?? "Workspace"}</strong>
            <small>Your workspace</small>
          </span>
          <NavIcon name="down" size={14} />
        </Link>
        <nav className="sidebar__nav" aria-label="Workspace">
          {sections.map((section) =>
            section.label === "Setup" ? (
              <details
                key={`${section.label}-${pathname.startsWith("/app/onboarding") || section.items.some((item) => item.path === pathname)}`}
                className="sidebar__section sidebar__disclosure"
                open={section.items.some((item) => item.path === pathname) || collapsed}
              >
                <summary className="sidebar__section-label">
                  Setup <NavIcon name="down" size={13} />
                </summary>
                {section.items.map(renderLink)}
              </details>
            ) : (
              <div
                key={section.label || "primary"}
                className={`sidebar__section sidebar__section--${section.label.toLowerCase() || "primary"}`}
              >
                {section.label === "Workspace" ? <p className="sidebar__section-label">Workspace</p> : null}
                {section.items.map(renderLink)}
              </div>
            ),
          )}
        </nav>
        {showUpgrade ? (
          <Link to="/app/billing" className="sidebar__upgrade" onClick={onNavigate}>
            <NavIcon name="spark" />
            <p className="sidebar__upgrade-title">Room to grow</p>
            <p className="sidebar__upgrade-note">More capacity for your AI team.</p>
            <span className="sidebar__upgrade-cta">
              Explore plans <NavIcon name="arrow-up" size={15} />
            </span>
          </Link>
        ) : null}
        <div className="sidebar__footer">
          <NavIcon name="shield" size={15} />
          <span>Private workspace</span>
        </div>
      </aside>
    </>
  );
}
