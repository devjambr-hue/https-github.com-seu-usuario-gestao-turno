import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Clock,
  Save,
  UserCheck,
  Warehouse,
  CircleHelp,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { FALLBACK_SHIFT_CODE } from "@shared/headcount";
import { trpc } from "@/lib/trpc";
import { gas } from "@/api/gas";
import { isGasRuntime } from "@/lib/gasEnv";
import {
  OPCOES_AVARIA,
  OPCOES_COLETA,
  OPCOES_CONTAGEM,
  REGISTRO_VAZIO,
  agoraLocal,
  carregarRegistro,
  linhasResumo,
  paraLista,
  paraTexto,
  STORAGE_PASSAGEM_TURNO,
  type RegistroPassagem,
} from "@/lib/passagemTurno";

/**
 * Passagem de Turno — o registro que atravessa a troca de turno.
 *
 * A ideia é simples: no fim do turno, quem sai escreve o que não terminou. Sem
 * esse registro, a informação fica na cabeça de uma pessoa só e se perde na
 * troca.
 *
 * O formulário é propositalmente manual. Ele não consulta o Kanban de execução de
 * propósito: a passagem é sobre o que *não* cabe no plano — a decisão do momento,
 * o boato do turno, a caixa que ficou meio contada. Um checklist gerado
 * automaticamente seria mais bonito e menos verdadeiro.
 *
 * A data é a da troca, não a do turno inteiro: tem turno que termina no dia
 * seguinte, e o registro precisa apontar um momento só.
 */

/** O turno padrão só pode ser o fallback até a escala chegar do servidor. */
const VAZIO: RegistroPassagem = {
  ...REGISTRO_VAZIO,
  turnoSaida: FALLBACK_SHIFT_CODE,
};

