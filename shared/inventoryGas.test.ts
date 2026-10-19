import { describe, expect, it } from "vitest";
import {
  buildDashboard,
  buildFacets,
  buildSearchText,
  filterRows,
  interpretSearch,
  isSinglePieceQuantity,
  mergeRows,
  normalizeSearch,
  numberValue,
  orderAbcValues,
  parseRecord,
  repairMojibake,
  toPublicRow,
  type ParsedInventoryRow,
} from "./inventoryGas";

function row(partial: Partial<ParsedInventoryRow> = {}): ParsedInventoryRow {
  const base: ParsedInventoryRow = {
    whs: "whs1",
    shopId: "1234",
    skuId: "111",
    skuName: "Cápsula de Café",
    sourceType: "",
    cbOption: "",
    abc: "A",
    onHand: 10,
    lock: 1,
    prePick: 0,
    available: 9,
    onRack: 9,
    availBlock: 10,
    uom: "EA",
    location: "A-01-02",
    locAbc: "A",
    locAdditionalAbc: "",
    zone: "Z1",
    pathway: "",
    pickupType: "",
    locationStatus: "Normal",
    category1: "Bebidas",
    category2: "Café",
    category3: "",
    category4: "",
    merchantId: "m1",
    searchText: "",
  };
  return { ...base, ...partial, searchText: buildSearchText({ ...base, ...partial }) };
}

describe("normalizeSearch", () => {
  it("remove acentos, minúsculas e ignora não-alfanuméricos", () => {
    expect(normalizeSearch("Cápsula De CAFÉ")).toBe("capsuladecafe");
  });
});

describe("repairMojibake", () => {
  it("reconstrói UTF-8 a partir de bytes latin-1", () => {
    expect(repairMojibake("CafÃ©")).toBe("Café");
    expect(repairMojibake("Ã§Ã£o")).toBe("ção");
  });
  it("devolve o texto quando não há mojibake", () => {
    expect(repairMojibake("Café")).toBe("Café");
  });
});

describe("numberValue", () => {
  it("aceita números", () => {
    expect(numberValue(42)).toBe(42);
    expect(numberValue("0")).toBe(0);
    expect(numberValue("")).toBe(0);
    expect(numberValue(null)).toBe(0);
    expect(numberValue(undefined)).toBe(0);
  });
  it("interpreta decimal com vírgula", () => {
    expect(numberValue("1.234,56")).toBe(1234.56);
    expect(numberValue("5.000,5")).toBe(5000.5);
    expect(numberValue("12,5")).toBe(12.5);
  });
  it("remove espaços e caracteres estranhos", () => {
    expect(numberValue(" 2.000,00 ")).toBe(2000);
    expect(numberValue("R$ 10,90")).toBe(10.9);
  });
});

describe("parseRecord", () => {
  it("extrai campos das variantes de cabeçalho da Shopee", () => {
    const parsed = parseRecord({
      "SKU ID": "18287813925_168824183307",
      "SKU Name": "CafÃ© Torrado",
      "On-hand Qty": "150",
      "Lock Quantity": "2",
      "Pre-pick Qty": "3",
      "Zone id": "Z10",
      "Location": "Z10-01-01",
      "SKU ABC Classification": "B",
      "(L1)Category Name": "Alimentos",
      "merchant_id": "9876",
      "Location Status": "Normal",
    });
    expect(parsed).not.toBeNull();
    expect(parsed?.skuId).toBe("18287813925_168824183307");
    expect(parsed?.skuName).toBe("Café Torrado");
    expect(parsed?.onHand).toBe(150);
    expect(parsed?.lock).toBe(2);
    expect(parsed?.prePick).toBe(3);
    expect(parsed?.available).toBe(145);
    expect(parsed?.zone).toBe("Z10");
    expect(parsed?.abc).toBe("B");
    expect(parsed?.category1).toBe("Alimentos");
    expect(parsed?.merchantId).toBe("9876");
    expect(parsed?.searchText).toContain("cafe");
    expect(parsed?.searchText).toContain("18287813925");
  });
  it("usa fallback de origem quando faltam colunas", () => {
    const parsed = parseRecord({
      skuId: "abc123",
      "Quantidade": "7",
      "Nome do Produto": "Mochila",
      "Category": "Acessórios",
    });
    expect(parsed?.onHand).toBe(7);
    expect(parsed?.available).toBe(7);
    expect(parsed?.locationStatus).toBe("Undefined");
    expect(parsed?.category1).toBe("Acessórios");
  });
  it("descarta linha sem SKU nem nome", () => {
    expect(parseRecord({ "On-hand Qty": "5" })).toBeNull();
  });
});

