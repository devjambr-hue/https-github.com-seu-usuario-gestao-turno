import { managementItems, type ManagementNode } from "./management";

/**
 * Regras de acesso à plataforma.
 *
 * Duas coisas moram aqui, e as duas valem para cliente e servidor:
 *
 *   1. QUEM ENTRA — a tela de identificação aceita e-mails do domínio liberado
 *      (por padrão `@gestao-turno.local`) e o e-mail root definido no banco,
 *      que pode estar fora dele. O papel vem daí:
 *        - `root`     → único e-mail em `rootEmails`, carregado do banco;
 *        - `gestor`   → gestor principal confirmado (lista `gestores`);
 *        - `usuario`  → o resto do domínio (entra, mas com perfil operador).
 *
 *   2. O QUE CADA PERFIL VEZ/ABRE — matriz `ver` × `acessar` por rota, por
 *      perfil. São dois campos independentes de propósito: dá para liberar a
 *      rota sem mostrar no menu (quem tem o link entra) e para mostrar o item
 *      no menu apontando para uma tela que ainda não pode abrir.
 *
 * Observação sobre a identificação: o OAuth da plataforma ainda não está
 * configurado, então a identidade vem da tela de entrada e sobe ao servidor
 * no cabeçalho `x-user-email` (`IDENTIDADE_HEADER`). É uma medida provisória
 * — o servidor confia no que o navegador declara — e a imposição de verdade
 * passa a ser a sessão OAuth assim que `OAUTH_SERVER_URL` for preenchido.
 */

/** Domínio aceito na tela de entrada. Editável pela raiz na tela de gestão. */
export const DOMINIO_PADRAO = "gestao-turno.local";

/** Gestores principais, confirmados a partir destes e-mails. */
export const GESTORES_PADRAO = [
  "owner@gestao-turno.local",
  "gestor1@gestao-turno.local",
  "gestor2@gestao-turno.local",
] as const;

/** Rota do histórico de uso (restrita a gestor/root pela matriz). */
export const CAMINHO_LOGS = "/logs";
/** Gestão de acessos/solicitações (restrita ao root/programador). */
export const CAMINHO_ACESSOS = "/acessos";
/** Visão somente leitura do próprio acesso; disponível a todos os perfis. */
export const CAMINHO_MEU_ACESSO = "/meu-acesso";

/** Cabeçalho que carrega a identificação declarada nas chamadas à API. */
export const IDENTIDADE_HEADER = "x-user-email";

/** Chave do e-mail identificado no `localStorage`. */
export const IDENTIDADE_STORAGE_KEY = "smart-inventory-identidade";

/** Chave do perfil ativo escolhido no `localStorage`. */
export const PERFIL_STORAGE_KEY = "smart-inventory-perfil-ativo";

/**
 * Perfis de acesso. Todo e-mail que entra na plataforma recebe um perfil —
 * o `root` pode pré-visualizar os outros dois pelo seletor, e o `gestor`
 * troca entre `gestor` e `operador`.
 */
export const PERFIS = [
  {
    code: "root",
    label: "Root / Programador",
    descricao: "Acesso total, inclusive a gestão da plataforma.",
  },
  {
    code: "gestor",
    label: "Gestor principal",
    descricao: "Confere e libera acessos; não altera domínio nem contas root.",
  },
  {
    code: "operador",
    label: "Operador",
    descricao: "Usa as telas do dia a dia, sem acesso à gestão da plataforma.",
  },
] as const;

export type Perfil = (typeof PERFIS)[number]["code"];

export const PERFIS_CODIGOS: readonly Perfil[] = PERFIS.map(p => p.code);

/** Papel derivado do e-mail diante da configuração vigente. */
export type Papel = "root" | "gestor" | "usuario";

export function labelDoPerfil(perfil: Perfil): string {
  return PERFIS.find(item => item.code === perfil)?.label ?? perfil;
}

