import { supabase } from "@/lib/supabase";

export type StatusSolicitacao = "pendente" | "aprovado" | "recusado";

export interface SolicitacaoAcesso {
  id: string;
  email: string;
  nome: string | null;
  motivo: string | null;
  status: StatusSolicitacao;
  decidido_por: string | null;
  decidido_em: string | null;
  observacao: string | null;
  created_at: string;
}

// O select vem do PostgREST e pode trazer registros de uma versão antiga do
// schema; status desconhecido cai como "pendente" e linha sem id/e-mail sai.
function normalizar(rows: unknown): SolicitacaoAcesso[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .map(r => ({
      id: typeof r.id === "string" ? r.id : "",
      email: typeof r.email === "string" ? r.email : "",
      nome: typeof r.nome === "string" ? r.nome : null,
      motivo: typeof r.motivo === "string" ? r.motivo : null,
      status:
        (r.status === "aprovado" || r.status === "recusado" ? r.status : "pendente") as StatusSolicitacao,
      decidido_por: typeof r.decidido_por === "string" ? r.decidido_por : null,
      decidido_em: typeof r.decidido_em === "string" ? r.decidido_em : null,
      observacao: typeof r.observacao === "string" ? r.observacao : null,
      created_at:
        typeof r.created_at === "string" ? r.created_at : new Date().toISOString(),
    }))
    .filter(r => r.id && r.email);
}

export async function solicitarAcesso(input: {
  email: string;
  nome?: string;
  motivo?: string;
}): Promise<{ ok: boolean; erro?: string }> {
  const db = supabase;
  if (!db) return { ok: false, erro: "Supabase não configurado neste build." };
  // Normaliza igual à checagem de liberação, senão a aprovação do root não bate
  // com o e-mail consultado no login; 254 é o teto RFC para e-mail.
  const email = input.email.trim().toLowerCase().slice(0, 254);
  if (!email) return { ok: false, erro: "Informe um e-mail." };
  const nome = input.nome?.trim().slice(0, 120) || null;
  const motivo = input.motivo?.trim().slice(0, 500) || null;
  // A porta de entrada só registra a intenção; quem decide é o root, e a
  // aprovação também insere em emails_liberados (ver aprovarSolicitacao).
  const { error } = await db.from("solicitacoes_acesso").insert({
    email,
    nome,
    motivo,
    status: "pendente",
  });
  if (error) return { ok: false, erro: error.message };
  return { ok: true };
}

export async function listarSolicitacoesAcesso(): Promise<{
  itens: SolicitacaoAcesso[];
  erro?: string;
}> {
  const db = supabase;
  if (!db) return { itens: [], erro: "Supabase não configurado neste build." };
  const { data, error } = await db
    .from("solicitacoes_acesso")
    .select(
      "id,email,nome,motivo,status,decidido_por,decidido_em,observacao,created_at"
    )
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) return { itens: [], erro: error.message };
  return { itens: normalizar(data ?? []) };
}

/**
 * A liberação é só uma permissão em `emails_liberados`: não existe SSO/OAuth
 * aqui, então aprovar um e-mail não prova que a caixa realmente existe.
 * Qualquer falha conta como "não liberado" para não abrir acesso por acidente.
 */
export async function verificarEmailLiberado(email: string): Promise<boolean> {
  const db = supabase;
  if (!db) return false;
  const valor = email.trim().toLowerCase();
  if (!valor) return false;
  const { data, error } = await db.rpc("james_email_liberado", {
    p_email: valor,
  });
  if (error) return false;
  return data === true;
}

export async function aprovarSolicitacao(
  id: string,
  decididoPor: string,
  observacao?: string
): Promise<{ ok: boolean; erro?: string; email?: string }> {
  const db = supabase;
  if (!db) return { ok: false, erro: "Supabase não configurado neste build." };
  // Vai pela RPC porque marcar a solicitação e liberar o e-mail em
  // emails_liberados precisam andar juntos; feito do cliente, uma falha no
  // meio deixaria as duas tabelas divergentes.
  const { data, error } = await db.rpc("james_aprovar_solicitacao", {
    p_id: id,
    p_decidido_por: decididoPor,
    p_observacao: observacao?.trim() || null,
  });
  if (error) return { ok: false, erro: error.message };
  const r = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  if (r.ok !== true) return { ok: false, erro: typeof r.erro === "string" ? r.erro : "Falha ao aprovar." };
  return { ok: true, email: typeof r.email === "string" ? r.email : undefined };
}

export async function recusarSolicitacao(
  id: string,
  decididoPor: string,
  observacao?: string
): Promise<{ ok: boolean; erro?: string }> {
  const db = supabase;
  if (!db) return { ok: false, erro: "Supabase não configurado neste build." };
  const { data, error } = await db.rpc("james_recusar_solicitacao", {
    p_id: id,
    p_decidido_por: decididoPor,
    p_observacao: observacao?.trim() || null,
  });
  if (error) return { ok: false, erro: error.message };
  const r = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  if (r.ok !== true) return { ok: false, erro: typeof r.erro === "string" ? r.erro : "Falha ao recusar." };
  return { ok: true };
}
