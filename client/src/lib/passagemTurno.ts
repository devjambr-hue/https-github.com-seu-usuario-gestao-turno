/**
 * Registro da Passagem de Turno, fora da página.
 *
 * Fica aqui porque o tipo, a chave do `localStorage` e o resumo derivado são
 * reaproveitados dentro da própria página — nos `useState`, no `salvar` e no
 * bloco que mostra o que foi informado. Deixar isso na página daria um arquivo
 * grande e misto: o que é dado do registro junto com o que é interface.
 */

/**
 * Se houve contagem no turno. `""` é o estado inicial — nenhuma opção escolhida
 * ainda — e é diferente de "não": registrar que não houve contagem é
 * informação, enquanto não responder é ausência de resposta.
 */
export type RespostaContagem = "" | "sim" | "nao";

/**
 * Se as sobras e avarias do turno foram tratadas. Mesmo desenho de
 * `RespostaContagem`: `""` é ausência de resposta, que é diferente de "não
 * tratadas" — sobro que ninguém tratou é informação, e sobro que ninguém
 * registrou é falta de resposta.
 */
export type RespostaAvaria = "" | "tratadas" | "nao_tratadas";

/**
 * Se houve coleta de avarias no turno. Mesmo desenho de `RespostaContagem`:
 * `""` é não responder, que não é o mesmo que "não" — ninguém ter coletado é
 * informação, e não responder é a falta dela.
 */
export type RespostaColeta = "" | "sim" | "nao";

export interface RegistroPassagem {
  turnoSaida: string;
  dataOperacao: string;
  horaPassagem: string;
  quemPassou: string;
  contagens: RespostaContagem;
  /** Ruas contadas, uma por linha. Só faz sentido quando `contagens` é "sim". */
  ruasContadas: string;
  /**
   * Quem compareceu ao turno, um nome por linha.
   *
   * Texto solto de propósito: o nome vem do crachá, do grupo ou da escala, e quem
   * está no fim do turno não tem tempo de escolher entre uma lista de vinte
   * funções e free-text. Quem souber o número de gente é o Effective, não este
   * campo.
   */
  colaboradores: string;
  /** Se as sobras e avarias do turno foram tratadas. */
  sobrasAvaria: RespostaAvaria;
  /** Quais sobras e avarias, e o que foi feito com elas. */
  sobrasAvariaDetalhe: string;
  /** O que foi operado no turno: entrada, saída, ciclo e redeslocamento. */
  operacoes: string;
  /**
   * PDAs previstos e presentes no turno.
   *
   * Dois campos, e não uma linha de texto: o par só se entende junto. Previsto
   * sozinho não diz o que aconteceu, presente sozinho não diz o que faltou, e
   * o resumo costura os dois na mesma frase justamente para o próximo turno não
   * precisar procurar a outra metade.
   *
   * `string` porque é o que o input devolve. Vazio é o estado inicial — não
   * respondeu — e é diferente de "0", que seria a informação de que não havia
   * nenhum previsto.
   */
  pdasPrevistos: string;
  pdasPresentes: string;
  /** Rádios previstos e presentes no turno. Mesmo desenho dos PDAs. */
  radiosPrevistos: string;
  radiosPresentes: string;
  /** Se houve coleta de avarias no turno. */
  coletaAvarias: RespostaColeta;
  pendencias: string;
}

export const STORAGE_PASSAGEM_TURNO = "smart-inventory-passagem-turno-v1";

/** "2026-10-05" → "05/10/2026". O `<input type="date">` entrega ISO. */
function dataBr(iso: string): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : iso.trim();
}

/** Como a resposta das contagens aparece escrita na passagem. */
const RESUMO_CONTAGEM: Record<RespostaContagem, string> = {
  "": "",
  sim: "houve",
  nao: "não houve",
};

/** Como a resposta das sobras e avarias aparece escrita na passagem. */
const RESUMO_AVARIA: Record<RespostaAvaria, string> = {
  "": "",
  tratadas: "tratadas",
  nao_tratadas: "não tratadas",
};

/** Como a resposta da coleta de avarias aparece escrita na passagem. */
const RESUMO_COLETA: Record<RespostaColeta, string> = {
  "": "",
  sim: "sim",
  nao: "não",
};

/** Nomes por linha, para contar e para o resumo. */
export function paraLista(texto: string): string[] {
  return texto
    .split("\n")
    .map(l => l.trim())
    .filter(Boolean);
}

/**
 * Uma linha do resumo: o emoji que identifica o assunto e o texto.
 *
 * O emoji vem separado do texto em vez de prefixado na string. Se fosse parte do
 * texto, a interface não teria como estilizar a marca, e o texto da linha deixaria
 * de ser o mesmo que se lê no cartão — para o leitor de tela e para quem copiar
 * daqui, sobraria o emoji solto.
 */
export interface LinhaResumo {
  /** Decorativo: o texto já diz do que se trata. */
  icone: string;
  texto: string;
}

