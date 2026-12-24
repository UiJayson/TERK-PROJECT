import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check } from "lucide-react";
import { BACK } from "./primitives";

type ToastItem = { id: number; text: string };

const ToastContext = createContext<(text: string) => void>(() => undefined);

export function useCorbelToast() {
  return useContext(ToastContext);
}

export function CorbelToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toast = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current.slice(-2), { id, text }]);
    window.setTimeout(() => setToasts((current) => current.filter((item) => item.id !== id)), 2800);
  }, []);
  const value = useMemo(() => toast, [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-3 bottom-[92px] z-[90] grid justify-items-center gap-2 lg:bottom-[18px]" role="status" aria-live="polite">
        <AnimatePresence>
          {toasts.map((item) => (
            <motion.div
              key={item.id}
              layout
              className="pointer-events-auto flex max-w-[min(400px,calc(100vw-36px))] items-center gap-2.5 rounded-full bg-[var(--cb-pill)] py-2.5 pl-2.5 pr-4 text-[13.5px] font-semibold text-[var(--cb-on-pill)] shadow-[var(--cb-shadow-pop)]"
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.2 } }}
              transition={{ duration: 0.45, ease: BACK }}
            >
              <span className="grid h-[26px] w-[26px] flex-none place-items-center rounded-full bg-[var(--cb-mint)] text-[#14202a] shadow-[inset_0_0_0_1px_rgba(0,0,0,.08)]">
                <Check size={14} strokeWidth={2.4} aria-hidden="true" />
              </span>
              {item.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