export default function PassagemTurno() {
  const shiftsQuery = isGasRuntime
    ? useQuery({
        queryKey: ["gas", "shifts", "list"],
        queryFn: () => gas.shifts.list(),
      })
    : trpc.shifts.list.useQuery();
  const shifts = shiftsQuery.data?.shifts ?? [];

  // `carregar()` só no estado inicial. Chamá-la nos dois `useState` seguintes
  // leria o `localStorage` duas vezes e os dois campos nasceriam de leituras
  // diferentes, se algo gravar entre elas.
  const [inicial] = useState(carregarRegistro);
  const [registroSalvo, setRegistro] = useState<RegistroPassagem>(inicial);
  /**
   * O registro que a tela lê, sempre completo.
   *
   * O estado pode nascer sem um campo. O HMR do Vite guarda os `useState`
   * entre edições, então um registro montado por uma versão anterior do
   * formulário continua em memória enquanto o código novo já lê os campos que
   * ele não tem — e o resumo estourava em `undefined.trim()`.
   *
   * Sobrepõe no `VAZIO` a cada renderização: só a chave que faltar é
   * preenchida, e as que existem seguem mandando — `""` continua `""`, não vira
   * o fallback. Assim um campo novo passa a existir sozinho, sem precisar
   * recarregar a página para o erro sumir.
   */
  const registro = { ...VAZIO, ...registroSalvo };
  const [pendencias, setPendencias] = useState<string[]>(() =>
    inicial.pendencias.split("\n").filter(Boolean)
  );
  const [ruas, setRuas] = useState<string[]>(() =>
    inicial.ruasContadas.split("\n").filter(Boolean)
  );

  const alterar = <C extends keyof RegistroPassagem>(
    chave: C,
    valor: RegistroPassagem[C]
  ) => setRegistro(prev => ({ ...prev, [chave]: valor }));

  // A escala define os turnos oferecidos; o default do registro não pode ficar num
  // código que não existe mais, senão o seletor abre em branco.
  useEffect(() => {
    if (shifts.length === 0) return;
    const existem = (code: string) => shifts.some(s => s.code === code);
    setRegistro(prev => {
      if (existem(prev.turnoSaida)) return prev;
      return { ...prev, turnoSaida: shifts[0].code };
    });
  }, [shifts]);

  /**
   * Grava o registro. As listas voltam para texto porque é assim que o
   * `localStorage` guarda — o estado da página trabalha com array para conseguir
   * contar quantas linhas existem.
   */
  const salvar = () => {
    try {
      localStorage.setItem(
        STORAGE_PASSAGEM_TURNO,
        JSON.stringify({
          ...registro,
          pendencias: paraTexto(pendencias),
          ruasContadas: paraTexto(ruas),
        })
      );
      toast.success("Passagem de turno registrada.");
    } catch {
      toast.error(
        "Não foi possível salvar. O armazenamento do navegador está cheio ou bloqueado."
      );
    }
  };

  const limpar = () => {
    const { data, hora } = agoraLocal();
    setRegistro({ ...VAZIO, dataOperacao: data, horaPassagem: hora });
    setPendencias([]);
    setRuas([]);
    toast("Formulário limpo para a próxima passagem.", { icon: "↺" });
  };

  const classeInput =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-[#113366] placeholder:text-gray-400 focus:border-[#ee4d2d] focus:outline-none";
  const classeRotulo =
    "mb-1.5 block text-xs font-bold uppercase tracking-wider text-gray-500";
  // Uma classe só para os textareas de várias linhas. Repetida três vezes na
  // página, qualquer ajuste de estilo passaria por três lugares.
  const classeArea =
    "w-full rounded-lg border border-gray-300 bg-gray-50 p-3 text-sm text-[#113366] placeholder:text-gray-400 focus:border-[#ee4d2d] focus:bg-white focus:outline-none resize-y font-medium leading-relaxed";
  // Sub-rótulo dos campos "Previstos" e "Presentes". Precisa ser menor que o
  // rótulo do bloco: são quatro rótulos irmãos em duas linhas, e no mesmo
  // tamanho eles competem com o título e a leitura vira ruído.
  const classeSubrotulo =
    "mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-gray-400";
  // Só o rótulo do turno. O horário fica de fora de propósito: a escala muda e
  // o registro não deve carregar uma janela que já não é a do turno atual.
  const opcoesTurno =
    shifts.length > 0 ? (
      shifts.map(s => (
        <option key={s.code} value={s.code}>
          {s.label}
        </option>
      ))
    ) : (
      <option value={FALLBACK_SHIFT_CODE}>Turno 1</option>
    );

  // Rótulo do turno selecionado: o registro guarda o código, e "turno-1" na tela
  // não diz nada para quem lê. Cai no código quando a escala ainda não chegou.
  const rotuloTurno =
    shifts.find(s => s.code === registro.turnoSaida)?.label ??
    registro.turnoSaida;

  // Sai de `registro` inteiro em vez de listar campos: um campo novo no Informe
  // entra no resumo sozinho, sem ninguém lembrar de acrescentar aqui.
  //
  // As ruas entram por cima porque não moram no registro enquanto se digita: o
  // textarea de ruas é controlado por um estado próprio, para a página conseguir
  // contar as linhas, e o registro só recebe o texto no `salvar`. Sem esta
  // sobreposição, o resumo mostraria as ruas só depois de gravar — ou nunca, se
  // ninguém clicasse em salvar.
  const resumo = linhasResumo(
    { ...registro, ruasContadas: paraTexto(ruas) },
    rotuloTurno
  );

  return (
    <main className="page-shell max-w-[1400px] mx-auto px-4 sm:px-8 py-8">
      <div className="welcome-row flex flex-wrap justify-between items-end gap-6 mb-8">
        <div>
          <div className="eyebrow flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
            <span className="eyebrow-dot w-2 h-2 rounded-full bg-[#ee4d2d]" />
            Centro de controle{" "}
            <span className="eyebrow-separator text-gray-300">/</span> GESTÃO DE
            TURNO <span className="eyebrow-separator text-gray-300">/</span>{" "}
            PASSAGEM DE TURNO
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#113366] tracking-tight">
            Passagem de <em>Turno</em>
            <span className="heading-dot text-[#ee4d2d]">.</span>
          </h1>
          <p className="text-gray-600 text-sm mt-2 max-w-xl">
            Registre o que ficou em aberto na troca de turno. É o registro que
            atravessa a passagem.
          </p>
        </div>

        <div className="welcome-actions flex items-center gap-3 flex-wrap">
          <button
            onClick={limpar}
            type="button"
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 text-gray-600 text-xs font-bold rounded-lg hover:bg-gray-50 transition-colors"
          >
            <Trash2 size={15} /> Limpar
          </button>
          <button
            onClick={salvar}
            type="button"
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#ee4d2d] text-white text-xs font-bold rounded-lg hover:bg-[#d94226] transition-colors shadow-sm"
          >
            <Save size={15} /> Salvar Passagem
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#e2e7ee] rounded-xl p-4 mb-6 shadow-sm flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-[#113366] text-white rounded-lg text-xs font-bold">
          <Warehouse size={15} />
          <span>BRFPE1 (Fulfillment)</span>
        </div>
        <p className="text-xs text-gray-500 flex items-center gap-1.5">
          <CircleHelp size={14} />
          Preencha no fim do turno e passe para quem entra. Fica salvo neste
          navegador.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* ─── Quem passa e quem recebe ─── */}
        <section className="bg-white border border-[#e2e7ee] rounded-xl shadow-sm">
          <header className="px-5 py-4 border-b border-[#e2e7ee]">
            <h2 className="text-sm font-extrabold text-[#113366] uppercase tracking-wider">
              Informe
            </h2>
          </header>
          <div className="p-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={classeRotulo} htmlFor="pt-turno-saida">
                Turno que sai
              </label>
              <select
                id="pt-turno-saida"
                value={registro.turnoSaida}
                onChange={e => alterar("turnoSaida", e.target.value)}
                className={classeInput}
              >
                {opcoesTurno}
              </select>
            </div>

            <div>
              <label className={classeRotulo} htmlFor="pt-data">
                Data
              </label>
              <input
                id="pt-data"
                type="date"
                value={registro.dataOperacao}
                onChange={e => alterar("dataOperacao", e.target.value)}
                className={classeInput}
              />
            </div>

            <div>
              <label className={classeRotulo} htmlFor="pt-hora">
                Hora da passagem
              </label>
              <input
                id="pt-hora"
                type="time"
                value={registro.horaPassagem}
                onChange={e => alterar("horaPassagem", e.target.value)}
                className={classeInput}
              />
            </div>

            <div>
              <label className={classeRotulo} htmlFor="pt-passou">
                Quem passou o turno
              </label>
              <input
                id="pt-passou"
                type="text"
                value={registro.quemPassou}
                onChange={e => alterar("quemPassou", e.target.value)}
                placeholder="Nome ou matrícula"
                className={classeInput}
              />
            </div>

            {/*
                Radio em vez de select: são duas opções que se excluem, e o
                `<input type="radio">` entrega de graça o que um select
                entregaria mal — o teclado já percorre o grupo, e só uma pode
                estar marcada. `name` é o que amarra o grupo; sem ele os dois
                radios viravam independentes e ambos poderiam ficar marcados.
            */}
            <fieldset className="sm:col-span-2">
              <legend className={classeRotulo}>Contagens</legend>
              <div className="flex flex-wrap gap-2">
                {OPCOES_CONTAGEM.map(({ valor, rotulo }) => (
                  <label
                    key={valor}
                    className={`inline-flex flex-1 min-w-[8rem] cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition-colors ${
                      registro.contagens === valor
                        ? "border-[#ee4d2d] bg-[#ee4d2d] text-white"
                        : "border-gray-300 bg-white text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="pt-contagens"
                      value={valor}
                      checked={registro.contagens === valor}
                      onChange={() => alterar("contagens", valor)}
                      className="sr-only"
                    />
                    {rotulo}
                  </label>
                ))}
              </div>
            </fieldset>

            {/* Só aparece quando a resposta foi "Houve". Esconder em vez de
                desabilitar: um campo cinza e inapertável ainda ocupa a tela e
                sugere que a pergunta foi respondida. */}
            {registro.contagens === "sim" && (
              <div className="sm:col-span-2">
                <label className={classeRotulo} htmlFor="pt-ruas">
                  Adicione as ruas contadas
                </label>
                <textarea
                  id="pt-ruas"
                  value={ruas.join("\n")}
                  onChange={e => setRuas(e.target.value.split("\n"))}
                  rows={4}
                  placeholder={"Uma rua por linha.\nEx.: Rua A\nEx.: Rua B e C"}
                  className={classeArea}
                />
                <p className="mt-1 text-[11px] text-gray-400">
                  {ruas.filter(r => r.trim()).length}{" "}
                  {ruas.filter(r => r.trim()).length === 1
                    ? "rua registrada"
                    : "ruas registradas"}
                </p>
              </div>
            )}

            {/*
                Comparecimento depois das contagens: é a mesma leitura de quem
                esteve no armazém, e o resumo da Passagem de Turno já sai na
                ordem em que estes campos aparecem aqui.
            */}
            <div className="sm:col-span-2">
              <label className={classeRotulo} htmlFor="pt-colaboradores">
                Compareceram ao turno
              </label>
              <textarea
                id="pt-colaboradores"
                value={registro.colaboradores}
                onChange={e => alterar("colaboradores", e.target.value)}
                rows={4}
                placeholder={
                  "Colaboradores — um por linha.\nEx.: Jamerson\nEx.: Gilson, Jessica"
                }
                className={classeArea}
              />
              <p className="mt-1 text-[11px] text-gray-400">
                {paraLista(registro.colaboradores).length}{" "}
                {paraLista(registro.colaboradores).length === 1
                  ? "colaborador registrado"
                  : "colaboradores registrados"}
              </p>
            </div>

            {/*
                Sobras e avarias depois do comparecimento. Os dois radios se
                excluem, então viram um `fieldset` com `name` — é o que amarra o
                grupo para o teclado percorrer e para os dois não ficarem
                marcados ao mesmo tempo.
            */}
            <fieldset className="sm:col-span-2">
              <legend className={classeRotulo}>Sobras e avarias</legend>
              <div className="flex flex-wrap gap-2">
                {OPCOES_AVARIA.map(({ valor, rotulo }) => (
                  <label
                    key={valor}
                    className={`inline-flex flex-1 min-w-[8rem] cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition-colors ${
                      registro.sobrasAvaria === valor
                        ? "border-[#ee4d2d] bg-[#ee4d2d] text-white"
                        : "border-gray-300 bg-white text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="pt-sobras-avaria"
                      value={valor}
                      checked={registro.sobrasAvaria === valor}
                      onChange={() => alterar("sobrasAvaria", valor)}
                      className="sr-only"
                    />
                    {rotulo}
                  </label>
                ))}
              </div>

              {/*
                  Sempre visível, e não só quando a resposta é "não tratadas".
                  Sobra tratada também tem o que registrar: o que foi, onde foi
                  parar. Esconder o campo empurraria a descrição para o campo de
                  pendências, que é outro lugar.
              */}
              <label
                className={`${classeRotulo} mt-4`}
                htmlFor="pt-sobras-avaria-detalhe"
              >
                Detalhe das sobras e avarias
              </label>
              <textarea
                id="pt-sobras-avaria-detalhe"
                value={registro.sobrasAvariaDetalhe}
                onChange={e => alterar("sobrasAvariaDetalhe", e.target.value)}
                rows={3}
                placeholder={
                  "O que sobrou e o que foi feito.\nEx.: 3 caixas de produto avariado na rua 12, levadas para o descarte"
                }
                className={classeArea}
              />
            </fieldset>

            <div className="sm:col-span-2">
              <label className={classeRotulo} htmlFor="pt-operacoes">
                Operações
              </label>
              <textarea
                id="pt-operacoes"
                value={registro.operacoes}
                onChange={e => alterar("operacoes", e.target.value)}
                rows={3}
                placeholder={
                  "O que o turno operou.\nEx.: entrada do lote 8891, saída do pedido 2210, ciclo contado de A1 a A9"
                }
                className={classeArea}
              />
            </div>

            {/* Contagem de equipamento, na mesma ordem do Informe: os dois
                números do PDA, os do rádio e por fim a pergunta de coleta.
                Cada bloco é um `fieldset` com `legend`, igual a Contagens — é
                o que junta o título ao grupo de campos, e não só ao primeiro
                deles. */}
            <fieldset className="sm:col-span-2">
              <legend className={classeRotulo}>
                Pdas: Previstos e presentes
              </legend>
              <div className="flex gap-3">
                <label className="flex-1" htmlFor="pt-pdas-previstos">
                  <span className={classeSubrotulo}>Previstos</span>
                  <input
                    id="pt-pdas-previstos"
                    type="number"
                    min={0}
                    value={registro.pdasPrevistos}
                    onChange={e => alterar("pdasPrevistos", e.target.value)}
                    placeholder="0"
                    className={classeInput}
                  />
                </label>
                <label className="flex-1" htmlFor="pt-pdas-presentes">
                  <span className={classeSubrotulo}>Presentes</span>
                  <input
                    id="pt-pdas-presentes"
                    type="number"
                    min={0}
                    value={registro.pdasPresentes}
                    onChange={e => alterar("pdasPresentes", e.target.value)}
                    placeholder="0"
                    className={classeInput}
                  />
                </label>
              </div>
            </fieldset>

            <fieldset className="sm:col-span-2">
              <legend className={classeRotulo}>
                Radios: Previstos e presentes
              </legend>
              <div className="flex gap-3">
                <label className="flex-1" htmlFor="pt-radios-previstos">
                  <span className={classeSubrotulo}>Previstos</span>
                  <input
                    id="pt-radios-previstos"
                    type="number"
                    min={0}
                    value={registro.radiosPrevistos}
                    onChange={e => alterar("radiosPrevistos", e.target.value)}
                    placeholder="0"
                    className={classeInput}
                  />
                </label>
                <label className="flex-1" htmlFor="pt-radios-presentes">
                  <span className={classeSubrotulo}>Presentes</span>
                  <input
                    id="pt-radios-presentes"
                    type="number"
                    min={0}
                    value={registro.radiosPresentes}
                    onChange={e => alterar("radiosPresentes", e.target.value)}
                    placeholder="0"
                    className={classeInput}
                  />
                </label>
              </div>
            </fieldset>

            {/* Mesmo desenho do grupo de Contagens, incluindo `name` — é o que
                amarra os dois radios, sem ele os dois marcariam ao mesmo tempo.
                Nascem sem resposta: "não" é a informação de que não houve
                coleta, e deixar "Não" pronto só porque é o mais provável
                transformaria chute em registro. */}
            <fieldset className="sm:col-span-2">
              <legend className={classeRotulo}>Coleta de Avarias</legend>
              <div className="flex flex-wrap gap-2">
                {OPCOES_COLETA.map(({ valor, rotulo }) => (
                  <label
                    key={valor}
                    className={`inline-flex flex-1 min-w-[8rem] cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition-colors ${
                      registro.coletaAvarias === valor
                        ? "border-[#ee4d2d] bg-[#ee4d2d] text-white"
                        : "border-gray-300 bg-white text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="pt-coleta-avarias"
                      value={valor}
                      checked={registro.coletaAvarias === valor}
                      onChange={() => alterar("coletaAvarias", valor)}
                      className="sr-only"
                    />
                    {rotulo}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        </section>

        {/* ─── Passagem de Turno ─── */}
        <section className="bg-white border border-[#e2e7ee] rounded-xl shadow-sm flex flex-col">
          <header className="px-5 py-4 border-b border-[#e2e7ee] flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-[#113366] uppercase tracking-wider">
                Passagem de Turno
              </h2>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Uma por linha. É o que não terminou e passa adiante.
              </p>
            </div>
            <span className="rounded-full bg-orange-50 text-orange-700 text-xs font-bold px-2.5 py-1 tabular-nums">
              {pendencias.length}
            </span>
          </header>
          <div className="p-5 flex-1">
            {/*
                Resumo do que já foi preenchido no Informe, escrito aqui para não
                obrigar ninguém a repetir a mesma informação na lista. É leitura:
                os campos do Informe são a fonte, e editar esta página não
                desfaz o que foi digitado lá. Aparece e some junto com eles.

                O rótulo "Informe" acima da caixa diz de onde essas linhas
                vieram: sem ele, a caixa aparece solta dentro do cartão e dá a
                sensação de ser uma pendência escrita à mão, justamente o que o
                resumo quer evitar. Mesmo estilo do "Pendências" lá embaixo, e
                some junto com o bloco — não sobra rótulo quando não há nada a
                mostrar.
            */}
            {resumo.length > 0 && (
              <>
                <p className={classeRotulo}>Informe</p>
                <ul className="mb-4 space-y-1 rounded-lg border border-[#e2e7ee] bg-[#f7f9fc] px-3 py-2.5">
                  {resumo.map(({ icone, texto }) => (
                    <li
                      key={texto}
                      className="flex items-baseline gap-2 text-xs text-[#113366] leading-relaxed"
                    >
                      {/* `aria-hidden`: o emoji repete o que o texto já diz, e sem
                        isso um leitor de tela anuncia "rota de registro" antes de
                        "Turno: Turno 1". */}
                      <span aria-hidden="true" className="shrink-0">
                        {icone}
                      </span>
                      <span>{texto}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {/* Rótulo visível: antes era `sr-only`, e aí o campo aparecia na
                tela sem dizer o que era — o leitor de tela ouvia "Passagem de
                Turno", que é o título acima, e quem olhava via só uma caixa. */}
            <label className={classeRotulo} htmlFor="pt-pendencias">
              Pendências
            </label>
            <textarea
              id="pt-pendencias"
              value={pendencias.join("\n")}
              onChange={e => setPendencias(e.target.value.split("\n"))}
              rows={8}
              placeholder={
                "Uma pendência por linha.\nEx.: contagem do picking A parou na posição 42\nEx.: falta confirmar recebimento do lote 8891"
              }
              className="w-full rounded-lg border border-gray-300 bg-gray-50 p-3 text-sm text-[#113366] placeholder:text-gray-400 focus:border-[#ee4d2d] focus:bg-white focus:outline-none resize-y font-medium leading-relaxed"
            />
          </div>
        </section>
      </div>

      {/* ─── Aviso de armazenamento ─── */}
      <p className="mt-4 flex items-center gap-1.5 text-[11px] text-gray-400">
        <UserCheck size={13} />
        Registro salvo apenas neste navegador. Não é enviado a nenhum servidor.
      </p>
    </main>
  );
}