/**
 * Linhas derivadas do bloco Informe, para aparecerem na Passagem de Turno.
 *
 * São texto calculado, não pendência: o registro já guarda turno, data, hora,
 * responsável, resposta das contagens e ruas em campos próprios. Derivar o texto
 * evita gravar a mesma informação duas vezes — uma nos campos e outra colada na
 * lista — que é o que acontece se a linha fosse escrita no textarea.
 *
 * Só entram linhas com conteúdo. Campo vazio não vira "Turno: " na tela.
 */
export function linhasResumo(
  registro: RegistroPassagem,
  rotuloTurno: string
): LinhaResumo[] {
  const linhas: LinhaResumo[] = [];
  const add = (icone: string, texto: string) => linhas.push({ icone, texto });

  if (rotuloTurno.trim()) add("🕐", `Turno: ${rotuloTurno.trim()}`);

  const data = dataBr(registro.dataOperacao);
  const hora = registro.horaPassagem.trim();
  if (data && hora) add("📅", `Passagem em ${data} às ${hora}`);
  else if (data) add("📅", `Passagem em ${data}`);
  else if (hora) add("📅", `Passagem às ${hora}`);

  const quem = registro.quemPassou.trim();
  if (quem) add("👤", `Quem passou: ${quem}`);

  const resposta = RESUMO_CONTAGEM[registro.contagens];
  if (resposta) add("🔍", `Contagens: ${resposta}`);

  // As ruas são linha própria, e não um detalhe da resposta das contagens.
  // O campo "Adicione as ruas contadas" só aparece quando a resposta é "Houve",
  // mas o texto digitado sobrevive a trocar o radio para "Não houve" — ele sai
  // da tela e continua gravado. Prender a linha à resposta faria essa informação
  // desaparecer da passagem justamente no caso em que ela importa mais: alguém
  // que digitou as ruas e depois marcou "não houve" está descrevendo um
  // levantamento que não fechou, e é isso que o próximo turno precisa ler.
  const ruas = registro.ruasContadas
    .split("\n")
    .map(r => r.trim())
    .filter(Boolean);
  if (ruas.length > 0) add("📍", `Ruas contadas: ${ruas.join(", ")}`);

  // Fica depois das ruas por ordem de leitura: primeiro o que foi contado, depois
  // quem esteve lá para contar. Vem do mesmo bloco Informe, logo abaixo.
  const colaboradores = paraLista(registro.colaboradores);
  if (colaboradores.length > 0) {
    add("👥", `Compareceram ao turno: ${colaboradores.join(", ")}`);
  }

  // Resposta e detalhe viram uma linha só, e não duas. "não tratadas" sozinho
  // não diz o que ficou pendente; o detalhe sozinho não diz se já era para
  // ter sido resolvido. Juntos dão a informação inteira em uma linha.
  const avaria = RESUMO_AVARIA[registro.sobrasAvaria];
  const detalhe = registro.sobrasAvariaDetalhe.trim();
  if (avaria && detalhe) {
    add("📦", `Sobras e avarias: ${avaria} — ${detalhe}`);
  } else if (avaria) {
    add("📦", `Sobras e avarias: ${avaria}`);
  } else if (detalhe) {
    add("📦", `Sobras e avarias: ${detalhe}`);
  }

  // A linha fecha aqui, mas o bloco não: equipamento vem em seguida, na mesma
  // ordem do Informe — primeiro o que o turno fez, depois com o que contou.
  const operacoes = registro.operacoes.trim();
  if (operacoes) add("🔄", `Operações: ${operacoes}`);

  // Previstos e presentes viram uma linha só, e não duas. É o par que diz o
  // tamanho do furo: "10 previstos" e "10 presentes" não é a mesma história
  // que "10 previstos" e "7 presentes", e em duas linhas o próximo turno
  // teria que juntar as pontas para entender.
  const addEquipamento = (
    icone: string,
    rotulo: string,
    previstos: string,
    presentes: string
  ) => {
    const previsto = previstos.trim();
    const presente = presentes.trim();
    if (previsto && presente) {
      add(icone, `${rotulo}: ${previsto} previstos, ${presente} presentes`);
    } else if (previsto) {
      add(icone, `${rotulo}: ${previsto} previstos`);
    } else if (presente) {
      add(icone, `${rotulo}: ${presente} presentes`);
    }
  };

  addEquipamento("📋", "Pdas", registro.pdasPrevistos, registro.pdasPresentes);
  addEquipamento(
    "📡",
    "Radios",
    registro.radiosPrevistos,
    registro.radiosPresentes
  );

  const coleta = RESUMO_COLETA[registro.coletaAvarias];
  if (coleta) add("♻️", `Coleta de avarias: ${coleta}`);

  return linhas;
}

/** As duas respostas possíveis sobre contagem no turno. */
export const OPCOES_CONTAGEM: ReadonlyArray<{
  valor: RespostaContagem;
  rotulo: string;
}> = [
  { valor: "sim", rotulo: "Houve" },
  { valor: "nao", rotulo: "Não houve" },
];

