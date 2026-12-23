import { createContext, useContext } from "react";

export type CorbelPalette = "mono" | "pastel" | "ocean" | "sage";

export interface CorbelLook {
  theme: "light" | "dark";
  palette: CorbelPalette;
  setTheme: (theme: "light" | "dark") => void;
  setPalette: (palette: CorbelPalette) => void;
}

export const CorbelLookContext = createContext<CorbelLook | null>(null);

export function useCorbelLook(): CorbelLook {
  const value = useContext(CorbelLookContext);
  if (!value) throw new Error("Corbel look is only available inside the app shell.");
  return value;
}

export const PALETTE_KEY = "terk:palette";

export function readPalette(): CorbelPalette {
  const stored = localStorage.getItem(PALETTE_KEY);
  if (stored === "mono" || stored === "pastel" || stored === "ocean" || stored === "sage") return stored;
  return "mono";
}
