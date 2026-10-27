/**
 * Persistência do inventário no Supabase.
 *
 * Fonte da verdade para as três informações que a tela de Colaboradores e o
 * Plano de Inventário compartilham:
 *
 * - `public.colaboradores` — cadastro (nome, colaborador, função, turno,
 *   e-mail, código de alocação), uma linha por pessoa;
 * - `public.user_state.funcoes_inventario` — lista configurável de funções;
 * - `public.user_state.nomes_inventario` — ajustes manuais de nomes por turno.
 *
 * O `localStorage` continua sendo usado como cache: a tela abre com a última
 * cópia conhecida e, sem rede, as alterações ficam guardadas no navegador.
 * Quando o Supabase responde, o que existe só no cache é enviado uma vez —
 * é assim que o que foi cadastrado localmente antes desta versão sobe para o
 * banco sem trabalho manual.
 */

import type { FuncaoConfig } from "@shared/colaboradorFuncao";
import { funcoesPadrao } from "@shared/colaboradorFuncao";
import {
  atualizarColaborador,
  carregarColaboradores,
  criarColaborador,
  excluirColaborador,
  normalizarColaboradores,
  salvarCacheColaboradores,
  type Colaborador,
  type ColaboradorInput,
} from "@/lib/colaboradoresLocal";
import {
  carregarFuncoes,
  normalizarFuncoes,
  salvarFuncoes,
  temFuncoesSalvas,
} from "@/lib/funcoesLocal";
import {
  carregarOverrides,
  normalizarOverrides,
  salvarOverrides,
  temOverridesSalvos,
  type OverridesNomes,
} from "@/lib/nomesPlanoLocal";
import { getOwnerEmail, supabase } from "@/lib/supabase";

const COLUNAS_COLABORADOR =
  "id,nome,colaborador,funcao,turno,email,codigo_alocacao,created_at,updated_at";

export type OrigemInventario = "supabase" | "local";

export interface DadosInventario {
  colaboradores: Colaborador[];
  funcoes: FuncaoConfig[];
  overrides: OverridesNomes;
  /** Onde os dados foram lidos: banco ou apenas a cópia do navegador. */
  origem: OrigemInventario;
  /** Motivo quando `origem` é "local". */
  erro?: string;
}

export interface ResultadoColaboradores {
  itens: Colaborador[];
  sincronizado: boolean;
  erro?: string;
}

export interface ResultadoSincronizacao {
  sincronizado: boolean;
  erro?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Marca que o cache deste navegador já foi conciliado com o banco uma vez. */
const MIGRACAO_KEY = "smart-inventory-sync-colaboradores-v1";

function migracaoFeita(): boolean {
  try {
    return localStorage.getItem(MIGRACAO_KEY) === "1";
  } catch {
    return false;
  }
}

function marcarMigracao(): void {
  try {
    localStorage.setItem(MIGRACAO_KEY, "1");
  } catch {
    // Storage indisponível: a próxima carga tenta de novo.
  }
}

function ehUuid(valor: string): boolean {
  return UUID.test(valor);
}

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return !!valor && typeof valor === "object" && !Array.isArray(valor);
}

/** Lê todos os colaboradores do dono atual. `null` quando a leitura falha. */
async function listarRemotos(owner: string): Promise<Colaborador[] | null> {
  const db = supabase;
  if (!db) return null;

  const { data, error } = await db
    .from("colaboradores")
    .select(COLUNAS_COLABORADOR)
    .eq("owner_email", owner)
    .order("created_at", { ascending: false });

  if (error) return null;
  return normalizarColaboradores(data ?? []);
}

/**
 * Sobe para o banco o que só existe no cache do navegador.
 *
 * Duas situações justificam o envio, e só elas — para uma exclusão feita em
 * outro dispositivo não ser "ressuscitada" por um cache velho:
 *
 * 1. primeira carga desta versão: o cadastro que estava no `localStorage`
 *    (versão anterior, toda local) sobe de uma vez;
 * 2. registros criados aqui sem conexão, marcados com `pendente`.
 */
