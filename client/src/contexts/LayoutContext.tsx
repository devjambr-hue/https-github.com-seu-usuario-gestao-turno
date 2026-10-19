import React, { createContext, useContext, useEffect, useState } from "react";

export type LayoutMode = "site" | "lateral";

interface LayoutContextType {
  mode: LayoutMode;
  setMode: (mode: LayoutMode) => void;
}

const STORAGE_KEY = "smart-inventory-layout-mode";

const LayoutContext = createContext<LayoutContextType | undefined>(undefined);

export const LayoutProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setModeState] = useState<LayoutMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === "lateral" || saved === "site" ? saved : "site";
    } catch {
      return "site";
    }
  });

  const setMode = (newMode: LayoutMode) => {
    setModeState(newMode);
    try {
      localStorage.setItem(STORAGE_KEY, newMode);
    } catch {
      // Ignore storage write errors
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Ignore storage write errors
    }
  }, [mode]);

  return <LayoutContext.Provider value={{ mode, setMode }}>{children}</LayoutContext.Provider>;
};

export function useLayoutMode() {
  const context = useContext(LayoutContext);
  if (!context) {
    throw new Error("useLayoutMode must be used within a LayoutProvider");
  }
  return context;
}
