import { describe, expect, it } from "vitest";
import {
  CAMINHO_MEU_ACESSO,
  catalogoAcessos,
  matrizInicial,
  normalizaPermissoes,
  permissaoDe,
  perfisPermitidos,
} from "./permissions";

describe("matriz inicial do acesso particular", () => {
  it("congela os padrões do papel sem liberar perfis que ele não pode assumir", () => {
    const matriz = matrizInicial("usuario");
    const rota = "/gestao/turnos/plano-acao";

    expect(matriz.operador[rota]).toEqual({ ver: true, acessar: true });
    expect(matriz.gestor[rota]).toEqual({ ver: false, acessar: false });
    expect(perfisPermitidos("usuario")).toEqual(["operador"]);
  });

  it("mantém a visão do próprio acesso mesmo na matriz em branco", () => {
    const matriz = matrizInicial("gestor");
    for (const perfil of ["root", "gestor", "operador"] as const) {
      expect(matriz[perfil][CAMINHO_MEU_ACESSO]).toEqual({
        ver: true,
        acessar: true,
      });
    }
  });
});

describe("normalização da matriz salva", () => {
  it("preserva o que foi personalizado e força a tela de próprio acesso", () => {
    const normalizada = normalizaPermissoes({
      operador: { "/logs": { ver: true, acessar: true } },
      gestor: { "/logs": { ver: false, acessar: false } },
    });

    expect(normalizada.operador["/logs"]).toEqual({ ver: true, acessar: true });
    expect(normalizada.gestor["/logs"]).toEqual({ ver: false, acessar: false });
    expect(normalizada.operador[CAMINHO_MEU_ACESSO]).toEqual({
      ver: true,
      acessar: true,
    });
    expect(catalogoAcessos().map(item => item.path)).toContain(CAMINHO_MEU_ACESSO);
  });

  it("continua liberando caminho fora do catálogo", () => {
    expect(
      permissaoDe("operador", normalizaPermissoes(null), "/rota-nova")
    ).toEqual({ ver: true, acessar: true });
  });
});