async function migrarCache(
  owner: string,
  remotos: Colaborador[]
): Promise<Colaborador[]> {
  const db = supabase;
  if (!db) return remotos;

  const primeiraCarga = !migracaoFeita();
  const ids = new Set(remotos.map(item => item.id));
  const faltantes = carregarColaboradores().filter(
    item => !ids.has(item.id) && (item.pendente === true || primeiraCarga)
  );

  if (faltantes.length === 0) {
    marcarMigracao();
    return remotos;
  }

  const payload = faltantes.map(item => ({
    ...(ehUuid(item.id) ? { id: item.id } : {}),
    nome: item.nome,
    colaborador: item.colaborador,
    funcao: item.funcao,
    turno: item.turno,
    email: item.email,
    codigo_alocacao: item.codigo_alocacao,
    owner_email: owner,
    created_at: item.created_at,
    updated_at: item.updated_at,
  }));

  const { error } = await db.from("colaboradores").insert(payload);
  if (error) return remotos;

  marcarMigracao();
  return (await listarRemotos(owner)) ?? remotos;
}

async function lerEstado(
  owner: string
): Promise<Record<string, unknown> | null> {
  const db = supabase;
  if (!db) return null;

  const { data, error } = await db
    .from("user_state")
    .select("funcoes_inventario,nomes_inventario")
    .eq("owner_email", owner)
    .maybeSingle();

  if (error || !ehObjeto(data)) return null;
  return data;
}

async function upsertEstado(
  parcial: Record<string, unknown>
): Promise<ResultadoSincronizacao> {
  const db = supabase;
  if (!db) {
    return {
      sincronizado: false,
      erro: "Supabase não configurado neste build.",
    };
  }

  const { error } = await db.from("user_state").upsert(
    {
      owner_email: getOwnerEmail(),
      ...parcial,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "owner_email" }
  );

  return error
    ? { sincronizado: false, erro: error.message }
    : { sincronizado: true };
}

/**
 * Carrega tudo o que as telas de inventário usam. Sempre devolve uma resposta
 * utilizável: se o banco falhar, cai no cache do navegador com `origem: local`.
 */
export async function carregarDadosInventario(): Promise<DadosInventario> {
  const cacheColaboradores = carregarColaboradores();
  const cacheFuncoes = carregarFuncoes();
  const cacheOverrides = carregarOverrides();

  const db = supabase;
  if (!db) {
    return {
      colaboradores: cacheColaboradores,
      funcoes: cacheFuncoes,
      overrides: cacheOverrides,
      origem: "local",
      erro: "Supabase não configurado neste build.",
    };
  }

  const owner = getOwnerEmail();
  const [remotos, estado] = await Promise.all([
    listarRemotos(owner),
    lerEstado(owner),
  ]);

  if (remotos === null) {
    return {
      colaboradores: cacheColaboradores,
      funcoes: cacheFuncoes,
      overrides: cacheOverrides,
      origem: "local",
      erro: "Não foi possível ler o Supabase.",
    };
  }

  const colaboradores = await migrarCache(owner, remotos);

  // Funções: banco → cache local → padrão. Nos dois últimos casos grava no
  // banco, para todos os dispositivos passarem a ver a mesma lista.
  const funcoesDoBanco = normalizarFuncoes(estado?.funcoes_inventario);
  let funcoes: FuncaoConfig[];
  let gravarFuncoes = false;
  if (funcoesDoBanco !== null) {
    funcoes = funcoesDoBanco;
  } else if (temFuncoesSalvas()) {
    funcoes = cacheFuncoes;
    gravarFuncoes = true;
  } else {
    funcoes = funcoesPadrao();
    gravarFuncoes = true;
  }

  // Ajustes de nomes: mesmo critério.
  const overridesDoBanco = ehObjeto(estado?.nomes_inventario)
    ? normalizarOverrides(estado?.nomes_inventario)
    : null;
  let overrides: OverridesNomes;
  let gravarOverrides = false;
  if (overridesDoBanco !== null) {
    overrides = overridesDoBanco;
  } else if (temOverridesSalvos()) {
    overrides = cacheOverrides;
    gravarOverrides = true;
  } else {
    overrides = {};
    gravarOverrides = true;
  }

  salvarCacheColaboradores(colaboradores);
  salvarFuncoes(funcoes);
  salvarOverrides(overrides);

  if (gravarFuncoes) await salvarFuncoesRemoto(funcoes);
  if (gravarOverrides) await salvarOverridesRemoto(overrides);

  return { colaboradores, funcoes, overrides, origem: "supabase" };
}

