/**
 * Lógica pura do inventário, compartilhada entre:
 * - o servidor Node (testes em `shared/inventoryGas.test.ts`); e
 * - o Apps Script (build vendored → `gas/InventoryGas.js`, exposto como o
 *   global `inventoryGas`).
 *
 * Nenhuma dependência externa: nem Node, nem Sheets, nem XLSX. A leitura de
 * planilha/arquivo fica no `Code.gs`; o que estiver aqui é 100% determinístico.
 */

export type InventoryRow = {
  whs: string;
  shopId: string;
  skuId: string;
  skuName: string;
  sourceType: string;
  cbOption: string;
  abc: string;
  onHand: number;
  lock: number;
  prePick: number;
  available: number;
  onRack: number;
  availBlock: number;
  uom: string;
  location: string;
  locAbc: string;
  locAdditionalAbc: string;
  zone: string;
  pathway: string;
  pickupType: string;
  locationStatus: string;
  category1: string;
  category2: string;
  category3: string;
  category4: string;
  merchantId: string;
  /**
   * Derivado (não vem da planilha): verdadeiro quando a linha é uma "peça
   * única AV/D" — SKU com estoque apenas nas zonas AV/D e 1-2 peças neste
   * endereço. Preenchido pelo servidor/GAS na resposta da busca.
   */
  singlePiece?: boolean;
};

/** `InventoryRow` + texto normalizado usado para busca por nome. */
export type ParsedInventoryRow = InventoryRow & { searchText: string };

/** Normaliza um texto para busca: sem acentos, minúsculo, só [a-z0-9]. */
export function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Reconstrói UTF-8 a partir de bytes latin-1, para desfazer mojibake típico de
 * exportações da Shopee ("CafÃ©" → "Café"). Não usa `Buffer` (indisponível no
 * Apps Script).
 */
export function repairMojibake(value: string): string {
  if (!/[ÃÂâð�]/.test(value)) return value;
  try {
    const bytes = new Uint8Array(value.length);
    for (let i = 0; i < value.length; i += 1) bytes[i] = value.charCodeAt(i) & 0xff;
    let out = "";
    for (let i = 0; i < bytes.length; ) {
      const b = bytes[i];
      if (b < 0x80) {
        out += String.fromCharCode(b);
        i += 1;
      } else if (b < 0xe0) {
        out += String.fromCharCode(((b & 0x1f) << 6) | ((bytes[i + 1] ?? 0) & 0x3f));
        i += 2;
      } else if (b < 0xf0) {
        out += String.fromCharCode(
          ((b & 0x0f) << 12) | (((bytes[i + 1] ?? 0) & 0x3f) << 6) | ((bytes[i + 2] ?? 0) & 0x3f)
        );
        i += 3;
      } else {
        i += 4;
      }
    }
    return out.includes("\uFFFD") ? value : out;
  } catch {
    return value;
  }
}

