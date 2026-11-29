import React, { createContext, useContext, useEffect, useState } from "react";

export type LayoutMode = "site" | "lateral";

interface LayoutContextType {
  mode: LayoutMode;
  setMode: (mode: LayoutMode) => void;
}

const STORAGE_KEY = "smart-inventory-layout-mode";

const LayoutContext = createContext<LayoutContextType | undefined>(undefined);

export const LayoutProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // localStorage pode lançar (modo privado, storage bloqueado): um dado
  // inacessível não pode impedir a abertura do app.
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
      // Sem storage, a escolha vale só nesta sessão; a interface segue normal.
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Sem storage, a escolha vale só nesta sessão; a interface segue normal.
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
