/**
 * Ajustes manuais na lista de nomes do quadro de headcount — cache LOCAL.
 *
 * Os nomes que vêm do cadastro de colaboradores continuam sendo a base. Aqui
 * ficam apenas as diferenças que o usuário aplica no Plano de Inventário:
 * nomes que ele acrescentou e nomes do cadastro que ele preferiu esconder
 * naquele turno. Guardar só a diferença mantém a lista viva: se alguém entrar
 * ou sair do cadastro, o plano acompanha sem perder os ajustes manuais.
 *
 * A fonte da verdade é a coluna `nomes_inventario` de `public.user_state`
 * (ver `inventarioSupabase.ts`); este módulo guarda a cópia do navegador.
 */

import { normalizarTexto } from "@shared/colaboradorFuncao";

export interface OverrideNomes {
  adicionados: string[];
  removidos: string[];
}

/** turno (code) → linha do quadro (id) → diferenças. */
export type OverridesNomes = Record<string, Record<string, OverrideNomes>>;

const STORAGE_KEY = "smart-inventory-nomes-plano-v1";

/** Normaliza o JSON vindo do banco/cache; `{}` quando o formato não serve. */
export function normalizarOverrides(valor: unknown): OverridesNomes {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return {};

  const resultado: OverridesNomes = {};
  for (const [turno, porLinha] of Object.entries(
    valor as Record<string, unknown>
  )) {
    if (!porLinha || typeof porLinha !== "object" || Array.isArray(porLinha)) {
      continue;
    }
    const linhas: Record<string, OverrideNomes> = {};
    for (const [linhaId, override] of Object.entries(
      porLinha as Record<string, unknown>
    )) {
      if (!override || typeof override !== "object") continue;
      const brutoOverride = override as Record<string, unknown>;
      const lista = (chave: string): string[] =>
        Array.isArray(brutoOverride[chave])
          ? (brutoOverride[chave] as unknown[])
              .filter((item): item is string => typeof item === "string")
              .map(item => item.trim())
              .filter(Boolean)
          : [];
      const adicionados = lista("adicionados");
      const removidos = lista("removidos");
      if (adicionados.length || removidos.length) {
        linhas[linhaId] = { adicionados, removidos };
      }
    }
    if (Object.keys(linhas).length) resultado[turno] = linhas;
  }
  return resultado;
}

/** `true` quando já existe ajuste salvo neste navegador. */
export function temOverridesSalvos(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

export function carregarOverrides(): OverridesNomes {
  try {
    const bruto = localStorage.getItem(STORAGE_KEY);
    if (!bruto) return {};
    return normalizarOverrides(JSON.parse(bruto));
  } catch {
    return {};
  }
}

export function salvarOverrides(overrides: OverridesNomes): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // Ignora falhas de quota/armazenamento indisponível.
  }
}

/** Lista exibida = nomes do cadastro, menos os escondidos, mais os manuais. */
export function aplicarOverrides(
  derivados: readonly string[],
  override?: OverrideNomes
): string[] {
  const removidos = new Set((override?.removidos ?? []).map(normalizarTexto));
  const base = derivados.filter(nome => !removidos.has(normalizarTexto(nome)));

  const vistos = new Set(base.map(normalizarTexto));
  const extras: string[] = [];
  for (const nome of override?.adicionados ?? []) {
    const chave = normalizarTexto(nome);
    if (!chave || vistos.has(chave)) continue;
    vistos.add(chave);
    extras.push(nome);
  }

  return [...base, ...extras];
}

/**
 * Diferença entre a lista do cadastro e a lista que o usuário deixou na tela.
 * Renomear um nome do cadastro vira "remove o antigo, adiciona o novo".
 */
export function calcularOverride(
  derivados: readonly string[],
  listaAtual: readonly string[]
): OverrideNomes {
  const atual = new Set(listaAtual.map(normalizarTexto));
  const doCadastro = new Set(derivados.map(normalizarTexto));

  const adicionados = listaAtual.filter(
    nome => !doCadastro.has(normalizarTexto(nome))
  );
  const removidos = derivados.filter(
    nome => !atual.has(normalizarTexto(nome))
  );

  return { adicionados, removidos };
}
