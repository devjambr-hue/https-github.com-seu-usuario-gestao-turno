import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ActionPlanGroup, ActionPlan5W2H, ActionStatus } from "@shared/planoAcao";
import { normalizarStatus } from "@shared/planoAcao";
import { GRUPOS_INICIAIS, criarBloco, criarLinha } from "@/pages/planoAcaoDefaults";
import { supabase, isSupabaseEnabled, getOwnerEmail } from "@/lib/supabase";

const STORAGE_KEY = "smart-inventory-plano-acao-v1";

interface PlanoAcaoContextType {
  groups: ActionPlanGroup[];
  addGroup: () => void;
  removeGroup: (groupId: string) => void;
  clearAll: () => void;
  addRow: (groupId: string) => void;
  removeRow: (groupId: string, rowId: string) => void;
  changeGroupField: (groupId: string, field: "name" | "goal" | "owner" | "team", value: string) => void;
  changeRowField: <K extends keyof ActionPlan5W2H>(
    groupId: string,
    rowId: string,
    field: K,
    value: ActionPlan5W2H[K]
  ) => void;
  /**
   * Move uma ação para outra coluna do Kanban. Aceita o `cardId` ("grupo:linha")
   * e o id cru da linha, porque o Kanban só conhece o card enquanto a tabela
   * 5W2H só conhece a linha — as duas rotas precisam chegar no mesmo lugar.
   */
  moveRowToStatus: (groupId: string, rowId: string, status: ActionStatus) => void;
}

const PlanoAcaoContext = createContext<PlanoAcaoContextType | undefined>(undefined);

/**
 * O que o app tem guardado é um JSON que o usuário não controle. Se o formato
 * mudar, ou se o dado estiver truncado, o JSON quebra e `JSON.parse` lança — sem
 * isto, a página inteira ficaria branca por causa de um dado velho.
 */
function carregarGrupos(): ActionPlanGroup[] {
  try {
    const bruto = localStorage.getItem(STORAGE_KEY);
    if (!bruto) return GRUPOS_INICIAIS;
    const dados: unknown = JSON.parse(bruto);
    if (!Array.isArray(dados)) return GRUPOS_INICIAIS;
    return dados as ActionPlanGroup[];
  } catch {
    return GRUPOS_INICIAIS;
  }
}

export const PlanoAcaoProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [groups, setGroups] = useState<ActionPlanGroup[]>(carregarGrupos);
  // Enquanto a leitura remota não termina, a persistência fica parada: salvar
  // antes disso sobrescreveria o plano do Supabase com o estado local inicial.
  const [loaded, setLoaded] = useState(!isSupabaseEnabled);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Carrega do Supabase ao montar (se habilitado)
  useEffect(() => {
    if (!supabase) {
      setLoaded(true);
      return;
    }
    const owner = getOwnerEmail();
    supabase!
      .from("user_state")
      .select("plano_acao")
      .eq("owner_email", owner)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!error && data?.plano_acao) {
          const dados: unknown = data.plano_acao;
          if (Array.isArray(dados)) setGroups(dados as ActionPlanGroup[]);
        }
        setLoaded(true);
      });
  }, []);

  // localStorage é escrito sempre: é a fonte usada na abertura e o fallback
  // quando o Supabase está fora. O upsert tem debounce para não disparar por tecla.
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(groups));
    } catch {
      // Modo privado / cota cheia
    }
    if (!supabase || !loaded) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      const owner = getOwnerEmail();
      supabase!
        .from("user_state")
        .upsert(
          { owner_email: owner, plano_acao: groups, updated_at: new Date().toISOString() },
          { onConflict: "owner_email" }
        )
        .then(() => {});
    }, 800);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [groups, loaded]);

  const addGroup = useCallback(() => {
    setGroups((prev) => [...prev, criarBloco()]);
  }, []);

  const removeGroup = useCallback((groupId: string) => {
    setGroups((prev) => prev.filter((group) => group.id !== groupId));
  }, []);

  const clearAll = useCallback(() => {
    setGroups([]);
  }, []);

  const addRow = useCallback((groupId: string) => {
    setGroups((prev) =>
      prev.map((group) =>
        group.id === groupId ? { ...group, rows: [...group.rows, criarLinha()] } : group
      )
    );
  }, []);

  const removeRow = useCallback((groupId: string, rowId: string) => {
    setGroups((prev) =>
      prev.map((group) =>
        group.id === groupId
          ? { ...group, rows: group.rows.filter((row) => row.id !== rowId) }
          : group
      )
    );
  }, []);

  const changeGroupField = useCallback(
    (groupId: string, field: "name" | "goal" | "owner" | "team", value: string) => {
      setGroups((prev) =>
        prev.map((group) => (group.id === groupId ? { ...group, [field]: value } : group))
      );
    },
    []
  );

  const changeRowField = useCallback(
    <K extends keyof ActionPlan5W2H>(
      groupId: string,
      rowId: string,
      field: K,
      value: ActionPlan5W2H[K]
    ) => {
      setGroups((prev) =>
        prev.map((group) =>
          group.id === groupId
            ? {
                ...group,
                rows: group.rows.map((row) => (row.id === rowId ? { ...row, [field]: value } : row)),
              }
            : group
        )
      );
    },
    []
  );

  const moveRowToStatus = useCallback((groupId: string, rowId: string, status: ActionStatus) => {
    setGroups((prev) =>
      prev.map((group) =>
        group.id === groupId
          ? {
              ...group,
              rows: group.rows.map((row) =>
                row.id === rowId ? { ...row, status: normalizarStatus(status) } : row
              ),
            }
          : group
      )
    );
  }, []);

  const value = useMemo<PlanoAcaoContextType>(
    () => ({
      groups,
      addGroup,
      removeGroup,
      clearAll,
      addRow,
      removeRow,
      changeGroupField,
      changeRowField,
      moveRowToStatus,
    }),
    [
      groups,
      addGroup,
      removeGroup,
      clearAll,
      addRow,
      removeRow,
      changeGroupField,
      changeRowField,
      moveRowToStatus,
    ]
  );

  return <PlanoAcaoContext.Provider value={value}>{children}</PlanoAcaoContext.Provider>;
};

export function usePlanoAcao() {
  const context = useContext(PlanoAcaoContext);
  if (!context) {
    throw new Error("usePlanoAcao must be used within a PlanoAcaoProvider");
  }
  return context;
}