// ─── Escrita ───────────────────────────────────────────────────────────────

export async function criarColaboradorRemoto(
  input: ColaboradorInput
): Promise<ResultadoColaboradores> {
  const db = supabase;
  if (!db) {
    return {
      itens: criarColaborador(input),
      sincronizado: false,
      erro: "Supabase não configurado neste build.",
    };
  }

  const agora = new Date().toISOString();
  const { error } = await db.from("colaboradores").insert({
    nome: input.nome,
    colaborador: input.colaborador,
    funcao: input.funcao,
    turno: input.turno,
    email: input.email,
    codigo_alocacao: input.codigo_alocacao,
    owner_email: getOwnerEmail(),
    created_at: agora,
    updated_at: agora,
  });

  if (error) {
    return {
      itens: criarColaborador(input),
      sincronizado: false,
      erro: error.message,
    };
  }

  const itens = await listarRemotos(getOwnerEmail());
  if (!itens) {
    // A escrita deu certo; só a releitura falhou. Usa o cache para não duplicar.
    return { itens: carregarColaboradores(), sincronizado: true };
  }

  salvarCacheColaboradores(itens);
  return { itens, sincronizado: true };
}

export async function atualizarColaboradorRemoto(
  id: string,
  input: ColaboradorInput
): Promise<ResultadoColaboradores> {
  const db = supabase;
  if (!db) {
    return {
      itens: atualizarColaborador(id, input),
      sincronizado: false,
      erro: "Supabase não configurado neste build.",
    };
  }

  const { error } = await db
    .from("colaboradores")
    .update({
      nome: input.nome,
      colaborador: input.colaborador,
      funcao: input.funcao,
      turno: input.turno,
      email: input.email,
      codigo_alocacao: input.codigo_alocacao,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("owner_email", getOwnerEmail());

  if (error) {
    return {
      itens: atualizarColaborador(id, input),
      sincronizado: false,
      erro: error.message,
    };
  }

  const itens = await listarRemotos(getOwnerEmail());
  if (!itens) {
    // A escrita deu certo; só a releitura falhou. Usa o cache para não duplicar.
    return { itens: carregarColaboradores(), sincronizado: true };
  }

  salvarCacheColaboradores(itens);
  return { itens, sincronizado: true };
}

export async function excluirColaboradorRemoto(
  id: string
): Promise<ResultadoColaboradores> {
  const db = supabase;
  if (!db) {
    return {
      itens: excluirColaborador(id),
      sincronizado: false,
      erro: "Supabase não configurado neste build.",
    };
  }

  const { error } = await db
    .from("colaboradores")
    .delete()
    .eq("id", id)
    .eq("owner_email", getOwnerEmail());

  if (error) {
    return {
      itens: excluirColaborador(id),
      sincronizado: false,
      erro: error.message,
    };
  }

  const itens = await listarRemotos(getOwnerEmail());
  if (!itens) {
    // A escrita deu certo; só a releitura falhou. Usa o cache para não duplicar.
    return { itens: carregarColaboradores(), sincronizado: true };
  }

  salvarCacheColaboradores(itens);
  return { itens, sincronizado: true };
}

export async function salvarFuncoesRemoto(
  funcoes: FuncaoConfig[]
): Promise<ResultadoSincronizacao> {
  salvarFuncoes(funcoes);
  return upsertEstado({ funcoes_inventario: funcoes });
}

export async function salvarOverridesRemoto(
  overrides: OverridesNomes
): Promise<ResultadoSincronizacao> {
  salvarOverrides(overrides);
  return upsertEstado({ nomes_inventario: overrides });
}
