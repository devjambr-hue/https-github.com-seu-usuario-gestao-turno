/**
 * Modelo da grade de botões do Controle de Turno (Home).
 *
 * Fica em `shared/` para ser usado pela Home e pelos testes: o formato precisa
 * ser idêntico no navegador e no banco (jsonb em `public.home_grade.botoes`).
 */

export const MAX_BOTOES = 120;

export interface ChecklistItem {
  texto: string;
  feito: boolean;
}

export interface TrilhaItem {
  titulo: string;
  feito: boolean;
  tipo: "texto" | "link" | "pdf";
  url: string;
}

export interface BotaoGrade {
  nome: string;
  link: string;
  cor: string;
  alarme: boolean;
  alarmeHorario: string;
  alarmeDias: number[];
  alarmeDisparadoEm: string;
  checklist: boolean;
  checklistItens: ChecklistItem[];
  trilha: boolean;
  trilhaItens: TrilhaItem[];
}

/** Normaliza qualquer lista vinda do storage/arquivo/banco para o formato atual. */
export function normalizarLista(dados: unknown): BotaoGrade[] {
  if (!Array.isArray(dados)) return [];
  return dados
    // Teto também usado pela UI: limita o jsonb salvo e evita que um modelo
    // importado grande demais trave a edição da grade.
    .slice(0, MAX_BOTOES)
    .map((item, i) => {
      if (!item || typeof item !== "object") return null;
      return {
        nome:
          typeof item.nome === "string" && item.nome.trim()
            ? item.nome.trim().slice(0, 40)
            : `Botão ${i + 1}`,
        link:
          typeof item.link === "string" ? item.link.trim().slice(0, 500) : "",
        cor: typeof item.cor === "string" ? item.cor.trim().slice(0, 20) : "",
        alarme: item.alarme === true,
        alarmeHorario:
          typeof item.alarmeHorario === "string" &&
          /^\d{2}:\d{2}$/.test(item.alarmeHorario.trim())
            ? item.alarmeHorario.trim()
            : "",
        alarmeDias: Array.isArray(item.alarmeDias)
          ? item.alarmeDias
              .map((d: unknown) => Number(d))
              .filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6)
          : [0, 1, 2, 3, 4, 5, 6],
        alarmeDisparadoEm:
          typeof item.alarmeDisparadoEm === "string"
            ? item.alarmeDisparadoEm.trim().slice(0, 10)
            : "",
        checklist: item.checklist === true,
        checklistItens: Array.isArray(item.checklistItens)
          ? item.checklistItens
              .filter(
                (x: unknown): x is Record<string, unknown> =>
                  !!x && typeof x === "object"
              )
              .map((x: Record<string, unknown>) => ({
                texto:
                  typeof x.texto === "string" ? x.texto.trim().slice(0, 80) : "",
                feito: x.feito === true,
              }))
              .filter((x: ChecklistItem) => x.texto !== "")
          : [],
        trilha: item.trilha === true,
        trilhaItens: Array.isArray(item.trilhaItens)
          ? item.trilhaItens
              .filter(
                (x: unknown): x is Record<string, unknown> =>
                  !!x && typeof x === "object"
              )
              .map((x: Record<string, unknown>): TrilhaItem => {
                // Itens de trilha antigos guardavam o rótulo em `texto`.
                const titulo =
                  typeof x.titulo === "string"
                    ? x.titulo.trim().slice(0, 120)
                    : typeof x.texto === "string"
                      ? x.texto.trim().slice(0, 120)
                      : "";
                const tipo: TrilhaItem["tipo"] =
                  x.tipo === "link" || x.tipo === "pdf" ? x.tipo : "texto";
                const url =
                  typeof x.url === "string" ? x.url.trim().slice(0, 500) : "";
                return { titulo, feito: x.feito === true, tipo, url };
              })
              .filter((x: TrilhaItem) => x.titulo !== "" || x.url !== "")
          : [],
      } satisfies BotaoGrade;
    })
    .filter((x): x is BotaoGrade => x !== null);
}

/**
 * Só substitui a grade local quando o banco devolve pelo menos um botão válido —
 * uma tabela vazia ou leitura falha nunca apaga a grade que já está no navegador.
 */
export function gradeRemotaValida(dados: unknown): BotaoGrade[] | null {
  const lista = normalizarLista(dados);
  return lista.length ? lista : null;
}
