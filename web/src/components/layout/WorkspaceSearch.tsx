import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { appNavItems } from "../../config/navigation";
import { NavIcon } from "../ui/NavIcon";

export function WorkspaceSearch() {
  const { role } = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const items = appNavItems.filter((item) => (!item.roles || (role && item.roles.includes(role))) && item.label.toLowerCase().includes(query.toLowerCase()));
  const open = () => { setQuery(""); dialog.current?.showModal(); };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else open();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return <>
    <button type="button" className="topnav__search" onClick={open} aria-label="Search workspace">
      <NavIcon name="search" size={17} /><span>Search workspace...</span><kbd>⌘ K</kbd>
    </button>
    <dialog ref={dialog} className="workspace-search" aria-labelledby="workspace-search-title"
      onClick={(event) => { if (event.target === dialog.current) dialog.current.close(); }}>
      <div className="workspace-search__heading">
        <h2 id="workspace-search-title">Find your way</h2>
        <button type="button" className="topnav__icon-btn" aria-label="Close search" onClick={() => dialog.current?.close()}><NavIcon name="close" /></button>
      </div>
      <label className="workspace-search__input"><NavIcon name="search" /><span className="sr-only">Search pages</span>
        <input autoFocus placeholder="Search pages, tools, settings..." value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <nav className="workspace-search__results" aria-label="Search results">
        {items.length ? items.map((item) => <Link key={item.path} to={item.path} onClick={() => dialog.current?.close()}>
          <NavIcon name={item.icon} /><span>{item.label}</span><NavIcon name="arrow" size={16} />
        </Link>) : <p>No pages match “{query}”. Try “agents” or “settings”.</p>}
      </nav>
    </dialog>
  </>;
}
