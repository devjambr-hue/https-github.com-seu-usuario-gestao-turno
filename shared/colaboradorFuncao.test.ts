import { describe, expect, it } from "vitest";
import {
  FUNCOES_PADRAO,
  funcaoDaLinhaPlano,
  funcaoDoColaborador,
  normalizarTurno,
  turnoBate,
  type FuncaoConfig,
} from "./colaboradorFuncao";

describe("funcaoDaLinhaPlano", () => {
  it("liga cada linha padrão do plano à função configurada", () => {
    expect(funcaoDaLinhaPlano("Team Leader (TL)", FUNCOES_PADRAO)?.id).toBe("tl");
    expect(
      funcaoDaLinhaPlano("Selecionadores (Pickers)", FUNCOES_PADRAO)?.id
    ).toBe("selecionador");
    expect(
      funcaoDaLinhaPlano("Conferentes de Inventário", FUNCOES_PADRAO)?.id
    ).toBe("conferente");
    expect(
      funcaoDaLinhaPlano("Auditores de Qualidade", FUNCOES_PADRAO)?.id
    ).toBe("auditor");
    expect(
      funcaoDaLinhaPlano("Operadores de Empilhadeira", FUNCOES_PADRAO)?.id
    ).toBe("empilhadeira");
  });

  it("respeita uma função criada pelo usuário", () => {
    const custom: FuncaoConfig[] = [
      { id: "x", nome: "Operador de Empilhadeira", termos: ["empilhadeira"] },
    ];
    expect(funcaoDaLinhaPlano("Operadores de Empilhadeira", custom)?.id).toBe(
      "x"
    );
  });

  it("não inventa vínculo para linha sem função configurada", () => {
    expect(funcaoDaLinhaPlano("Apoio Administrativo", FUNCOES_PADRAO)).toBe(
      null
    );
  });
});

describe("funcaoDoColaborador", () => {
  it("casa pelo nome exato, ignorando acento e caixa", () => {
    expect(funcaoDoColaborador("conferente", FUNCOES_PADRAO)?.id).toBe(
      "conferente"
    );
    expect(funcaoDoColaborador("AUDITOR", FUNCOES_PADRAO)?.id).toBe("auditor");
  });

  it("casa textos livres antigos pelas palavras-chave", () => {
    expect(funcaoDoColaborador("Conferente de inventário", FUNCOES_PADRAO)?.id).toBe(
      "conferente"
    );
    expect(funcaoDoColaborador("Líder de equipe", FUNCOES_PADRAO)?.id).toBe("tl");
    expect(funcaoDoColaborador("Empilhadeirista", FUNCOES_PADRAO)?.id).toBe(
      "empilhadeira"
    );
  });

  it('não confunde "tl" com pedaço de outra palavra', () => {
    expect(funcaoDoColaborador("Controle de qualidade", FUNCOES_PADRAO)).toBe(
      null
    );
  });

  it("devolve null para função vazia ou desconhecida", () => {
    expect(funcaoDoColaborador("", FUNCOES_PADRAO)).toBe(null);
    expect(funcaoDoColaborador("Outro", FUNCOES_PADRAO)).toBe(null);
  });
});

describe("turnoBate", () => {
  it("compara código, rótulo e texto livre do cadastro", () => {
    expect(turnoBate("turno-1", "Turno 1", "Turno 1")).toBe(true);
    expect(turnoBate("turno-2", "Turno 2", "turno 2")).toBe(true);
    expect(turnoBate("turno-2", "Turno 2", "2º turno")).toBe(true);
    expect(turnoBate("turno-1", "Turno 1", "Turno 3")).toBe(false);
    expect(turnoBate("turno-1", "Turno 1", "")).toBe(false);
  });

  it("normaliza o valor para comparação", () => {
    expect(normalizarTurno("Turno 1")).toBe("1");
    expect(normalizarTurno("turno-3")).toBe("3");
    expect(normalizarTurno("Noturno")).toBe("noturno");
  });
});
