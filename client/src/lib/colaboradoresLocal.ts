/**
 * Cadastro de colaboradores — persistência LOCAL (localStorage).
 *
 * Este módulo substitui o acesso ao Supabase apenas para o cadastro de
 * colaboradores: os dados ficam no navegador do usuário, sem rede e sem
 * banco externo. A chave é versionada para permitir migrações futuras.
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

function normaliza(valor: unknown): Colaborador[] {
  if (!Array.isArray(valor)) return [];
  return valor
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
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
    }))
    .filter(item => item.nome.trim() !== "");
}

export function carregarColaboradores(): Colaborador[] {
  try {
    const bruto = localStorage.getItem(STORAGE_KEY);
    if (!bruto) return [];
    return normaliza(JSON.parse(bruto));
  } catch {
    return [];
  }
}

function persistir(items: Colaborador[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignora falhas de quota/armazenamento indisponível.
  }
}

export function criarColaborador(input: ColaboradorInput): Colaborador[] {
  const agora = new Date().toISOString();
  const novo: Colaborador = {
    ...input,
    id: novoId(),
    created_at: agora,
    updated_at: agora,
  };
  const items = [novo, ...carregarColaboradores()];
  persistir(items);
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
  persistir(items);
  return items;
}

export function excluirColaborador(id: string): Colaborador[] {
  const items = carregarColaboradores().filter(item => item.id !== id);
  persistir(items);
  return items;
}
