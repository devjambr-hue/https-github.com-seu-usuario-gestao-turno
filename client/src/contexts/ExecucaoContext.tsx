import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  ActionPlan5W2H,
  ActionPlanGroup,
  ActionStatus,
  CardExecucao,
  DadosExecucao,
} from "@shared/planoAcao";
import {
  EXECUCAO_VAZIA,
  ehCardDuplicado,
  PREFIXO_DUPLICADO,
} from "@shared/planoAcao";
import { usePlanoAcao } from "@/contexts/PlanoAcaoContext";
import { supabase, isSupabaseEnabled, getOwnerEmail } from "@/lib/supabase";

/**
 * Estado de execução do Kanban.
 *
 * Fica separado do `PlanoAcaoContext` numa decisão, não por organização. A
 * matriz é a fonte da verdade do planejamento e o quadro não pode reescrevê-la:
 * o texto do 5W2H chega ao card por referência e sai de lá para leitura. Se os
 * dois estados vivessem no mesmo lugar, "editar o card" acabaria alcancando o
 * `changeRowField` — e é exatamente o que a matriz não deve sofrer.
 *
 * Então aqui vivem só duas coisas: o acompanhamento de cada card e os cards
 * duplicados, que não têm linha no plano.
 */
const STORAGE_KEY = "smart-inventory-execucao-v1";

interface ExecucaoState {
  /** Acompanhamento por card, chaveado pelo id do card. */
  dadosPorCard: Record<string, DadosExecucao>;
  /** Cards que existem só no quadro. */
  duplicados: CardExecucao[];
}

const ESTADO_VAZIO: ExecucaoState = { dadosPorCard: {}, duplicados: [] };

interface ExecucaoContextType {
  /** Cards vindos da matriz, já com o acompanhamento aplicado. */
  cardsDaMatriz: CardExecucao[];
  /** Só os duplicados. */
  duplicados: CardExecucao[];
  /** Os dois conjuntos juntos, na ordem em que aparecem no quadro. */
  todosOsCards: CardExecucao[];
  /** Contagem por status, já somando matriz e duplicados. */
  contagemPorStatus: (status: ActionStatus) => number;
  editarCard: (
    cardId: string,
    campo: keyof DadosExecucao,
    valor: string | number
  ) => void;
  duplicarCard: (card: CardExecucao) => void;
  removerDuplicado: (cardId: string) => void;
  /** Move um card de coluna. Duplicado move a si mesmo; linha move a matriz. */
  moverCard: (cardId: string, status: ActionStatus) => void;
  /**
   * Edita o 5W2H de um card duplicado.
   *
   * Só existe para cópia, e a restrição é o ponto: um card de matriz é leitura
   * da linha do plano, e reescrevê-lo aqui apagaria o planejamento. A cópia não
   * tem linha, então o texto dela é dela e pode mudar à vontade — é o que torna
   * duplicar útil para um desvio que só existe no dia.
   *
   * `mudanca` é um patch parcial para que "custo tempo" e "unidade" andem
   * juntos num único comando. O `id` não entra no patch: ele é a identidade do
   * card no quadro, e mudá-lo faria a coluna vaziar em vez de recarregar.
   */
  editarCopiaDuplicada: (
    cardId: string,
    mudanca: Partial<Omit<ActionPlan5W2H, "id">>
  ) => void;
  zerarExecucao: () => void;
}

const ExecucaoContext = createContext<ExecucaoContextType | undefined>(
  undefined
);

function carregar(): ExecucaoState {
  try {
    const bruto = localStorage.getItem(STORAGE_KEY);
    if (!bruto) return ESTADO_VAZIO;
    const dados: unknown = JSON.parse(bruto);
    if (dados === null || typeof dados !== "object") return ESTADO_VAZIO;
    const estado = dados as Partial<ExecucaoState>;
    return {
      // `?? {}` e não `||`: um estado legitimamente vazio precisa sobreviver ao
      // reload, senão apagar tudo voltaria sozinho na próxima carga.
      dadosPorCard: estado.dadosPorCard ?? {},
      duplicados: Array.isArray(estado.duplicados) ? estado.duplicados : [],
    };
  } catch {
    return ESTADO_VAZIO;
  }
}