/** Dois campos independentes por acesso: ver no menu e abrir a página. */
export type PermissaoAcesso = { ver: boolean; acessar: boolean };

/** Matriz inteira: perfil → rota → { ver, acessar }. */
export type Permissoes = Record<Perfil, Record<string, PermissaoAcesso>>;

/** Configuração de acesso salva (uma única linha no banco). */
export type ConfigAcessos = {
  dominio: string;
  rootEmails: string[];
  gestores: string[];
  permissoes: Permissoes;
};

const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
const REGEX_DOMINIO = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

// ---------------------------------------------------------------------------
// Catálogo de acessos (a matriz só enxerga o que está aqui)
// ---------------------------------------------------------------------------

export type LinhaAcesso = { path: string; label: string; profundidade: number };

function percorreArvore(
  nodes: readonly ManagementNode[],
  profundidade: number,
  acc: LinhaAcesso[]
): void {
  for (const node of nodes) {
    acc.push({ path: node.path, label: node.label, profundidade });
    if (node.children) percorreArvore(node.children, profundidade + 1, acc);
  }
}

let cacheCatalogo: LinhaAcesso[] | null = null;

/**
 * Toda rota que entra na matriz, na ordem do menu: árvore do GESTÃO → TOOLS
 * (SKU HUNTER) → CONFIGURAÇÕES (logs de uso).
 *
 * Preferências fica de fora de propósito: é toast, não tem rota — a matriz
 * só governa telas. O catálogo é fixo (árvore de gestão + destinos de topo),
 * então qualquer caminho fora daqui é tratado como "fora da matriz".
 */
export function catalogoAcessos(): LinhaAcesso[] {
  if (cacheCatalogo) return cacheCatalogo;
  const linhas: LinhaAcesso[] = [];
  percorreArvore(managementItems, 0, linhas);
  linhas.push({ path: "/", label: "HOME", profundidade: 0 });
  linhas.push({
    path: CAMINHO_LOGS,
    label: "LOGS DE USUÁRIO",
    profundidade: 0,
  });
  linhas.push({
    path: CAMINHO_ACESSOS,
    label: "GESTÃO DE ACESSOS",
    profundidade: 0,
  });
  linhas.push({
    path: CAMINHO_MEU_ACESSO,
    label: "MEU ACESSO",
    profundidade: 0,
  });
  cacheCatalogo = linhas;
  return linhas;
}

/**
 * Permissão de uma rota para um perfil, pela matriz já normalizada.
 *
 * O `root` nunca é restrito — é a conta de programador e não pode ficar de
 * fora da própria ferramenta. Para os outros, os logs de uso nascem
 * liberados para `gestor` (é quem acompanha a operação) e fechados para
 * `operador`: é registro de auditoria, não tela do dia a dia.
 */
export function permissaoPadrao(perfil: Perfil, path: string): PermissaoAcesso {
  if (perfil === "root") {
    return { ver: true, acessar: true };
  }
  // Sempre disponível: é a única tela onde a pessoa confere o próprio acesso.
  if (path === CAMINHO_MEU_ACESSO) {
    return { ver: true, acessar: true };
  }
  if (path === CAMINHO_ACESSOS) {
    return { ver: false, acessar: false };
  }
  if (perfil === "gestor") {
    return { ver: true, acessar: true };
  }
  const restrito = path === CAMINHO_LOGS;
  return { ver: !restrito, acessar: !restrito };
}

/**
 * Reconstrói a matriz a partir de qualquer coisa: objeto parcial vindo do
 * banco, JSON adulterado ou nada. Caminho fora do catálogo é descartado,
 * campo faltando cai no padrão e `root` é forçado a tudo verdadeiro.
 */
