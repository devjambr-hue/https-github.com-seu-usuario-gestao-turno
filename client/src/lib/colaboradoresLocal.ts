/**
 * Cadastro de colaboradores — cache LOCAL (localStorage).
 *
 * A fonte da verdade é a tabela `public.colaboradores` no Supabase (ver
 * `inventarioSupabase.ts`). Este módulo guarda uma cópia no navegador para a
 * tela abrir instantaneamente e para continuar funcionando sem rede. As
 * funções de escrita daqui só são usadas como fallback offline.
 */

export interface Colaborador {
  id: string;
  nome: string;
  colaborador: string;
  funcao: string;
  turno: string;
  email: string;
  codigo_alocacao: string;
  created_at: string;
  updated_at: string;
  /**
   * `true` quando o registro foi criado sem conexão e ainda precisa subir para
   * o Supabase. Nunca vem do banco.
   */
  pendente?: boolean;
}

export type ColaboradorInput = Omit<
  Colaborador,
  "id" | "created_at" | "updated_at"
>;

const STORAGE_KEY = "smart-inventory-colaboradores-v1";

function novoId(): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
      return crypto.randomUUID();
    }
  } catch {
    // fallback abaixo
  }
  return `col-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Normaliza o que veio do banco ou do cache para o formato da tela. */
export function normalizarColaboradores(valor: unknown): Colaborador[] {
  if (!Array.isArray(valor)) return [];
  return valor
    .filter(
      (item): item is Record<string, unknown> => !!item && typeof item === "object"
    )
    .map(item => ({
      id: typeof item.id === "string" && item.id ? item.id : novoId(),
      nome: typeof item.nome === "string" ? item.nome : "",
      colaborador: typeof item.colaborador === "string" ? item.colaborador : "",
      funcao: typeof item.funcao === "string" ? item.funcao : "",
      turno: typeof item.turno === "string" ? item.turno : "",
      email: typeof item.email === "string" ? item.email : "",
      codigo_alocacao:
        typeof item.codigo_alocacao === "string" ? item.codigo_alocacao : "",
      created_at:
        typeof item.created_at === "string"
          ? item.created_at
          : new Date().toISOString(),
      updated_at:
        typeof item.updated_at === "string"
          ? item.updated_at
          : new Date().toISOString(),
      ...(item.pendente === true ? { pendente: true } : {}),
    }))
    .filter(item => item.nome.trim() !== "");
}

export function carregarColaboradores(): Colaborador[] {
  try {
    const bruto = localStorage.getItem(STORAGE_KEY);
    if (!bruto) return [];
    return normalizarColaboradores(JSON.parse(bruto));
  } catch {
    return [];
  }
}

export function salvarCacheColaboradores(items: Colaborador[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignora falhas de quota/armazenamento indisponível.
  }
}

// ─── Fallback offline ───────────────────────────────────────────────────────
// Usado só quando o Supabase não responde, para a tela não perder o que a
// pessoa digitou enquanto está sem rede.

export function criarColaborador(input: ColaboradorInput): Colaborador[] {
  const agora = new Date().toISOString();
  const novo: Colaborador = {
    ...input,
    id: novoId(),
    created_at: agora,
    updated_at: agora,
    pendente: true,
  };
  const items = [novo, ...carregarColaboradores()];
  salvarCacheColaboradores(items);
  return items;
}

export function atualizarColaborador(
  id: string,
  input: ColaboradorInput
): Colaborador[] {
  const items = carregarColaboradores().map(item =>
    item.id === id
      ? { ...item, ...input, updated_at: new Date().toISOString() }
      : item
  );
  salvarCacheColaboradores(items);
  return items;
}

export function excluirColaborador(id: string): Colaborador[] {
  const items = carregarColaboradores().filter(item => item.id !== id);
  salvarCacheColaboradores(items);
  return items;
}