/** Garante que o progresso caia em 0..100 e vire número, e não string. */
function normalizarProgresso(valor: string | number): number {
  const numero = typeof valor === "number" ? valor : Number(valor);
  if (Number.isNaN(numero)) return 0;
  return Math.min(100, Math.max(0, Math.round(numero)));
}

/**
 * Cria a cópia de um card, só no quadro.
 *
 * O 5W2H é copiado como *foto* (`{ ...card.row }`), não por referência à linha da
 * matriz. É o que garante que a cópia continue legível mesmo que a ação de
 * origem seja apagada do plano — e, junto com o id novo, é o que impede que o
 * quadro confunda a cópia com o card original.
 *
 * O plano de ação não é consultado nem alterado aqui, por desenho: a função
 * recebe o card e devolve outro card, e nada mais existe neste arquivo que
 * consiga escrever na matriz além de trocar o status de uma linha.
 */
export function criarCopiaDeCard(
  card: CardExecucao,
  ordem: number
): CardExecucao {
  const id = `${PREFIXO_DUPLICADO}${card.row.id}-${ordem}`;
  return {
    ...card,
    id,
    row: { ...card.row, id, title: `${card.row.title} (cópia)` },
    execucao: { ...card.execucao },
    duplicado: true,
  };
}

export const ExecucaoProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  // Só a leitura. `changeRowField` e `addRow` não são usados aqui de propósito.
  const { groups, moveRowToStatus } = usePlanoAcao();
  const [estado, setEstado] = useState<ExecucaoState>(ESTADO_VAZIO);
  const [loaded, setLoaded] = useState(!isSupabaseEnabled);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialized = useRef(false);

  // Carrega inicial do localStorage ou Supabase
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    if (!supabase) {
      setEstado(carregar());
      setLoaded(true);
      return;
    }
    const owner = getOwnerEmail();
    supabase!
      .from("user_state")
      .select("execucao")
      .eq("owner_email", owner)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!error && data?.execucao) {
          const dados: unknown = data.execucao;
          if (dados && typeof dados === "object") {
            const e = dados as Partial<ExecucaoState>;
            setEstado({
              dadosPorCard: e.dadosPorCard ?? {},
              duplicados: Array.isArray(e.duplicados) ? e.duplicados : [],
            });
          }
        } else {
          setEstado(carregar());
        }
        setLoaded(true);
      });
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(estado));
    } catch {
      // Modo privado / cota cheia
    }
    if (!supabase) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      const owner = getOwnerEmail();
      supabase!
        .from("user_state")
        .upsert(
          { owner_email: owner, execucao: estado, updated_at: new Date().toISOString() },
          { onConflict: "owner_email" }
        )
        .then(() => {});
    }, 800);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [estado, loaded]);

  /**
   * Cards da matriz. O `row` é a linha viva, por isso o card reflete a tabela
   * sem precisar de sincronização manual entre as duas telas.
   */
  const cardsDaMatriz = useMemo<CardExecucao[]>(
    () =>
      groups.flatMap((group: ActionPlanGroup, groupIndex: number) =>
        group.rows.map((row: ActionPlan5W2H) => ({
          id: `${group.id}:${row.id}`,
          groupId: group.id,
          groupName: group.name.trim() || `Plano de Ação ${groupIndex + 1}`,
          row,
          execucao:
            estado.dadosPorCard[`${group.id}:${row.id}`] ?? EXECUCAO_VAZIA,
          duplicado: false,
        }))
      ),
    [groups, estado.dadosPorCard]
  );

  /**
   * Descarta o acompanhamento das linhas que não existem mais. Sem isto, apagar
   * uma ação no plano deixaria o registro dela no `localStorage` para sempre — e
   * um id reaproveitado no futuro herdaria a execução de outro trabalho.
   */
  useEffect(() => {
    const validos = new Set(
      groups.flatMap((group: ActionPlanGroup) => group.rows.map((row: ActionPlan5W2H) => `${group.id}:${row.id}`))
    );
    setEstado(prev => {
      const orfaos = Object.keys(prev.dadosPorCard).filter(
        id => !validos.has(id)
      );
      if (orfaos.length === 0) return prev;
      const dadosPorCard = { ...prev.dadosPorCard };
      for (const id of orfaos) delete dadosPorCard[id];
      return { ...prev, dadosPorCard };
    });
  }, [groups]);

  const editarCard = useCallback(
    (cardId: string, campo: keyof DadosExecucao, valor: string | number) => {
      setEstado(prev => {
        const atual = prev.dadosPorCard[cardId] ?? EXECUCAO_VAZIA;
        const proximo: DadosExecucao = {
          ...atual,
          [campo]:
            campo === "progresso" ? normalizarProgresso(valor) : String(valor),
        };
        return {
          ...prev,
          dadosPorCard: { ...prev.dadosPorCard, [cardId]: proximo },
        };
      });
    },
    []
  );

  /**
   * Cria a cópia como card exclusivo do quadro. A linha do plano não é tocada em
   * nenhum ponto daqui — nem id, nem contagem, nem status. O que se copia é uma
   * *foto* do 5W2H, para o card continuar legível mesmo sem linha de origem.
   */
  const duplicarCard = useCallback((card: CardExecucao) => {
    setEstado(prev => ({
      ...prev,
      duplicados: [
        ...prev.duplicados,
        criarCopiaDeCard(card, prev.duplicados.length + 1),
      ],
    }));
  }, []);

  const removerDuplicado = useCallback((cardId: string) => {
    setEstado(prev => {
      const { [cardId]: removido, ...resto } = prev.dadosPorCard;
      void removido;
      return {
        duplicados: prev.duplicados.filter(card => card.id !== cardId),
        dadosPorCard: resto,
      };
    });
  }, []);

  /**
   * Duplicado tem status próprio, guardado aqui. Linha da matriz escreve no
   * `moveRowToStatus` do outro context — que é a única saída que a matriz tem.
   */
  const moverCard = useCallback(
    (cardId: string, status: ActionStatus) => {
      if (cardId.startsWith(PREFIXO_DUPLICADO)) {
        setEstado(prev => ({
          ...prev,
          duplicados: prev.duplicados.map(card =>
            card.id === cardId
              ? { ...card, row: { ...card.row, status } }
              : card
          ),
        }));
        return;
      }
      const [groupId, rowId] = cardId.split(":");
      moveRowToStatus(groupId, rowId, status);
    },
    [moveRowToStatus]
  );

  /**
   * Reescreve o 5W2H de uma cópia. `ehCardDuplicado` é o guard: se o id não tiver
   * o prefixo, a chamada é de um card de matriz e é ignorada, em vez de criar
   * uma terceira via de escrita no plano de ação.
   */
  const editarCopiaDuplicada = useCallback(
    (cardId: string, mudanca: Partial<Omit<ActionPlan5W2H, "id">>) => {
      if (!ehCardDuplicado(cardId)) return;
      setEstado(prev => ({
        ...prev,
        duplicados: prev.duplicados.map(card =>
          // O `id` é reescrito depois do spread porque o patch nunca deveria
          // trazê-lo, mas se trouxer não pode vencer a identidade do card.
          card.id === cardId
            ? { ...card, row: { ...card.row, ...mudanca, id: card.row.id } }
            : card
        ),
      }));
    },
    []
  );

  const contagemPorStatus = useCallback(
    (status: ActionStatus) =>
      cardsDaMatriz.filter(card => card.row.status === status).length +
      estado.duplicados.filter(card => card.row.status === status).length,
    [cardsDaMatriz, estado.duplicados]
  );

  const zerarExecucao = useCallback(() => {
    setEstado(ESTADO_VAZIO);
  }, []);

  const value = useMemo<ExecucaoContextType>(
    () => ({
      cardsDaMatriz,
      duplicados: estado.duplicados,
      todosOsCards: [...cardsDaMatriz, ...estado.duplicados],
      contagemPorStatus,
      editarCard,
      duplicarCard,
      removerDuplicado,
      moverCard,
      editarCopiaDuplicada,
      zerarExecucao,
    }),
    [
      cardsDaMatriz,
      estado.duplicados,
      contagemPorStatus,
      editarCard,
      duplicarCard,
      removerDuplicado,
      moverCard,
      editarCopiaDuplicada,
      zerarExecucao,
    ]
  );

  return (
    <ExecucaoContext.Provider value={value}>
      {children}
    </ExecucaoContext.Provider>
  );
};

export function useExecucao() {
  const context = useContext(ExecucaoContext);
  if (!context) {
    throw new Error("useExecucao must be used within an ExecucaoProvider");
  }
  return context;
}
