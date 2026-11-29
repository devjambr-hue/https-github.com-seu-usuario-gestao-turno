import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { VERSAO_APP } from "./versao";

describe("versão exibida no rodapé", () => {
  it("não pode divergir da versão publicada no package.json", () => {
    const pkg = JSON.parse(
      readFileSync(path.resolve(process.cwd(), "package.json"), "utf8")
    ) as { version: string };
    expect(VERSAO_APP).toBe(pkg.version);
  });
});