export function normalizaPermissoes(bruta: unknown): Permissoes {
  const origem =
    typeof bruta === "object" && bruta !== null
      ? (bruta as Record<string, unknown>)
      : {};
  const saida = {} as Permissoes;
  for (const perfil of PERFIS_CODIGOS) {
    const brutoPerfil = origem[perfil];
    const doPerfil =
      typeof brutoPerfil === "object" && brutoPerfil !== null
        ? (brutoPerfil as Record<string, unknown>)
        : {};
    const mapa: Record<string, PermissaoAcesso> = {};
    for (const { path } of catalogoAcessos()) {
      if (perfil === "root" || path === CAMINHO_MEU_ACESSO) {
        mapa[path] = { ver: true, acessar: true };
        continue;
      }
      const registroBruto = doPerfil[path];
      const registro =
        typeof registroBruto === "object" && registroBruto !== null
          ? (registroBruto as { ver?: unknown; acessar?: unknown })
          : {};
      const padrao = permissaoPadrao(perfil, path);
      mapa[path] = {
        ver: registro.ver === undefined ? padrao.ver : registro.ver === true,
        acessar:
          registro.acessar === undefined
            ? padrao.acessar
            : registro.acessar === true,
      };
    }
    saida[perfil] = mapa;
  }
  return saida;
}

function listaDeEmails(valor: unknown, fallback: readonly string[]): string[] {
  if (!Array.isArray(valor)) return [...fallback];
  const validos = valor
    .filter((item): item is string => typeof item === "string")
    .map(item => item.trim().toLowerCase())
    .filter(item => REGEX_EMAIL.test(item));
  const unicos = Array.from(new Set(validos));
  // Lista vazia (ou toda inválida) cai no padrão: a configuração nunca pode
  // ficar sem root, senão ninguém mais consegue mexer nos acessos.
  return unicos.length > 0 ? unicos : [...fallback];
}

/**
 * Monta a configuração vigente a partir de uma linha crua do banco (ou de
 * qualquer JSON). Os campos defeituosos voltam ao padrão — leitura não
 * joga usuário para fora; quem garante a forma é o `zod` na escrita.
 */
export function montaConfig(
  bruta:
    | {
        dominio?: unknown;
        rootEmails?: unknown;
        gestores?: unknown;
        permissoes?: unknown;
      }
    | null
    | undefined
): ConfigAcessos {
  const dominioBruto =
    typeof bruta?.dominio === "string" ? bruta.dominio.trim() : "";
  const dominio = REGEX_DOMINIO.test(dominioBruto)
    ? dominioBruto.toLowerCase()
    : DOMINIO_PADRAO;
  return {
    dominio,
    // Sem banco não existe root: o e-mail único vem de `james_root_email()`.
    rootEmails: listaDeEmails(bruta?.rootEmails, []),
    gestores: listaDeEmails(bruta?.gestores, GESTORES_PADRAO),
    permissoes: normalizaPermissoes(bruta?.permissoes),
  };
}

/** Configuração usada quando não há banco ou linha salva ainda. */
export function configPadrao(): ConfigAcessos {
  return montaConfig(null);
}

// ---------------------------------------------------------------------------
// Identificação
// ---------------------------------------------------------------------------

/**
 * O e-mail entra pelo domínio liberado ou pela lista explícita de root no banco.
 * Subdomínios (`x@sub.gestao-turno.local`) continuam fora.
 */
export function emailPermitido(
  email: string | null | undefined,
  dominio: string,
  rootEmails: readonly string[] = []
): boolean {
  if (typeof email !== "string") return false;
  const normalizado = email.trim().toLowerCase();
  if (!REGEX_EMAIL.test(normalizado)) return false;
  if (rootEmails.includes(normalizado)) return true;
  const alvo = dominio.trim().toLowerCase();
  return alvo.length > 0 && normalizado.endsWith(`@${alvo}`);
}

/** Papel do e-mail diante da configuração; `null` quando ele não entra. */
export function papelDoEmail(
  email: string | null | undefined,
  config: ConfigAcessos
): Papel | null {
  if (!emailPermitido(email, config.dominio, config.rootEmails)) return null;
  const normalizado = (email ?? "").trim().toLowerCase();
  if (config.rootEmails.includes(normalizado)) return "root";
  if (config.gestores.includes(normalizado)) return "gestor";
  return "usuario";
}