/** Converte qualquer valor vindo da planilha/arquivo em número (0 quando inválido). */
export function numberValue(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (value === null || value === undefined || value === "") return 0;
  const raw = String(value).trim().replace(/\s/g, "");
  const normalized =
    raw.includes(",") && raw.includes(".")
      ? raw.replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", ".")
      : raw.replace(",", ".");
  const parsed = Number(normalized.replace(/[^0-9.+-]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeHeader(value: string): string {
  return normalizeSearch(value);
}

/**
 * Procura a primeira coluna presente no registro entre os cabeçalhos candidatos
 * (ex.: ["On-hand Qty", "Quantidade"]) e devolve seu valor limpo.
 */
function cell(record: Record<string, unknown>, candidates: string[]): string {
  const candidateKeys = candidates.map(normalizeHeader);
  const sourceKey = Object.keys(record).find(
    key =>
      candidateKeys.includes(normalizeHeader(key)) && String(record[key] ?? "").trim() !== ""
  );
  return sourceKey ? repairMojibake(String(record[sourceKey] ?? "").trim()) : "";
}

export function buildSearchText(row: {
  skuName?: string;
  skuId?: string;
  location?: string;
  category1?: string;
  merchantId?: string;
}): string {
  return normalizeSearch(
    `${row.skuName ?? ""} ${row.skuId ?? ""} ${row.location ?? ""} ${row.category1 ?? ""} ${row.merchantId ?? ""}`
  );
}

/**
 * Converte um registro cru (objeto cabeçalho → valor) numa linha de inventário.
 * Espelha `parseInventoryFile` do servidor. Devolve `null` quando a linha não
 * tem SKU nem nome.
 */
export function parseRecord(record: Record<string, unknown>): ParsedInventoryRow | null {
  const onHand = numberValue(cell(record, ["On-hand Qty", "On hand Qty", "On-hand", "Quantidade", "Quantity", "Qty"]));
  const lock = numberValue(cell(record, ["Lock Quantity", "Lock Qty", "Lock"]));
  const prePick = numberValue(cell(record, ["Pre-pick Qty", "Pre Pick Qty", "Pre-pick"]));
  const available = Math.max(onHand - lock - prePick, 0);
  const onRack = numberValue(cell(record, ["On-rack Qty", "On Rack Qty"])) || available;
  const availBlock = numberValue(cell(record, ["Avail+Block", "Available + Block"])) || available + lock;
  const row: ParsedInventoryRow = {
    whs: cell(record, ["WHS"]),
    shopId: cell(record, ["Shop Id", "Shop ID"]),
    skuId: cell(record, ["SKU ID", "SKU"]),
    skuName: cell(record, ["SKU Name", "Product Name", "Nome do Produto", "Name"]),
    sourceType: cell(record, ["Source Type"]),
    cbOption: cell(record, ["CB Option"]),
    abc: cell(record, ["SKU ABC Classification", "ABC Classification"]) || "Undefined",
    onHand,
    lock,
    prePick,
    available,
    onRack,
    availBlock,
    uom: cell(record, ["UOM", "Unit"]),
    location: cell(record, ["Location", "Address"]),
    locAbc: cell(record, ["Location ABC Classification"]),
    locAdditionalAbc: cell(record, ["Location Additional-ABC Classification"]),
    zone: cell(record, ["Zone id", "Zone ID", "Zone"]) || "Undefined",
    pathway: cell(record, ["Pathway id", "Pathway ID"]),
    pickupType: cell(record, ["Pickup Type"]),
    locationStatus: cell(record, ["Location Status"]) || "Undefined",
    category1: cell(record, ["(L1)Category Name", "L1 Category Name", "Category"]) || "Uncategorized",
    category2: cell(record, ["(L2)Category Name", "L2 Category Name"]),
    category3: cell(record, ["(L3)Category Name", "L3 Category Name"]),
    category4: cell(record, ["(L4)Category Name", "L4 Category Name"]),
    merchantId: cell(record, ["merchant_id", "Merchant Id", "Merchant ID"]),
    searchText: "",
  };
  if (!row.skuId && !row.skuName) return null;
  row.searchText = buildSearchText(row);
  return row;
}

function mergeKey(row: { skuId: string; location?: string | null }): string {
  return `${row.skuId}::${row.location ?? ""}`;
}

/**
 * Mescla o arquivo novo por cima do estado anterior, usando `skuId::location`
 * como chave. Linhas do arquivo novo sempre vencem as antigas.
 */
export function mergeRows(
  previous: readonly ParsedInventoryRow[],
  incoming: readonly ParsedInventoryRow[]
): { rows: ParsedInventoryRow[]; addedRows: number; duplicatesRemoved: number } {
  const merged = new Map<string, ParsedInventoryRow>();
  previous.forEach(row => merged.set(mergeKey(row), row));
  incoming.forEach(row => merged.set(mergeKey(row), row));
  const rows = Array.from(merged.values());
  return {
    rows,
    addedRows: Math.max(rows.length - previous.length, 0),
    duplicatesRemoved: previous.length + incoming.length - rows.length,
  };
}

/**
 * "Peça única / até 2 peças": vale por LINHA de endereço (um SKU num endereço),
 * não pelo SKU inteiro. Quantidade 1 (peça única) ou 2.
 */
export const SINGLE_PIECE_MAX_QUANTITY = 2;

/** Verdadeiro quando a quantidade no endereço é 1 (peça única) ou até 2 peças. */
export function isSinglePieceQuantity(onHand: number): boolean {
  return (
    Number.isFinite(onHand) &&
    onHand >= 1 &&
    onHand <= SINGLE_PIECE_MAX_QUANTITY
  );
}

/** Zonas de "peça única": estoque guardado em unidade avulsa. */
export const SINGLE_PIECE_ZONES = ["AV", "D"] as const;

/** Verdadeiro quando a zona é uma zona de peça única (AV/D). */
export function isSinglePieceZone(zone: string | undefined | null): boolean {
  const value = (zone ?? "").trim().toUpperCase();
  return (SINGLE_PIECE_ZONES as readonly string[]).includes(value);
}

/**
 * SKUs cujo estoque está inteiramente nas zonas de peça única (AV/D), ou seja,
 * não têm nenhuma linha em outra zona. A peça única "de verdade" é esse SKU
 * quando a linha tem 1 ou 2 peças (`isSinglePieceRow`).
 */
export function selectSinglePieceSkuIds(
  rows: readonly { skuId: string; zone?: string | null }[]
): Set<string> {
  const onlySinglePieceZone = new Map<string, boolean>();
  rows.forEach(row => {
    const zoneOk = isSinglePieceZone(row.zone);
    const current = onlySinglePieceZone.get(row.skuId);
    if (current === undefined) onlySinglePieceZone.set(row.skuId, zoneOk);
    else if (!zoneOk) onlySinglePieceZone.set(row.skuId, false);
  });
  const result = new Set<string>();
  onlySinglePieceZone.forEach((only, skuId) => {
    if (only) result.add(skuId);
  });
  return result;
}

/** Verdadeiro quando a linha é uma peça única AV/D (SKU exclusivo de AV/D com 1-2 peças). */
export function isSinglePieceRow(
  row: { skuId: string; onHand: number },
  singlePieceSkuIds: ReadonlySet<string>
): boolean {
  return singlePieceSkuIds.has(row.skuId) && isSinglePieceQuantity(row.onHand);
}

export type InventoryFilters = {
  query?: string;
  searchMode?: "sku" | "name";
  abc?: string;
  zone?: string;
  skuQuery?: string;
  nameQuery?: string;
  maximumQuantity?: string;
  /** Restringe às peças únicas: SKU com estoque só em AV/D e 1-2 peças no endereço. */
  singlePiece?: boolean;
};

function includesFold(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle.toLowerCase());
}

/**
 * Filtra linhas aplicando os mesmos critérios do servidor: abc/zona exatos,
 * busca de SKU (tokens separados por vírgula), busca de nome normalizada
 * (acento/caixa insensíveis, contra nome e texto normalizado) e teto de on-hand.
 */
export function filterRows(
  rows: readonly ParsedInventoryRow[],
  filters: InventoryFilters
): ParsedInventoryRow[] {
  const abc = filters.abc ?? "";
  const zone = filters.zone ?? "";
  const activeQuery = (filters.query ?? "").trim();
  // O servidor resolve `input.searchMode ?? "sku"`; sem modo informado, a query
  // livre é tratada como código de SKU.
  const searchMode = filters.searchMode ?? "sku";
  const skuQueryText =
    (filters.skuQuery ?? "").trim() || (searchMode === "sku" ? activeQuery : "");
  const nameQueryText =
    (filters.nameQuery ?? "").trim() || (searchMode === "name" ? activeQuery : "");
  const skuTokens = skuQueryText
    .split(",")
    .map(token => token.trim())
    .filter(Boolean);
  const nameTokens = nameQueryText
    .split(",")
    .map(token => normalizeSearch(token))
    .filter(Boolean);
  const maximumQuantity = filters.maximumQuantity?.trim()
    ? Number(filters.maximumQuantity.replace(",", "."))
    : undefined;
  // Peça única AV/D: só vale se o SKU não tiver estoque em nenhuma outra zona.
  const singlePieceSkuIds = filters.singlePiece
    ? selectSinglePieceSkuIds(rows)
    : null;

  return rows.filter(row => {
    if (abc && abc !== "Todos" && row.abc !== abc) return false;
    if (zone && zone !== "Todas" && row.zone !== zone) return false;
    if (skuTokens.length === 1 && !includesFold(row.skuId, skuTokens[0])) return false;
    if (skuTokens.length > 1 && !skuTokens.some(token => includesFold(row.skuId, token))) return false;
    // O MySQL casa `LIKE '%token%'` de forma insensível a acentos; no GAS
    // replicamos normalizando o nome antes de comparar com o token normalizado.
    // A busca por nome (campo B2) considera apenas a coluna `skuName`; o
    // `searchText` (nome + SKU + local + categoria + merchant) fica de fora.
    const nameHits = (row: ParsedInventoryRow, token: string) =>
      normalizeSearch(row.skuName).includes(token);
    if (nameTokens.length === 1 && !nameHits(row, nameTokens[0])) return false;
    if (nameTokens.length > 1 && !nameTokens.some(token => nameHits(row, token))) return false;
    if (
      maximumQuantity !== undefined &&
      Number.isFinite(maximumQuantity) &&
      row.onHand > maximumQuantity
    ) {
      return false;
    }
    // Peça única AV/D: SKU com estoque apenas em AV/D e 1-2 peças no endereço.
    if (singlePieceSkuIds && !singlePieceSkuIds.has(row.skuId)) {
      return false;
    }
    if (filters.singlePiece && !isSinglePieceQuantity(row.onHand)) {
      return false;
    }
    return true;
  });
}

/**
 * Ordem de exibição das classes ABC conhecidas. A base real da Shopee usa
 * também "SA" e "T" além de A/B/C/D; o que não estiver nesta lista entra
 * depois, em ordem alfabética.
 */
const ABC_ORDER = ["A", "B", "C", "D", "SA", "T", "EXCLUDED", "Undefined"];

/** Ordena valores de classe ABC sem repetir (A, B, C, D, SA, T, EXCLUDED, ...). */
export function orderAbcValues(values: readonly string[]): string[] {
  const unique = new Set<string>();
  values.forEach(value => {
    unique.add((value ?? "").trim() || "Undefined");
  });
  return Array.from(unique).sort((a, b) => {
    const indexA = ABC_ORDER.indexOf(a);
    const indexB = ABC_ORDER.indexOf(b);
    if (indexA !== -1 || indexB !== -1) {
      return (
        (indexA === -1 ? ABC_ORDER.length : indexA) -
        (indexB === -1 ? ABC_ORDER.length : indexB)
      );
    }
    return a.localeCompare(b);
  });
}

export type InventoryFacets = {
  /** Endereços/zonas presentes na base (coluna "Zone id"). */
  zones: string[];
  /** Classes ABC presentes na base (coluna "SKU ABC Classification"). */
  abc: string[];
};

/**
 * Catálogo de valores presente na base inteira, usado para montar as opções
 * dos filtros de Curva ABC e Endereço sem depender do dashboard (que fica
 * desligado na tela SKU HUNTER).
 */
export function buildFacets(
  rows: readonly { zone?: string; abc?: string }[]
): InventoryFacets {
  const zoneSet = new Set<string>();
  const abcValues: string[] = [];
  rows.forEach(row => {
    const zone = (row.zone ?? "").trim();
    if (zone) zoneSet.add(zone);
    abcValues.push(row.abc ?? "Undefined");
  });
  return {
    zones: Array.from(zoneSet).sort(),
    abc: orderAbcValues(abcValues),
  };
}

/** Remove o campo interno `searchText` na resposta para o cliente. */
export function toPublicRow(row: ParsedInventoryRow): InventoryRow {
  return {
    whs: row.whs,
    shopId: row.shopId,
    skuId: row.skuId,
    skuName: row.skuName,
    sourceType: row.sourceType,
    cbOption: row.cbOption,
    abc: row.abc,
    onHand: row.onHand,
    lock: row.lock,
    prePick: row.prePick,
    available: row.available,
    onRack: row.onRack,
    availBlock: row.availBlock,
    uom: row.uom,
    location: row.location,
    locAbc: row.locAbc,
    locAdditionalAbc: row.locAdditionalAbc,
    zone: row.zone,
    pathway: row.pathway,
    pickupType: row.pickupType,
    locationStatus: row.locationStatus,
    category1: row.category1,
    category2: row.category2,
    category3: row.category3,
    category4: row.category4,
    merchantId: row.merchantId,
  };
}

export type DashboardMetrics = {
  totalOnHand: number;
  totalAvailable: number;
  uniqueSkus: number;
  locations: number;
  atRisk: number;
};

export type DashboardResult = {
  metrics: DashboardMetrics;
  categories: Array<{ name: string; value: number }>;
  abc: Array<{ name: string; value: number }>;
  zones: Array<{ name: string; value: number }>;
  zoneCatalog: string[];
  rows: InventoryRow[];
};

function sumBy(rows: readonly ParsedInventoryRow[], pick: (row: ParsedInventoryRow) => string, value: (row: ParsedInventoryRow) => number) {
  const map = new Map<string, number>();
  rows.forEach(row => {
    const key = pick(row);
    map.set(key, (map.get(key) ?? 0) + value(row));
  });
  return Array.from(map.entries());
}

/**
 * Agrega o dashboard com a mesma semântica do servidor: métricas sobre as
 * linhas filtradas, categorias (top 6 por disponível), abc, zonas (top 7 por
 * on-hand), catálogo de zonas sobre a base inteira e até 2000 linhas da tabela.
 */
export function buildDashboard(
  allRows: readonly ParsedInventoryRow[],
  filters: InventoryFilters
): DashboardResult {
  const filtered = filterRows(allRows, filters);

  let totalOnHand = 0;
  let totalAvailable = 0;
  let atRisk = 0;
  const skus = new Set<string>();
  const locations = new Set<string>();
  filtered.forEach(row => {
    totalOnHand += row.onHand;
    totalAvailable += row.available;
    skus.add(row.skuId);
    locations.add(row.location);
    if (row.available === 0 || row.locationStatus !== "Normal") atRisk += 1;
  });

  const categories = sumBy(filtered, r => r.category1, r => r.available)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, value]) => ({ name, value }));
  const abc = sumBy(filtered, r => r.abc, r => r.available)
    .sort((a, b) => b[1] - a[1])
    .map(([name, value]) => ({ name, value }));
  const zones = sumBy(allRows.length ? filtered : [], r => r.zone, r => r.onHand)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 7)
    .map(([name, value]) => ({ name, value }));

  const zoneSet = new Set<string>();
  allRows.forEach(row => {
    if (row.zone) zoneSet.add(row.zone);
  });
  const zoneCatalog = Array.from(zoneSet).sort();

  return {
    metrics: {
      totalOnHand,
      totalAvailable,
      uniqueSkus: skus.size,
      locations: locations.size,
      atRisk,
    },
    categories,
    abc,
    zones,
    zoneCatalog,
    rows: filtered.slice(0, 2000).map(toPublicRow),
  };
}

