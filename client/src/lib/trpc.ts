/**
 * VERSÃO SOMENTE FRONT-END — MOCK DE DADOS (Gestão de Turno)
 * ---------------------------------------------------------------------------
 * Este arquivo substitui o cliente tRPC real (`createTRPCReact<AppRouter>()`)
 * por um mock que devolve os MESMOS formatos de resposta do backend
 * (`server/shifts.ts` e `server/platform.ts`), porém com a escala padrão de
 * turnos em memória. Nenhuma requisição de rede é feita.
 *
 * Mantidas as assinaturas de uso (`trpc.x.y.useQuery`, `trpc.useUtils`,
 * `trpc.createClient` e `trpc.Provider`) para que `main.tsx`,
 * `PlanoInventario.tsx`, `PassagemTurno.tsx` e `AccessContext.tsx` rodem
 * sem alteração.
 */
import { configPadrao } from "@shared/permissions";
import { defaultShifts } from "@shared/headcount";
import { createElement, Fragment, type ReactElement, type ReactNode } from "react";

/** Um turno com id — mesmo formato de `ShiftRecord` (`server/shifts.ts`). */
type ShiftRecord = {
  id: number;
  code: string;
  label: string;
  startTime: string;
  endTime: string;
};

type ShiftListResult = {
  shifts: ShiftRecord[];
  /** `false` = escala padrão em memória (sem banco), igual ao backend sem DB. */
  persisted: boolean;
};

/** Escala de demonstração — a mesma `defaultShifts` usada pelo app. */
const SHIFTS_DATA: ShiftListResult = {
  shifts: defaultShifts.map((shift, index) => ({ ...shift, id: index })),
  persisted: false,
};

/** Configuração de acesso padrão (estável, igual à `configPadrao()` do app). */
const ACCESS_CONFIG = { config: configPadrao(), persisted: false };

/** Resultado genérico de query — membros que o app consome. */
function query<T>(data: T) {
  return {
    data,
    error: null,
    isError: false,
    isPending: false,
    isLoading: false,
    isFetching: false,
    isSuccess: true,
    status: "success" as const,
    refetch: async () => ({ data }),
  };
}

/** Resultado genérico de mutation — `mutate` opcional cobre chamadas sem input. */
function mutation<TIn, TOut>(fn: (input: TIn) => TOut | Promise<TOut>) {
  const run = async (input?: TIn) => fn(input as TIn);
  return {
    mutate: (input?: TIn) => {
      void run(input);
    },
    mutateAsync: run,
    isPending: false,
    isSuccess: false,
    isError: false,
    error: null,
    data: undefined as TOut | undefined,
    reset: () => {},
  };
}

const noOp = () => {};

/** Provider falso: apenas repassa os filhos (não há cliente tRPC real). */
const MockProvider = (props: {
  client?: unknown;
  queryClient?: unknown;
  children?: ReactNode;
}): ReactElement => createElement(Fragment, null, props.children);

export const trpc = {
  Provider: MockProvider,

  /** Cliente falso — nada é enviado pela rede. */
  createClient: (_config?: unknown) => ({ mock: true }),

  useUtils: () => ({
    shifts: { list: { invalidate: noOp } },
  }),

  shifts: {
    list: { useQuery: (_input?: unknown, _options?: unknown) => query(SHIFTS_DATA) },
    // Mantido por paridade com o backend; não é chamado nas telas de leitura.
    updateTimes: {
      useMutation: (_options?: unknown) =>
        mutation<
          { code: string; startTime: string; endTime: string },
          ShiftRecord
        >(input => ({
          id: SHIFTS_DATA.shifts.find(s => s.code === input?.code)?.id ?? 0,
          code: input?.code ?? "",
          label:
            SHIFTS_DATA.shifts.find(s => s.code === input?.code)?.label ??
            "Turno",
          startTime: input?.startTime ?? "00:00",
          endTime: input?.endTime ?? "00:00",
        })),
    },
  },

  platform: {
    getConfig: {
      useQuery: (_input?: unknown, _options?: unknown) => query(ACCESS_CONFIG),
    },
  },
};