/** Perfis que um papel pode assumir no seletor. */
export function perfisPermitidos(papel: Papel): Perfil[] {
  if (papel === "root") return ["root", "gestor", "operador"];
  if (papel === "gestor") return ["gestor", "operador"];
  return ["operador"];
}

/**
 * Matriz entregue a um acesso recém-criado. É uma cópia dos padrões vigentes
 * para o papel — nunca uma referência à config global — e só os perfis que o
 * papel pode assumir ficam habilitados. A cópia congela o estado inicial:
 * mudanças futuras na config padrão ou em outro e-mail não chegam até aqui.
 */
export function matrizInicial(papel: Papel): Permissoes {
  const base = configPadrao().permissoes;
  const permitidos = perfisPermitidos(papel);
  const saida = {} as Permissoes;
  for (const perfil of PERFIS_CODIGOS) {
    const linhas: Record<string, PermissaoAcesso> = {};
    for (const { path } of catalogoAcessos()) {
      linhas[path] =
        path === CAMINHO_MEU_ACESSO || permitidos.includes(perfil)
          ? { ...base[perfil][path] }
          : { ver: false, acessar: false };
    }
    saida[perfil] = linhas;
  }
  return saida;
}

/** Iniciais do avatar: `gestor.um@…` → `GU`. */
export function iniciaisDoEmail(email: string): string {
  const local = email.split("@")[0] ?? "";
  const partes = local.split(/[._-]+/).filter(Boolean);
  if (partes.length >= 2 && partes[0] && partes[1]) {
    return (partes[0][0] + partes[1][0]).toUpperCase();
  }
  return local.slice(0, 2).toUpperCase() || "?";
}

// ---------------------------------------------------------------------------
// Consulta da matriz
// ---------------------------------------------------------------------------

/**
 * Permissão de uma rota. Caminho fora da matriz (404, tela nova ainda sem
 * linha) libera — o guardia não pode se tornar um bloqueador de novidade;
 * o que bloqueia é a matriz e ela só sabe o que está no catálogo.
 */
export function permissaoDe(
  perfil: Perfil | null,
  permissoes: Permissoes,
  path: string
): PermissaoAcesso {
  if (!perfil) return { ver: false, acessar: false };
  const caminho = path === "" ? "/" : path;
  const registro = permissoes[perfil]?.[caminho];
  if (!registro) return { ver: true, acessar: true };
  return { ver: registro.ver === true, acessar: registro.acessar === true };
}

export function podeVer(
  perfil: Perfil | null,
  permissoes: Permissoes,
  path: string
): boolean {
  return permissaoDe(perfil, permissoes, path).ver;
}

export function podeAcessar(
  perfil: Perfil | null,
  permissoes: Permissoes,
  path: string
): boolean {
  return permissaoDe(perfil, permissoes, path).acessar;
}

/**
 * Filtra a árvore do menu pelo "ver". Um grupo sobrevive se ele mesmo é
 * visível ou se algum descendente é; grupo sem ninguém visível some inteiro.
 *
 * `children` só entra no nó de volta quando sobrou alguém dentro — o contrato
 * do `management.ts` proíbe lista filha vazia, que renderizaria um grupo oco.
 */
export function filtraNodosVisiveis(
  nodes: readonly ManagementNode[],
  permissoes: Permissoes,
  perfil: Perfil | null
): ManagementNode[] {
  const saida: ManagementNode[] = [];
  for (const node of nodes) {
    const filhos = node.children
      ? filtraNodosVisiveis(node.children, permissoes, perfil)
      : [];
    const veNo = podeVer(perfil, permissoes, node.path);
    if (!veNo && filhos.length === 0) continue;
    const copia: ManagementNode = { ...node };
    if (filhos.length > 0) copia.children = filhos;
    else delete copia.children;
    saida.push(copia);
  }
  return saida;
}