describe("mergeRows", () => {
  it("deduplica por skuId::location e deixa o novo vencer", () => {
    const prev = [row({ skuId: "1", location: "A-01" })];
    const incoming = [row({ skuId: "1", location: "A-01", onHand: 99 }), row({ skuId: "2", location: "B-01" })];
    const result = mergeRows(prev, incoming);
    expect(result.rows).toHaveLength(2);
    expect(result.addedRows).toBe(1);
    expect(result.duplicatesRemoved).toBe(1);
    const merged = result.rows.find(item => item.skuId === "1");
    expect(merged?.onHand).toBe(99);
  });
  it("trata skuId::location distintas como linhas separadas", () => {
    const prev = [row({ skuId: "1", location: "A-01" })];
    const incoming = [row({ skuId: "1", location: "A-02", onHand: 5 })];
    expect(mergeRows(prev, incoming).rows).toHaveLength(2);
  });
});

describe("filterRows", () => {
  const rows = [
    row({ skuId: "1001", skuName: "Cápsula de Café", abc: "A", zone: "Z1", onHand: 10, available: 10 }),
    row({ skuId: "1002", skuName: "Cafeteira Elétrica", abc: "B", zone: "Z2", onHand: 3, available: 3 }),
    row({ skuId: "1003", skuName: "Leite em Pó", abc: "A", zone: "Z1", onHand: 500, available: 490 }),
  ];
  it("filtra por abc e zona", () => {
    expect(filterRows(rows, { abc: "A", zone: "Todas" }).map(item => item.skuId)).toEqual(["1001", "1003"]);
    expect(filterRows(rows, { abc: "Todos", zone: "Z2" }).map(item => item.skuId)).toEqual(["1002"]);
  });
  it("filtra por SKU (token único e múltiplos)", () => {
    expect(filterRows(rows, { skuQuery: "1001" }).map(item => item.skuId)).toEqual(["1001"]);
    expect(filterRows(rows, { skuQuery: "1001, 1003" }).map(item => item.skuId)).toEqual(["1001", "1003"]);
  });
  it("trata query livre como SKU quando não há searchMode (paridade com o servidor)", () => {
    expect(filterRows(rows, { query: "1001" }).map(item => item.skuId)).toEqual(["1001"]);
    expect(filterRows(rows, { query: "1002" }).map(item => item.skuId)).toEqual(["1002"]);
  });
  it("filtra por nome sem sensibilidade a acentos", () => {
    expect(filterRows(rows, { nameQuery: "Capsula" }).map(item => item.skuId)).toEqual(["1001"]);
    expect(filterRows(rows, { nameQuery: "leite" }).map(item => item.skuId)).toEqual(["1003"]);
  });
  it("busca por nome olha somente a coluna skuName (não SKU nem local)", () => {
    // "1001" e "A-01-02" existem em searchText, mas não em skuName.
    expect(filterRows(rows, { nameQuery: "1001" })).toHaveLength(0);
    expect(filterRows(rows, { nameQuery: "A-01-02" })).toHaveLength(0);
    expect(filterRows(rows, { nameQuery: "Leite" }).map(item => item.skuId)).toEqual(["1003"]);
  });
  it("aplica maximumQuantity", () => {
    expect(filterRows(rows, { maximumQuantity: "10" }).map(item => item.skuId)).toEqual(["1001", "1002"]);
  });
  it("filtra peça única (estoque apenas em AV/D com 1-2 peças)", () => {
    const quantities = [
      row({ skuId: "2000", zone: "A2", onHand: 0 }),
      row({ skuId: "2001", zone: "AV", onHand: 1 }),
      row({ skuId: "2002", zone: "D", onHand: 2 }),
      row({ skuId: "2003", zone: "AV", onHand: 3 }),
    ];
    expect(filterRows(quantities, { singlePiece: true }).map(item => item.skuId)).toEqual(["2001", "2002"]);
    // Sem o filtro, todas as linhas continuam visíveis.
    expect(filterRows(quantities, {}).map(item => item.skuId)).toEqual(["2000", "2001", "2002", "2003"]);
    // O filtro é por linha: combina com o teto de quantidade.
    expect(filterRows(quantities, { singlePiece: true, maximumQuantity: "1" }).map(item => item.skuId)).toEqual(["2001"]);
  });
  it("isSinglePieceQuantity aceita somente 1 e 2", () => {
    expect(isSinglePieceQuantity(0)).toBe(false);
    expect(isSinglePieceQuantity(1)).toBe(true);
    expect(isSinglePieceQuantity(2)).toBe(true);
    expect(isSinglePieceQuantity(3)).toBe(false);
    expect(isSinglePieceQuantity(Number.NaN)).toBe(false);
  });
});

