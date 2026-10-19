/**
 * Modelo do Plano de Ação 5W2H.
 *
 * Fica fora das páginas porque dois lugares dependem dele: a página 5W2H, onde a
 * ação é digitada, e o Kanban de execução, onde a mesma ação vira card e muda de
 * coluna. Se o tipo morasse na página, o Kanban teria que importar dela — e
 * importar de uma página é o tipo de acoplamento que dói na hora de mexer.
 */

export type ActionStatus = "Pendente" | "Em Andamento" | "Concluído" | "Atrasado";

/**
 * Unidade do custo-tempo. O custo aqui é o que a ação consome da equipe, não
 * dinheiro: por isso a unidade viaja junto do número, senão "4" não diz nada.
 */
export type UnidadeTempo = "horas" | "dias";

export interface ActionPlan5W2H {
  id: string;
  title: string;
  what: string;
  why: string;
  where: string;
  when: string;
  who: string;
  how: string;
  /** Custo em tempo de execução, na unidade de `tempoUnidade`. */
  tempo: number;
  tempoUnidade: UnidadeTempo;
  status: ActionStatus;
  observations?: string;
}

/**
 * Um bloco do plano: os campos de identificação (objetivo, líder executor e
 * team/turno) e, logo abaixo, a tabela 5W2H das ações daquele bloco. O botão
 * "+ Adicionar" cria um bloco novo inteiro — identificação própria e tabela
 * própria — em vez de mais uma ação no bloco atual.
 */
export interface ActionPlanGroup {
  id: string;
  /** Nome do plano, editável no cabeçalho. Vazio = mostra "Plano de Ação N". */
  name: string;
  goal: string;
  owner: string;
  team: string;
  rows: ActionPlan5W2H[];
}

/**
 * O que o Kanban guarda sobre a execução, por card.
 *
 * Estes campos existem aqui e em nenhum outro lugar, de propósito. O card do
 * quadro é uma *leitura* da linha do 5W2H — o texto vem da matriz e não é
 * reescrito pelo quadro. O que se escreve no Kanban é só o acompanhamento, que
 * não tem lugar na tabela de planejamento. Separar as duas coisas é o que garante
 * que arrastar e editar um card não apague o plano.
 */
export interface DadosExecucao {
  /** Anotação de acompanhamento: o que travou, o que foi feito, próxima ação. */
  nota: string;
  /** Evidência: link de foto, relatório, planilha, protocolo. */
  evidencia: string;
  /** Avanço em %, de 0 a 100. */
  progresso: number;
}

export const EXECUCAO_VAZIA: DadosExecucao = { nota: "", evidencia: "", progresso: 0 };

/** Uma ação junto com o plano a que pertence — a unidade que vira card no Kanban. */
export interface CardExecucao {
  /**
   * Card de linha da matriz: `BLOCO-1:PLANO-001`.
   * Card duplicado: `dup:PLANO-003`. O prefixo é o que distingue os dois.
   */
  id: string;
  groupId: string;
  groupName: string;
  /**
   * O 5W2H do card. Num card de matriz, é a linha viva — se o texto mudar na
   * tabela, o card muda junto. Num card duplicado, é a foto tirada no momento da
   * duplicação, porque não existe linha nenhuma.
   */
  row: ActionPlan5W2H;
  execucao: DadosExecucao;
  /** `true` quando o card só existe no Kanban, sem linha correspondente no plano. */
  duplicado: boolean;
}

/** Prefixo dos ids de card duplicado, para o Kanban saber o que é linha e o que não é. */
export const PREFIXO_DUPLICADO = "dup:";

export function ehCardDuplicado(cardId: string): boolean {
  return cardId.startsWith(PREFIXO_DUPLICADO);
}

// ---------------------------------------------------------------------------
// Evidência: transformar um link colado em foto exibível
// ---------------------------------------------------------------------------

/** De onde veio a imagem, para a interface poder explicar a diferença. */
export type OrigemEvidencia = "drive" | "direta";

export interface ImagemEvidencia {
  /**
   * URLs candidatas, na ordem em que devem ser tentadas.
   *
   * São várias porque o Drive não oferece um único endereço estável para
   * "mostre a imagem deste arquivo": os dois abaixo são endpoints públicos não
   * documentados que funcionam para arquivo compartilhado, mas cada um falha em
   * casos em que o outro acerta. O componente tenta em sequência e só reclama se
   * todas falharem.
   */
  urls: string[];
  origem: OrigemEvidencia;
  /** Id do arquivo no Drive, quando aplicável. */
  arquivoId?: string;
  /** Link para abrir no navegador, para o caso de a imagem não carregar. */
  original: string;
}

/** Hosts do Google que servem arquivo. `drive.` e `docs.` são os que aparecem em link compartilhado. */
const HOSTS_DRIVE = new Set(["drive.google.com", "docs.google.com", "drive.google.com.br"]);

