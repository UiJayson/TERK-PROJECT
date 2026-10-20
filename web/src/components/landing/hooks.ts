/*
 * Small, self-contained landing-page hooks. No external libraries.
 * Every animation hook degrades to an instant, static result when the user
 * prefers reduced motion.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export type LandingTheme = "light" | "dark";

const THEME_KEY = "terk-landing-theme";

/**
 * Landing-only light/dark theme. The returned value is applied by the page to a
 * `data-theme` attribute on the landing root element, so the override never
 * leaves the landing subtree and cannot affect the dashboard tokens.
 */
export function useLandingTheme(): [LandingTheme, () => void] {
  const [theme, setTheme] = useState<LandingTheme>(() => {
    if (typeof window === "undefined") return "light";
    const stored = window.localStorage.getItem(THEME_KEY);
    if (stored === "light" || stored === "dark") return stored;
    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    return prefersDark ? "dark" : "light";
  });

  const toggle = useCallback(() => {
    setTheme((current) => {
      const next = current === "dark" ? "light" : "dark";
      try {
        window.localStorage.setItem(THEME_KEY, next);
      } catch {
        /* storage may be unavailable; ignore */
      }
      return next;
    });
  }, []);

  return [theme, toggle];
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Adds an `is-in` class the first time an element scrolls into view.
 * Uses IntersectionObserver (no scroll listeners). Returns a ref to attach.
 */
export function useReveal<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    if (prefersReducedMotion() || typeof IntersectionObserver === "undefined") {
      node.classList.add("is-in");
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -8% 0px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return ref;
}

/** Cycles through words on an interval for the kinetic hero headline. */
export function useRotatingWord(words: string[], intervalMs = 2200): number {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion() || words.length <= 1) return;
    const id = window.setInterval(() => {
      setIndex((current) => (current + 1) % words.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [words.length, intervalMs]);

  return index;
}

/**
 * Plays a scripted conversation one line at a time, with a brief "typing"
 * pause before each agent line. Loops back to the start after a hold.
 * Returns the number of lines currently revealed and whether a line is "typing".
 */
export function useScriptedPlayer(
  length: number,
  options: { lineDelay?: number; typingDelay?: number; loopDelay?: number } = {},
) {
  const { lineDelay = 1200, typingDelay = 650, loopDelay = 3200 } = options;
  const [revealed, setRevealed] = useState(length === 0 ? 0 : 1);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    if (length === 0) return;

    if (prefersReducedMotion()) {
      setRevealed(length);
      setTyping(false);
      return;
    }

    setRevealed(1);
    setTyping(false);
    const timers: number[] = [];

    function scheduleNext(current: number) {
      if (current >= length) {
        timers.push(
          window.setTimeout(() => {
            setRevealed(1);
            scheduleNext(1);
          }, loopDelay),
        );
        return;
      }
      timers.push(
        window.setTimeout(() => {
          setTyping(true);
          timers.push(
            window.setTimeout(() => {
              setTyping(false);
              setRevealed(current + 1);
              scheduleNext(current + 1);
            }, typingDelay),
          );
        }, lineDelay),
      );
    }

    scheduleNext(1);
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [length, lineDelay, typingDelay, loopDelay]);

  return { revealed, typing };
}
