import { useCallback, useEffect, useRef, type RefObject } from "react";
import { motion } from "motion/react";
import { Lock, X, type LucideIcon } from "lucide-react";
import { BACK } from "./primitives";

export interface MoreItem {
  id: string;
  label: string;
  icon: LucideIcon;
  path?: string;
  soon?: boolean;
}

export function MoreMenu({
  items,
  currentId,
  onGo,
  onClose,
  triggerRef,
}: {
  items: MoreItem[];
  currentId: string | null;
  onGo: (path: string) => void;
  onClose: () => void;
  triggerRef: RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        triggerRef.current?.focus();
      }
    };
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!ref.current?.contains(target) && !triggerRef.current?.contains(target)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [onClose, triggerRef]);

  return (
    <motion.div
      ref={ref}
      id="cb-more-menu"
      className="cb-float absolute right-0 top-[calc(100%+10px)] z-50 w-[248px] rounded-[20px] p-1.5"
      initial={{ opacity: 0, y: -6, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.14 } }}
      transition={{ duration: 0.3, ease: BACK }}
      style={{ transformOrigin: "top right" }}
    >
      <ul className="m-0 grid list-none gap-0.5 p-0">
        {items.map((item) => {
          const on = currentId === item.id;
          const Icon = item.icon;
          return (
            <li key={item.id}>
              <button
                type="button"
                disabled={item.soon}
                aria-current={on ? "page" : undefined}
                onClick={() => {
                  if (item.path) onGo(item.path);
                  onClose();
                }}
                className={`flex h-11 w-full items-center gap-3 rounded-[14px] px-3 text-left text-[14px] font-semibold transition-colors ${item.soon ? "cb-soon" : on ? "bg-[var(--cb-pill)] text-[var(--cb-on-pill)]" : "hover:bg-[var(--cb-well)]"}`}
              >
                <Icon size={18} aria-hidden="true" className={on && !item.soon ? "" : "cb-muted"} />
                {item.label}
                {item.soon ? (
                  <>
                    <Lock size={13} strokeWidth={2.2} aria-hidden="true" className="ml-auto opacity-55" />
                    <span className="sr-only">, coming soon</span>
                  </>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
    </motion.div>
  );
}

export function MoreSheet({
  groups,
  currentId,
  onGo,
  onLogout,
  onClose,
  triggerRef,
}: {
  groups: { id: string; label: string; items: MoreItem[] }[];
  currentId: string | null;
  onGo: (path: string) => void;
  onLogout: () => void;
  onClose: () => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => {
    onClose();
    triggerRef.current?.focus();
  }, [onClose, triggerRef]);

  useEffect(() => {
    (ref.current?.querySelector<HTMLElement>("[aria-current=page]") ?? ref.current?.querySelector<HTMLElement>("[data-sheet-item]"))?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab" || !ref.current) return;
      const els = [...ref.current.querySelectorAll<HTMLElement>("button:not(:disabled)")];
      const first = els[0];
      const last = els[els.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const mq = window.matchMedia("(min-width: 1024px)");
    const wide = () => {
      if (mq.matches) onClose();
    };
    document.addEventListener("keydown", onKey);
    mq.addEventListener("change", wide);
    return () => {
      document.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", wide);
    };
  }, [close, onClose]);

  return (
    <>
      <motion.button
        type="button"
        tabIndex={-1}
        aria-label="Close more pages"
        onClick={close}
        className="fixed inset-0 z-[44] cursor-default bg-[rgba(10,16,20,.32)] backdrop-blur-[2px] lg:hidden"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
      <motion.div
        ref={ref}
        id="cb-more-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="More pages"
        className="cb-float cb-scroll fixed inset-x-3 bottom-[calc(max(12px,env(safe-area-inset-bottom))+68px)] z-[45] mx-auto max-h-[calc(100dvh-110px)] max-w-[380px] overflow-y-auto rounded-[24px] p-2 text-[var(--cb-text)] lg:hidden"
        initial={{ opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98, transition: { duration: 0.16 } }}
        transition={{ duration: 0.35, ease: BACK }}
        style={{ transformOrigin: "bottom center" }}
      >
        <div className="flex items-center justify-between px-2.5 pb-0.5 pt-1">
          <p className="text-[15px] font-bold">More</p>
          <button type="button" onClick={close} aria-label="Close" className="cb-muted grid h-9 w-9 place-items-center rounded-full hover:bg-[var(--cb-well)] hover:text-[var(--cb-text)]">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {groups.map((group) => (
          <nav key={group.id} aria-labelledby={`cb-more-${group.id}`} className="mt-0.5">
            <p id={`cb-more-${group.id}`} className="cb-faint px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.06em]">{group.label}</p>
            <ul className="m-0 grid list-none gap-0.5 p-0">
              {group.items.map((item) => {
                const on = currentId === item.id;
                const Icon = item.icon;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      data-sheet-item=""
                      disabled={item.soon}
                      aria-current={on ? "page" : undefined}
                      onClick={() => {
                        if (item.id === "logout") {
                          onLogout();
                          close();
                          return;
                        }
                        if (item.path) onGo(item.path);
                        close();
                      }}
                      className={`flex h-11 w-full items-center gap-3 rounded-[14px] px-3 text-left text-[14.5px] font-semibold transition-colors ${item.soon ? "cb-soon" : on ? "bg-[var(--cb-pill)] text-[var(--cb-on-pill)]" : "hover:bg-[var(--cb-well)]"}`}
                    >
                      <Icon size={18} aria-hidden="true" className={on && !item.soon ? "" : "cb-muted"} />
                      {item.label}
                      {item.soon ? (
                        <>
                          <Lock size={13} strokeWidth={2.2} aria-hidden="true" className="ml-auto opacity-55" />
                          <span className="sr-only">, coming soon</span>
                        </>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        ))}
      </motion.div>
    </>
  );
}

export function AccountMenu({
  onAccount,
  onLogout,
  onClose,
  triggerRef,
}: {
  onAccount: () => void;
  onLogout: () => void;
  onClose: () => void;
  triggerRef: RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        triggerRef.current?.focus();
      }
    };
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!ref.current?.contains(target) && !triggerRef.current?.contains(target)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [onClose, triggerRef]);

  return (
    <motion.div
      ref={ref}
      id="cb-account-menu"
      role="menu"
      aria-label="Account"
      className="cb-float absolute right-0 top-[calc(100%+10px)] z-50 w-[220px] rounded-[20px] p-1.5"
      initial={{ opacity: 0, y: -6, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.14 } }}
      transition={{ duration: 0.3, ease: BACK }}
      style={{ transformOrigin: "top right" }}
    >
      <button type="button" role="menuitem" className="flex h-11 w-full items-center rounded-[14px] px-3 text-left text-[14px] font-semibold hover:bg-[var(--cb-well)]" onClick={() => { onAccount(); onClose(); }}>
        Account settings
      </button>
      <button type="button" role="menuitem" className="flex h-11 w-full items-center rounded-[14px] px-3 text-left text-[14px] font-semibold hover:bg-[var(--cb-well)]" onClick={() => { onLogout(); onClose(); }}>
        Log out
      </button>
    </motion.div>
  );
}
