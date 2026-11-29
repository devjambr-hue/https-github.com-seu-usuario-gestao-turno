import type { InventoryRow } from "@shared/inventoryGas";

// Adaptador de google.script.run: nesta versão isolada não há endpoint GAS.
// Os nomes chamados abaixo são funções expostas pelo script da planilha.
declare global {
  interface Window {
    google?: {
      script?: {
        run: {
          withSuccessHandler<T>(handler: (res: T) => void): any;
          withFailureHandler(handler: (err: any) => void): any;
          [key: string]: (...args: any[]) => any;
        };
      };
    };
  }
}

function callGas<T>(func: string, ...args: any[]): Promise<T> {
  return new Promise((resolve, reject) => {
    const g = window.google?.script;
    if (!g) {
      reject(new Error("google.script.run não está disponível"));
      return;
    }
    // Os dois `with*Handler` devolvem o próprio `run`, por isso o encadeamento
    // termina na função chamada pelo nome.
    g.run
      .withSuccessHandler((res: T) => resolve(res))
      .withFailureHandler((err: any) => {
        reject(err?.message || err || "Erro desconhecido");
      })
      [func](...args);
  });
}

// === Shapes espelhando os retornos do servidor (`server/inventory.ts`/`server/shifts.ts`),
// === com `uploadedAt` como string ISO porque o Apps Script não serializa Date.

export type GasImportMeta = {
  id: number;
  fileName: string;
  rowCount: number;
  fileSize: number;
  uploadedAt: string;
};

export type GasLatestImport = GasImportMeta & { status: string };

export type GasSearchResult = {
  rows: InventoryRow[];
  total: number;
  totalSkus: number;
  import: GasImportMeta | null;
};

export type GasDashboard = {
  import: GasImportMeta;
  metrics: {
    totalOnHand: number;
    totalAvailable: number;
    uniqueSkus: number;
    locations: number;
    atRisk: number;
  };
  categories: Array<{ name: string; value: number }>;
  abc: Array<{ name: string; value: number }>;
  zones: Array<{ name: string; value: number }>;
  zoneCatalog: string[];
  rows: InventoryRow[];
} | null;

export type GasFacets = {
  zones: string[];
  abc: string[];
};

export type GasUploadInput = {
  fileName: string;
  mimeType: string;
  fileSize: number;
  data: string;
};

export type GasUploadResult = {
  importId: number;
  fileName: string;
  rowCount: number;
  addedRows: number;
  duplicatesRemoved: number;
  fileSize: number;
  status: string;
};

export type GasClearResult = {
  deletedRows: number;
  deletedImports: number;
};

export type GasInterpretedSearch = {
  searchText: string;
  searchMode: "sku" | "name";
  zone: string;
  abc: string;
  explanation: string;
};

export type GasShift = {
  id: number;
  code: string;
  label: string;
  startTime: string;
  endTime: string;
};

export type GasShiftsList = {
  shifts: GasShift[];
  persisted: boolean;
};

export const gas = {
  platform: {
    getConfig: () => callGas<any>("platform_getConfig"),
    saveConfig: (json: any) => callGas<any>("platform_saveConfig", json),
  },
  shifts: {
    list: () => callGas<GasShiftsList>("shifts_list"),
    updateTimes: (input: { code: string; startTime: string; endTime: string }) =>
      callGas<GasShift>("shifts_updateTimes", input),
  },
  inventory: {
    latest: () => callGas<GasLatestImport | null>("inventory_latest"),
    search: (input: {
      query: string;
      abc?: string;
      zone?: string;
      limit?: number;
      searchMode?: "sku" | "name";
      skuQuery?: string;
      nameQuery?: string;
      maximumQuantity?: string;
      singlePiece?: boolean;
    }) => callGas<GasSearchResult>("inventory_search", input),
    dashboard: (input: { abc?: string; zone?: string }) =>
      callGas<GasDashboard>("inventory_dashboard", input),
    facets: () => callGas<GasFacets>("inventory_facets"),
    bySku: (input: { skuId: string }) =>
      callGas<{ rows: InventoryRow[] }>("inventory_by_sku", input),
    upload: (input: GasUploadInput) => callGas<GasUploadResult>("inventory_upload", input),
    clear: () => callGas<GasClearResult>("inventory_clear"),
    interpretSearch: (input: { query: string }) =>
      callGas<GasInterpretedSearch>("inventory_interpretSearch", input),
  },
};