describe("buildDashboard", () => {
  const rows = [
    row({ skuId: "1", zone: "Z1", location: "Z1-01-01", onHand: 10, available: 10, abc: "A", category1: "Bebidas", locationStatus: "Normal" }),
    row({ skuId: "2", zone: "Z2", location: "Z2-01-01", onHand: 0, available: 0, abc: "C", category1: "Bebidas", locationStatus: "Avaria" }),
    row({ skuId: "3", skuName: "Cafeteira", zone: "Z1", location: "Z1-02-01", onHand: 5, available: 5, abc: "B", category1: "Eletro", locationStatus: "Normal" }),
  ];
  const dash = buildDashboard(rows, {});
  it("calcula métricas", () => {
    expect(dash.metrics).toEqual({ totalOnHand: 15, totalAvailable: 15, uniqueSkus: 3, locations: 3, atRisk: 1 });
  });
  it("agrega categorias, abc e zonas", () => {
    expect(dash.categories[0]).toEqual({ name: "Bebidas", value: 10 });
    expect(dash.abc.map(item => item.name)).toEqual(["A", "B", "C"]);
    expect(dash.zones[0]).toEqual({ name: "Z1", value: 15 });
  });
  it("catálogo de zonas vem da base inteira, sem duplicatas e ordenado", () => {
    expect(dash.zoneCatalog).toEqual(["Z1", "Z2"]);
  });
  it("devolve linhas públicas (sem searchText)", () => {
    expect(dash.rows.every(item => !Object.prototype.hasOwnProperty.call(item, "searchText"))).toBe(true);
  });
  it("respeita o filtro de zona no catálogo vs. tabela", () => {
    const filtered = buildDashboard(rows, { zone: "Z1" });
    expect(filtered.rows.map(item => item.skuId)).toEqual(["1", "3"]);
    expect(filtered.zoneCatalog).toEqual(["Z1", "Z2"]);
  });
});

describe("orderAbcValues", () => {
  it("ordena as classes conhecidas e joga as demais para o fim", () => {
    expect(orderAbcValues(["D", "A", "EXCLUDED", "T", "SA", "ZZ"])).toEqual([
      "A",
      "D",
      "SA",
      "T",
      "EXCLUDED",
      "ZZ",
    ]);
  });
  it("remove duplicatas e trata vazio como Undefined", () => {
    expect(orderAbcValues(["", "A", "A", "  "])).toEqual(["A", "Undefined"]);
  });
});

describe("buildFacets", () => {
  it("lista zonas e classes ABC presentes na base, sem duplicatas", () => {
    const facets = buildFacets([
      row({ zone: "A2", abc: "D" }),
      row({ zone: "MI", abc: "A" }),
      row({ zone: "A2", abc: "SA" }),
      row({ zone: "A2", abc: "A" }),
    ]);
    expect(facets.zones).toEqual(["A2", "MI"]);
    expect(facets.abc).toEqual(["A", "D", "SA"]);
  });
  it("ignora zonas vazias", () => {
    expect(buildFacets([row({ zone: "", abc: "B" })]).zones).toEqual([]);
  });
});

describe("interpretSearch", () => {
  const zones = ["Z1", "Z10", "Undefined"];
  it("detecta SKU numérico", () => {
    const result = interpretSearch("me mostra o sku 18287813925_168824183307", zones);
    expect(result.searchMode).toBe("sku");
    expect(result.searchText).toBe("18287813925_168824183307");
  });
  it("cai para busca por nome", () => {
    const result = interpretSearch("capsula de cafe", zones);
    expect(result.searchMode).toBe("name");
    expect(result.searchText).toContain("capsula");
  });
  it("detecta zona e abc citados", () => {
    const result = interpretSearch("itens da zona Z10 classificacao B", zones);
    expect(result.zone).toBe("Z10");
    expect(result.abc).toBe("B");
  });
});

describe("toPublicRow", () => {
  it("remove o campo interno searchText", () => {
    const publicRow = toPublicRow(row());
    expect(Object.prototype.hasOwnProperty.call(publicRow, "searchText")).toBe(false);
    expect(publicRow.skuId).toBe("111");
  });
});