/**
 * Persistência da grade de botões da Home no Supabase.
 *
 * A grade deixa de viver só no localStorage: há uma única linha global em
 * `public.home_grade` (`id = 'principal'`). Toda alteração é enviada ao banco,
 * e a leitura no carregamento substitui o estado local — assim o controle de
 * turno sobrevive a limpar cache, trocar navegador ou reinstalar o app.
 */

import { supabase } from "@/lib/supabase";
import { gradeRemotaValida, type BotaoGrade } from "@shared/homeGrade";

export const GRADE_ID = "principal";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export interface LeituraGrade {
  ok: boolean;
  /** null = banco sem grade válida (não deve apagar a grade local). */
  lista: BotaoGrade[] | null;
  atualizadoEm: string | null;
  erro: string | null;
}

export interface EscritaGrade {
  ok: boolean;
  /** Timestamp enviado ao banco; usado como referência para detectar mudanças. */
  atualizadoEm: string | null;
  erro: string | null;
}

function mensagem(erro: unknown): string {
  return erro instanceof Error ? erro.message : String(erro);
}

/** Lê a grade global. Erro de rede devolve `ok:false` e mantém a grade local. */
export async function carregarGradeRemota(): Promise<LeituraGrade> {
  if (!supabase) {
    return { ok: false, lista: null, atualizadoEm: null, erro: "Supabase desativado" };
  }
  try {
    const { data, error } = await supabase
      .from("home_grade")
      .select("botoes, updated_at")
      .eq("id", GRADE_ID)
      .maybeSingle();
    if (error) return { ok: false, lista: null, atualizadoEm: null, erro: error.message };

    const registro = data as { botoes?: unknown; updated_at?: unknown } | null;
    return {
      ok: true,
      lista: gradeRemotaValida(registro?.botoes),
      atualizadoEm:
        typeof registro?.updated_at === "string" ? registro.updated_at : null,
      erro: null,
    };
  } catch (erro) {
    return { ok: false, lista: null, atualizadoEm: null, erro: mensagem(erro) };
  }
}

/** Grava a grade global (uma linha). `atualizadoEm` é o relógio do cliente. */
export async function salvarGradeRemota(
  lista: BotaoGrade[],
  atualizadoPor: string
): Promise<EscritaGrade> {
  const atualizadoEm = new Date().toISOString();
  if (!supabase) {
    return { ok: false, atualizadoEm, erro: "Supabase desativado" };
  }
  try {
    const { error } = await supabase.from("home_grade").upsert(
      {
        id: GRADE_ID,
        botoes: lista,
        updated_at: atualizadoEm,
        updated_by: atualizadoPor,
      },
      { onConflict: "id" }
    );
    if (error) return { ok: false, atualizadoEm, erro: error.message };
    return { ok: true, atualizadoEm, erro: null };
  } catch (erro) {
    return { ok: false, atualizadoEm, erro: mensagem(erro) };
  }
}

/**
 * Último recurso ao fechar/recarregar a aba: `fetch` com `keepalive` sobrevive
 * ao unload, onde o cliente do Supabase pode ser cancelado pelo navegador.
 */
export function descarregarGradeRemota(lista: BotaoGrade[], atualizadoPor: string): void {
  if (!url || !anonKey) return;
  const corpo = JSON.stringify({
    id: GRADE_ID,
    botoes: lista,
    updated_at: new Date().toISOString(),
    updated_by: atualizadoPor,
  });
  try {
    void fetch(`${url}/rest/v1/home_grade?on_conflict=id`, {
      method: "POST",
      keepalive: true,
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: corpo,
    });
  } catch {
    // Sem rede: o localStorage já guardou a última versão.
  }
}
