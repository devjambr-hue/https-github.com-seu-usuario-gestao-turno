import { describe, expect, it } from "vitest";
import { MAX_BOTOES, gradeRemotaValida, normalizarLista } from "./homeGrade";

const botao = (extra: Record<string, unknown> = {}) => ({
  nome: "Botão A",
  link: "https://example.com",
  cor: "#ee4d2d",
  alarme: true,
  alarmeHorario: "08:30",
  alarmeDias: [1, 2, 3, 4, 5],
  alarmeDisparadoEm: "",
  checklist: true,
  checklistItens: [{ texto: "Conferir", feito: false }],
  trilha: true,
  trilhaItens: [
    { titulo: "PDF", feito: true, tipo: "pdf", url: "https://a.b/c.pdf" },
  ],
  ...extra,
});

describe("normalizarLista (grade salva no Supabase)", () => {
  it("accepts o payload jsonb gravado pelo app sem perder campos", () => {
    const r = normalizarLista([botao()]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      nome: "Botão A",
      link: "https://example.com",
      alarmeHorario: "08:30",
      trilhaItens: [
        { titulo: "PDF", feito: true, tipo: "pdf", url: "https://a.b/c.pdf" },
      ],
    });
  });

  it("descarta itens inválidos e limita a 120 botões", () => {
    expect(normalizarLista([null, 42, botao({ nome: "" })])).toHaveLength(1);
    const lista = normalizarLista(
      Array.from({ length: MAX_BOTOES + 5 }, () => botao())
    );
    expect(lista).toHaveLength(MAX_BOTOES);
  });

  it("migra trilha legada { texto, feito }", () => {
    const r = normalizarLista([
      botao({ trilhaItens: [{ texto: "Passo antigo", feito: true }] }),
    ]);
    expect(r[0].trilhaItens[0]).toEqual({
      titulo: "Passo antigo",
      feito: true,
      tipo: "texto",
      url: "",
    });
  });
});

describe("gradeRemotaValida", () => {
  it("não troca a grade local por uma tabela vazia", () => {
    expect(gradeRemotaValida([])).toBeNull();
    expect(gradeRemotaValida(null)).toBeNull();
    expect(gradeRemotaValida({ botoes: [botao()] })).toBeNull();
  });

  it("devolve a lista quando o banco tem grade válida", () => {
    expect(gradeRemotaValida([botao()])).toHaveLength(1);
  });
});
