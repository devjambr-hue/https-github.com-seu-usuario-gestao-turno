/**
 * Configuração das funções do inventário — persistência LOCAL (localStorage).
 *
 * É esta lista que alimenta o seletor de Função no cadastro de colaboradores e
 * o vínculo com as linhas do Plano de Inventário. O usuário pode criar, editar
 * e remover funções sem mexer no código.
 */

import { funcoesPadrao, type FuncaoConfig } from "@shared/colaboradorFuncao";

const STORAGE_KEY = "smart-inventory-funcoes-v1";

export function novoIdFuncao(): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
      return crypto.randomUUID();
    }
  } catch {
    // fallback abaixo
  }
  return `fun-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function normaliza(valor: unknown): FuncaoConfig[] | null {
  if (!Array.isArray(valor)) return null;
  return valor
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .map(item => ({
      id: typeof item.id === "string" && item.id ? item.id : novoIdFuncao(),
      nome: typeof item.nome === "string" ? item.nome.trim() : "",
      termos: Array.isArray(item.termos)
        ? item.termos.filter((t): t is string => typeof t === "string").map(t => t.trim()).filter(Boolean)
        : [],
    }))
    .filter(item => item.nome !== "");
}

/**
 * Lista configurada. Sem nada salvo (primeiro acesso) devolve o padrão; se o
 * usuário salvou uma lista vazia, ela é respeitada — quem apaga tudo quis ficar
 * sem funções.
 */
export function carregarFuncoes(): FuncaoConfig[] {
  try {
    const bruto = localStorage.getItem(STORAGE_KEY);
    if (bruto === null) return funcoesPadrao();
    return normaliza(JSON.parse(bruto)) ?? funcoesPadrao();
  } catch {
    return funcoesPadrao();
  }
}

export function salvarFuncoes(funcoes: FuncaoConfig[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(funcoes));
  } catch {
    // Ignora falhas de quota/armazenamento indisponível.
  }
}

/** Volta à lista padrão e apaga a configuração salva. */
export function restaurarFuncoesPadrao(): FuncaoConfig[] {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignora armazenamento indisponível.
  }
  return funcoesPadrao();
}