/** As duas respostas possíveis sobre sobras e avarias. */
export const OPCOES_AVARIA: ReadonlyArray<{
  valor: RespostaAvaria;
  rotulo: string;
}> = [
  { valor: "tratadas", rotulo: "Tratadas" },
  { valor: "nao_tratadas", rotulo: "Não tratadas" },
];

/** As duas respostas possíveis sobre coleta de avarias. */
export const OPCOES_COLETA: ReadonlyArray<{
  valor: RespostaColeta;
  rotulo: string;
}> = [
  { valor: "sim", rotulo: "Sim" },
  { valor: "nao", rotulo: "Não" },
];

export const REGISTRO_VAZIO: RegistroPassagem = {
  turnoSaida: "",
  dataOperacao: "",
  horaPassagem: "",
  quemPassou: "",
  contagens: "",
  ruasContadas: "",
  colaboradores: "",
  sobrasAvaria: "",
  sobrasAvariaDetalhe: "",
  operacoes: "",
  pdasPrevistos: "",
  pdasPresentes: "",
  radiosPrevistos: "",
  radiosPresentes: "",
  coletaAvarias: "",
  pendencias: "",
};

/** `datetime-local` precisa de "YYYY-MM-DDTHH:MM"; `toISOString` devolve UTC. */
export function agoraLocal(): { data: string; hora: string } {
  const d = new Date();
  const dois = (n: number) => String(n).padStart(2, "0");
  return {
    data: `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`,
    hora: `${dois(d.getHours())}:${dois(d.getMinutes())}`,
  };
}

/**
 * Junta a lista em linhas, tirando o espaço das pontas e as linhas em branco.
 * Uma linha em branco no meio do texto seria lida como uma pendência vazia.
 */
export function paraTexto(linhas: readonly string[]): string {
  return linhas
    .map(l => l.trim())
    .filter(Boolean)
    .join("\n");
}

/**
 * Verdadeiro quando a linha é o quadro de presença reescrito como texto.
 *
 * A tabela de headcount teve um botão que despejava o quadro na lista de
 * pendências. O botão foi removido, mas os registros já gravados guardaram as
 * linhas, e elas continuaram atravessando cada "Salvar". Elas não são
 * pendência: são o mesmo quadro que já vive em outra tela, e ninguém as
 * escreveu.
 *
 * O padrão é o formato exato que a função gerava: cabeçalho com hora, o prefixo
 * antigo "Headcount — " e a frase de números. Uma pendência escrita à mão teria
 * de coincidir com essa frase inteira para ser confundida com o quadro.
 */
function eLinhaDeQuadro(linha: string): boolean {
  const l = linha.trim();
  if (/^Headcount das \d{2}:\d{2}$/i.test(l)) return true;
  if (/^Headcount\s+—/i.test(l)) return true;
  return /previsto \d+, presente \d+, absenteísmo \d+ \(/.test(l);
}

/**
 * Carrega o registro salvo, tolerando a um dado corrompido em vez de quebrar a
 * página.
 *
 * Também reescreve o registro quando encontra linha do quadro de presença, para
 * tirar da lista o que o botão removido deixou. Reescreve porque só corrigir em
 * memória não bastaria: a próxima gravação da página, do jeito que está, levaria
 * as linhas de volta.
 *
 * O registro é remontado campo a campo na reescrita, o que também descarta
 * propriedades que já não existem no tipo — como a assinatura de origem, que o
 * botão usava para não repetir o envio.
 */
export function carregarRegistro(): RegistroPassagem {
  const { hora } = agoraLocal();
  const comHora = { ...REGISTRO_VAZIO, horaPassagem: hora };
  try {
    const bruto = localStorage.getItem(STORAGE_PASSAGEM_TURNO);
    if (!bruto) return comHora;
    const dados = JSON.parse(bruto) as Partial<RegistroPassagem>;
    // `??` e não `||`: campo vazio é valor legítimo, e `||` apagaria o que foi digitado.
    const registro = { ...comHora, ...dados };
    // A passagem acontece agora. Se o registro salvo não tem hora — porque é a
    // primeira vez, ou porque foi gravado antes de a hora existir — ela nasce
    // preenchida com o momento da abertura. Uma hora já salva é do turno anterior
    // e não é sobrescrita aqui: `carregarRegistro` é chamada uma vez, ao montar
    // a página.
    const comHoraSalva: RegistroPassagem = {
      ...registro,
      horaPassagem: registro.horaPassagem || hora,
    };

    const linhas = comHoraSalva.pendencias.split("\n").filter(Boolean);
    const restantes = linhas.filter(linha => !eLinhaDeQuadro(linha));
    if (restantes.length === linhas.length) return comHoraSalva;

    const pendencias = paraTexto(restantes);
    const limpo: RegistroPassagem = { ...comHoraSalva, pendencias };
    localStorage.setItem(STORAGE_PASSAGEM_TURNO, JSON.stringify(limpo));
    return limpo;
  } catch {
    return comHora;
  }
}