export type InterpretedSearch = {
  searchText: string;
  searchMode: "sku" | "name";
  zone: string;
  abc: string;
  explanation: string;
};

/**
 * Interpreta uma consulta em linguagem natural sem LLM (o Apps Script não tem
 * a chave de IA). Heurística: procura zona/classificação ABC citadas, detecta
 * SKU numérico e cai para busca por nome.
 */
export function interpretSearch(query: string, zones: readonly string[]): InterpretedSearch {
  const raw = query.trim();
  const lower = raw.toLowerCase();
  let zone = "";
  // Zonas maiores primeiro: "Z10" deve vencer de "Z1" quando ambas aparecem no texto.
  const candidatosOrdenados = [...zones].sort((a, b) => b.trim().length - a.trim().length);
  for (const candidate of candidatosOrdenados) {
    const name = candidate.trim();
    if (!name || name === "Undefined") continue;
    if (lower.includes(name.toLowerCase())) {
      zone = name;
      break;
    }
  }
  const abcMatch = raw.match(/\b([A-D])\b/i);
  const abc = abcMatch ? abcMatch[1].toUpperCase() : "";

  const skuMatch = raw.match(/\d{5,}(?:_\d+)*/);
  if (skuMatch) {
    const searchText = skuMatch[0];
    return {
      searchText,
      searchMode: "sku",
      zone,
      abc,
      explanation: `Busca por código SKU ${searchText}${zone ? ` na zona ${zone}` : ""}.`,
    };
  }

  const phrase = raw
    .replace(/\b(por|de|na|no|para|busque|quero|mostre|da|do|das|dos|com|o|a|os|as|me)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const searchText = phrase.slice(0, 120);
  return {
    searchText,
    searchMode: "name",
    zone,
    abc,
    explanation: `Busca por nome do SKU${searchText ? `: ${searchText}` : ""}${zone ? ` na zona ${zone}` : ""}.`,
  };
}