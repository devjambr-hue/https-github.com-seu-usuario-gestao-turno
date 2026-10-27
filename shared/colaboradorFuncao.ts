/**
 * Vínculo entre o cadastro de colaboradores e as linhas do quadro de headcount
 * do Plano de Inventário.
 *
 * A lista de funções é configurável pelo usuário e vive fora daqui (ver
 * `client/src/lib/funcoesLocal.ts`). Este módulo só carrega as regras puras:
 * normalização de texto, casamento por palavras-chave e casamento de turno.
 *
 * O cadastro guarda a função como texto livre, então o casamento é por
 * palavra-chave — isso mantém funcionando registros criados antes da lista
 * configurável existir.
 */

export interface FuncaoConfig {
  id: string;
  /** Rótulo exibido no seletor do cadastro. */
  nome: string;
  /**
   * Palavras usadas para reconhecer a função no nome da linha do plano
   * (ex.: "conferente" reconhece "Conferentes de Inventário") e em textos
   * antigos gravados no cadastro.
   */
  termos: string[];
}

/** Configuração inicial, usada enquanto o usuário não salvar a sua própria. */
export const FUNCOES_PADRAO: readonly FuncaoConfig[] = [
  {
    id: "tl",
    nome: "Team Leader (TL)",
    termos: ["team leader", "tl", "lider", "supervisor"],
  },
  {
    id: "selecionador",
    nome: "Selecionador (Picker)",
    termos: ["selecionador", "picker", "separador", "separacao"],
  },
  {
    id: "conferente",
    nome: "Conferente",
    termos: ["conferente", "conferencia"],
  },
  {
    id: "auditor",
    nome: "Auditor",
    termos: ["auditor", "auditoria"],
  },
  {
    id: "empilhadeira",
    nome: "Empilhadeira",
    termos: ["empilhadeira", "empilhadeirista"],
  },
];

/** Cópia segura do padrão, para não expor o array congelado do módulo. */
export function funcoesPadrao(): FuncaoConfig[] {
  return FUNCOES_PADRAO.map(funcao => ({ ...funcao, termos: [...funcao.termos] }));
}

/** Minúsculas, sem acento e com espaços normalizados. */
export function normalizarTexto(valor: string): string {
  return (valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Um termo casa com o texto quando aparece como palavra inteira (termos
 * curtos, como "tl", que apareceriam dentro de outras palavras) ou como trecho
 * (termos longos, que precisam casar com plurais e variações).
 */
function contemTermo(textoNormalizado: string, termo: string): boolean {
  const alvo = normalizarTexto(termo);
  if (!alvo || !textoNormalizado) return false;
  if (alvo.length <= 3) {
    return textoNormalizado.split(/[^a-z0-9]+/).includes(alvo);
  }
  return textoNormalizado.includes(alvo);
}

/**
 * Função configurada à qual um colaborador pertence. Casa primeiro pelo nome
 * exato e depois pelas palavras-chave, cobrindo textos livres antigos.
 */
export function funcaoDoColaborador(
  funcao: string,
  funcoes: readonly FuncaoConfig[]
): FuncaoConfig | null {
  const texto = normalizarTexto(funcao);
  if (!texto) return null;

  const exata = funcoes.find(item => normalizarTexto(item.nome) === texto);
  if (exata) return exata;

  return (
    funcoes.find(item => item.termos.some(termo => contemTermo(texto, termo))) ??
    null
  );
}

/**
 * Função configurada que corresponde a uma linha do plano. A linha é a fonte
 * do rótulo, então o casamento parte do termo/nome da função para o rótulo.
 */
export function funcaoDaLinhaPlano(
  rotuloDaLinha: string,
  funcoes: readonly FuncaoConfig[]
): FuncaoConfig | null {
  const texto = normalizarTexto(rotuloDaLinha);
  if (!texto) return null;

  return (
    funcoes.find(
      item =>
        item.termos.some(termo => contemTermo(texto, termo)) ||
        contemTermo(texto, item.nome)
    ) ?? null
  );
}

/**
 * Chave de comparação de turno: usa só os dígitos quando existem, para que
 * "turno-1", "Turno 1" e "1º turno" convirjam. Sem dígitos, compara o texto.
 */
export function normalizarTurno(valor: string): string {
  const texto = normalizarTexto(valor);
  const digitos = texto.replace(/\D/g, "");
  return digitos || texto;
}

/** `true` quando o turno gravado no cadastro é o turno aberto no plano. */
export function turnoBate(
  codigoTurno: string,
  rotuloTurno: string,
  turnoCadastro: string
): boolean {
  const alvo = normalizarTurno(turnoCadastro);
  if (!alvo) return false;
  return (
    normalizarTurno(codigoTurno) === alvo ||
    normalizarTurno(rotuloTurno) === alvo
  );
}
