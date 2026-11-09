/**
 * Logs de uso da aplicação de gestão.
 *
 * Cada entrada é um fato já acontecido: quem entrou, de que forma, que tela
 * abriu e o que criou/editou/excluiu. A tabela é **somente inserção e
 * leitura** — não existe update nem delete no cliente, então o histórico não
 * pode ser reescrito pelo app.
 *
 * O registro nunca atrapalha a tela: se o Supabase falhar, a ação do usuário
 * segue normalmente e o log é perdido em silêncio (é telemetria, não
 * transação).
 */

import { getOwnerEmail, supabase } from "@/lib/supabase";

/** Eventos que o app registra. Texto livre no banco, união fechada aqui. */
export const EVENTOS = [
  "login_email",
  "login_chave",
  "saida",
  "navegacao",
  "colaborador_criado",
  "colaborador_editado",
  "colaborador_excluido",
  "funcao_adicionada",
  "funcao_atualizada",
  "funcao_removida",
  "funcoes_restauradas",
] as const;

export type EventoLog = (typeof EVENTOS)[number];

/** Rótulo humano de cada evento, usado na tela e nos filtros. */
export const ROTULO_EVENTO: Record<string, string> = {
  login_email: "Entrou com e-mail",
  login_chave: "Entrou com chave",
  saida: "Saiu",
  navegacao: "Abriu tela",
  colaborador_criado: "Criou colaborador",
  colaborador_editado: "Editou colaborador",
  colaborador_excluido: "Excluiu colaborador",
  funcao_adicionada: "Criou função",
  funcao_atualizada: "Editou função",
  funcao_removida: "Removeu função",
  funcoes_restauradas: "Restaurou funções padrão",
};

/** Famílias usadas só para colorir a etiqueta na tela. */
export type FamiliaEvento = "entrada" | "saida" | "navegacao" | "alteracao";

export function familiaDoEvento(evento: string): FamiliaEvento {
  if (evento === "login_email" || evento === "login_chave") return "entrada";
  if (evento === "saida") return "saida";
  if (evento === "navegacao") return "navegacao";
  return "alteracao";
}

export interface RegistroLog {
  id: string;
  email: string;
  evento: string;
  rota: string | null;
  detalhe: string | null;
  created_at: string;
}

const COLUNAS = "id,email,evento,rota,detalhe,created_at";

/** Caminho atual, sem query string. */
export function rotaAtual(): string {
  try {
    return window.location.pathname || "/";
  } catch {
    return "/";
  }
}

function normalizar(valor: unknown): RegistroLog[] {
  if (!Array.isArray(valor)) return [];
  return valor
    .filter(
      (item): item is Record<string, unknown> =>
        !!item && typeof item === "object"
    )
    .map(item => ({
      id: typeof item.id === "string" ? item.id : "",
      email: typeof item.email === "string" ? item.email : "",
      evento: typeof item.evento === "string" ? item.evento : "",
      rota: typeof item.rota === "string" ? item.rota : null,
      detalhe: typeof item.detalhe === "string" ? item.detalhe : null,
      created_at:
        typeof item.created_at === "string"
          ? item.created_at
          : new Date().toISOString(),
    }))
    .filter(item => item.id !== "");
}

export interface OpcoesLog {
  /** Quem fez a ação. Sem isso, cai no dono dos dados. */
  email?: string;
  rota?: string;
  detalhe?: string;
}

/**
 * Grava um evento. Devolve `false` quando não foi possível gravar, mas o
 * chamador pode ignorar: o log é acessório e nunca deve bloquear a ação.
 */
export async function registrarLog(
  evento: EventoLog,
  opcoes: OpcoesLog = {}
): Promise<boolean> {
  const db = supabase;
  if (!db) return false;

  const email = (opcoes.email ?? getOwnerEmail()).trim().toLowerCase();
  if (!email) return false;

  try {
    const { error } = await db.from("logs_usuarios").insert({
      email,
      evento,
      rota: (opcoes.rota ?? rotaAtual()).slice(0, 300),
      detalhe: opcoes.detalhe?.trim().slice(0, 500) || null,
      user_agent:
        typeof navigator !== "undefined"
          ? navigator.userAgent.slice(0, 300)
          : null,
    });
    return !error;
  } catch {
    return false;
  }
}

export interface FiltroLogs {
  limite?: number;
  email?: string;
  evento?: string;
  /** ISO de corte: só entradas a partir desta data. */
  desde?: string;
  /** Texto livre em e-mail, rota ou detalhe. */
  busca?: string;
}

export interface ResultadoLogs {
  itens: RegistroLog[];
  total: number;
  erro?: string;
}

/** Remove do texto o que quebraria o filtro `or` do PostgREST. */
function limparBusca(texto: string): string {
  return texto.replace(/[,()%*]/g, " ").trim().slice(0, 80);
}

/**
 * Lê o histórico, do mais recente para o mais antigo. O teto padrão é 300
 * linhas — a tela não é um arquivo, é uma janela de acompanhamento.
 */
export async function carregarLogs(
  filtro: FiltroLogs = {}
): Promise<ResultadoLogs> {
  const db = supabase;
  if (!db) {
    return { itens: [], total: 0, erro: "Supabase não configurado neste build." };
  }

  const limite = Math.min(Math.max(filtro.limite ?? 300, 1), 1000);
  let consulta = db
    .from("logs_usuarios")
    .select(COLUNAS, { count: "exact" })
    .order("created_at", { ascending: false })
    .limit(limite);

  if (filtro.email) consulta = consulta.eq("email", filtro.email.toLowerCase());
  if (filtro.evento) consulta = consulta.eq("evento", filtro.evento);
  if (filtro.desde) consulta = consulta.gte("created_at", filtro.desde);

  const busca = limparBusca(filtro.busca ?? "");
  if (busca) {
    const termo = `%${busca}%`;
    consulta = consulta.or(
      `email.ilike.${termo},rota.ilike.${termo},detalhe.ilike.${termo}`
    );
  }

  const { data, error, count } = await consulta;

  if (error) {
    return { itens: [], total: 0, erro: error.message };
  }

  return {
    itens: normalizar(data ?? []),
    total: count ?? (data?.length ?? 0),
  };
}

/** E-mails distintos que já apareceram no log (para o filtro de usuário). */
export async function listarUsuariosDoLog(): Promise<string[]> {
  const db = supabase;
  if (!db) return [];

  const { data, error } = await db
    .from("logs_usuarios")
    .select("email")
    .order("created_at", { ascending: false })
    .limit(1000);

  if (error || !data) return [];

  const unicos = new Set<string>();
  for (const linha of data as Array<{ email?: unknown }>) {
    if (typeof linha.email === "string" && linha.email) {
      unicos.add(linha.email.toLowerCase());
    }
  }
  return Array.from(unicos).sort();
}

/** Data/hora curta em pt-BR, fuso local do navegador. */
export function formatarDataHora(iso: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
