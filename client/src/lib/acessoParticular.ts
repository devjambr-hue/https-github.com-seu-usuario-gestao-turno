import { supabase } from "@/lib/supabase";
import type { Papel, Perfil, Permissoes } from "@shared/permissions";

/** Root é fixo no banco; a tela só pode conceder gestor ou usuário. */
export type PapelLiberavel = Exclude<Papel, "root">;

/** E-mail liberado pelo root fora do domínio padrão. */
export type EmailLiberado = {
  email: string;
  papel: Papel;
  liberado_por: string | null;
  created_at: string;
};

type RespostaRpc = { ok?: boolean; erro?: string; email?: string; papel?: string };

const PAPEIS: readonly Papel[] = ["root", "gestor", "usuario"];

function papelSeguro(valor: unknown): Papel {
  return PAPEIS.find(p => p === valor) ?? "usuario";
}

/**
 * A liberação passa pelas RPCs porque a tabela não aceita INSERT/DELETE do
 * cliente e as linhas podem estar fora do domínio liberado no RLS. A tela
 * envia a matriz inicial: a trigger cria a linha em branco e a RPC grava a
 * cópia, que passa a viver só neste e-mail.
 */
export async function adicionarEmailParticular(input: {
  email: string;
  papel: PapelLiberavel;
  liberadoPor: string;
  permissoes?: Permissoes;
  perfis?: Perfil[];
}): Promise<{ ok: boolean; erro?: string }> {
  const db = supabase;
  if (!db) return { ok: false, erro: "Supabase não configurado neste build." };
  const { data, error } = await db.rpc("james_adicionar_email", {
    p_email: input.email,
    p_papel: input.papel,
    p_liberado_por: input.liberadoPor,
    p_permissoes: input.permissoes ?? null,
    p_perfis: input.perfis ?? null,
  });
  if (error) return { ok: false, erro: error.message };
  const r = (data ?? {}) as RespostaRpc;
  if (r.ok !== true) return { ok: false, erro: r.erro ?? "Falha ao liberar o e-mail." };
  return { ok: true };
}

export async function removerEmailParticular(
  email: string
): Promise<{ ok: boolean; erro?: string }> {
  const db = supabase;
  if (!db) return { ok: false, erro: "Supabase não configurado neste build." };
  const { error } = await db.rpc("james_remover_email", { p_email: email });
  if (error) return { ok: false, erro: error.message };
  return { ok: true };
}

export async function listarEmailsParticulares(): Promise<{
  itens: EmailLiberado[];
  erro?: string;
}> {
  const db = supabase;
  if (!db) return { itens: [], erro: "Supabase não configurado neste build." };
  const { data, error } = await db.rpc("james_listar_emails_liberados");
  if (error) return { itens: [], erro: error.message };
  if (!Array.isArray(data)) return { itens: [] };
  return {
    itens: data.filter(item => item && typeof item.email === "string").map(item => ({
      email: String(item.email),
      papel: papelSeguro(item.papel),
      liberado_por: typeof item.liberado_por === "string" ? item.liberado_por : null,
      created_at: typeof item.created_at === "string" ? item.created_at : "",
    })),
  };
}

/** Papel gravado para o e-mail; `null` quando não está liberado. */
export async function papelLiberado(email: string): Promise<Papel | null> {
  const db = supabase;
  if (!db || !email.trim()) return null;
  const { data, error } = await db.rpc("james_papel_liberado", { p_email: email });
  if (error || typeof data !== "string") return null;
  return PAPEIS.find(p => p === data) ?? null;
}
