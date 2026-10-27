/**
 * Chave de API do JAMES.
 *
 * A chave (`jam_…`) substitui o e-mail na porta de entrada e também serve
 * para chamadas HTTP. O banco guarda apenas o hash SHA-256 — a chave em si
 * existe só com quem a recebeu, nunca no código nem no bundle.
 *
 * Quem valida é o Postgres (`public.james_validar_chave`), via RPC do
 * Supabase. Assim o navegador não precisa de privilégio nenhum: a função é
 * `security definer` e devolve somente o e-mail do dono quando o hash bate.
 */

import { supabase } from "@/lib/supabase";

/** Nome do parâmetro aceito na URL (`?chave=jam_…`). */
export const CHAVE_PARAM = "chave";

/** Formato das chaves emitidas: `jam_` + 48 caracteres hexadecimais. */
const FORMATO_CHAVE = /^jam_[0-9a-f]{32,}$/i;

export interface ResultadoChave {
  valido: boolean;
  /** E-mail do dono da chave, quando válida. */
  email?: string;
  /** Nome dado à chave na criação. */
  nome?: string;
  escopo?: string;
  erro?: string;
}

/** `true` quando o texto tem cara de chave (e não de e-mail). */
export function pareceChave(valor: string): boolean {
  return FORMATO_CHAVE.test(valor.trim());
}

/** Lê `?chave=jam_…` (ou `?k=jam_…`) da barra de endereços. */
export function lerChaveDaUrl(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const bruta = params.get(CHAVE_PARAM) ?? params.get("k");
    if (!bruta) return null;
    const chave = bruta.trim();
    return pareceChave(chave) ? chave : null;
  } catch {
    return null;
  }
}

/** Remove a chave da barra de endereços para não ficar no histórico. */
export function limparChaveDaUrl(): void {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(CHAVE_PARAM) && !url.searchParams.has("k")) return;
    url.searchParams.delete(CHAVE_PARAM);
    url.searchParams.delete("k");
    const destino = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, "", destino);
  } catch {
    // Sem `history` (ambiente de teste): a URL fica como está.
  }
}

/**
 * Confere a chave no banco. Devolve `valido: false` com motivo quando o
 * Supabase não está configurado, a rede falha ou a chave foi revogada.
 */
export async function validarChaveApi(chave: string): Promise<ResultadoChave> {
  const valor = chave.trim();
  if (!pareceChave(valor)) {
    return { valido: false, erro: "Formato de chave inválido." };
  }

  const db = supabase;
  if (!db) {
    return {
      valido: false,
      erro: "Supabase não configurado neste build.",
    };
  }

  const { data, error } = await db.rpc("james_validar_chave", { chave: valor });

  if (error) {
    return { valido: false, erro: error.message };
  }

  const resposta =
    data && typeof data === "object"
      ? (data as Record<string, unknown>)
      : {};

  if (resposta.valido !== true) {
    return { valido: false, erro: "Chave inválida ou revogada." };
  }

  const email =
    typeof resposta.email === "string" ? resposta.email.trim().toLowerCase() : "";

  if (!email) {
    return { valido: false, erro: "Chave sem e-mail de dono cadastrado." };
  }

  return {
    valido: true,
    email,
    nome: typeof resposta.nome === "string" ? resposta.nome : undefined,
    escopo: typeof resposta.escopo === "string" ? resposta.escopo : undefined,
  };
}