/** Extensão de arquivo que o navegador sabe exibir sozinho. */
const EXTENSAO_IMAGEM = /\.(?:jpe?g|png|gif|webp|avif|bmp|svg)(?:$|[?#])/i;

/**
 * Ids de arquivo do Drive. São 25–44 caracteres de [A-Za-z0-9_-], então exigir
 * um tamanho mínimo evita que um `id=` de outro site, ou um número solto dentro
 * de um texto, seja lido como arquivo do Drive.
 */
const REGEX_ID_DRIVE = /[?&]id=([A-Za-z0-9_-]{25,})/;
const REGEX_ID_DRIVE_CAMINHO = /\/file\/d\/([A-Za-z0-9_-]{25,})/;

/** Tira a/query para achar o host. */
function hostDe(url: string): string {
  return url.replace(/^https?:\/\//i, "").split(/[/?#]/)[0].toLowerCase();
}

/**
 * URLs que entregam a imagem de um arquivo do Drive, da mais confiável para a
 * mais reserva. `sz` limita a largura para não baixar uma foto de 12 MP num card.
 */
export function urlsDeImagemDoDrive(arquivoId: string): string[] {
  return [
    `https://drive.google.com/thumbnail?id=${arquivoId}&sz=w1200`,
    `https://lh3.googleusercontent.com/d/${arquivoId}=w1200`,
  ];
}

/**
 * Decide se o texto de evidência contém uma foto e qual URL a exibe.
 *
 * Devolve `null` quando não dá para saber — e é o caso comum: o campo aceita
 * protocolo, planilha e relatório também. A interface só mostra prévia quando
 * esta função confirma que há imagem, para não trocar "sem foto" por "quebrou".
 *
 * Não normaliza nem reescreve o que o usuário colou: o link original continua
 * salvo em `evidencia`. Se o arquivo um dia for compartilhado, a prévia passa a
 * funcionar sozinha, sem ninguém ter que colar o link de novo.
 */
export function imagemDaEvidencia(texto: string): ImagemEvidencia | null {
  const bruto = texto.trim();
  if (!bruto) return null;

  // Um link colado costuma vir com texto em volta ("foto: https://...") ou
  // grudado em outro link. Extrair a primeira URL é mais tolerante do que exigir
  // que o campo inteiro seja a URL.
  const urls = bruto.match(/https?:\/\/[^\s<>"']+/gi) ?? [];
  for (const suja of urls) {
    // Frase costuma trazer pontuação em volta do link; ela não faz parte do
    // endereço, e deixá-la no fim faz a URL falhar.
    const url = suja.replace(/[),.;:!?]+$/, "");
    const host = hostDe(url);

    if (HOSTS_DRIVE.has(host)) {
      const id = (url.match(REGEX_ID_DRIVE) ?? url.match(REGEX_ID_DRIVE_CAMINHO))?.[1];
      if (!id) continue;
      return { urls: urlsDeImagemDoDrive(id), origem: "drive", arquivoId: id, original: url };
    }

    if (EXTENSAO_IMAGEM.test(url)) {
      return { urls: [url], origem: "direta", original: url };
    }
  }

  return null;
}

/**
 * As colunas do Kanban, na ordem do fluxo. A ordem importa: é a sequência em que
 * a ação caminha, então "Atrasado" fica por último em vez de entre "Em
 * Andamento" e "Concluído".
 *
 * As classes de cor estão aqui, e não no JSX, para a coluna ter uma fonte só de
 * verdade — o cabeçalho, a faixa de contagem e o card usam a mesma.
 */
export const COLUNAS_KANBAN: ReadonlyArray<{
  status: ActionStatus;
  titulo: string;
  emoji: string;
  /** Classes de cor da coluna e do card. */
  classes: string;
}> = [
  {
    status: "Pendente",
    titulo: "Pendente",
    emoji: "⏳",
    classes: "border-slate-300 bg-slate-50 text-slate-700",
  },
  {
    status: "Em Andamento",
    titulo: "Em Andamento",
    emoji: "🚀",
    classes: "border-blue-300 bg-blue-50 text-blue-800",
  },
  {
    status: "Concluído",
    titulo: "Concluído",
    emoji: "✅",
    classes: "border-emerald-300 bg-emerald-50 text-emerald-800",
  },
  {
    status: "Atrasado",
    titulo: "Atrasado",
    emoji: "⚠️",
    classes: "border-red-300 bg-red-50 text-red-800",
  },
];

/** O status de uma ação, com fallback para Pendente caso venha algo inesperado. */
export function normalizarStatus(valor: string | undefined): ActionStatus {
  const achado = COLUNAS_KANBAN.find((coluna) => coluna.status === valor);
  return achado?.status ?? "Pendente";
}
