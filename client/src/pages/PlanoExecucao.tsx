import { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useDroppable } from "@dnd-kit/core";
import { useExecucao } from "@/contexts/ExecucaoContext";
import EditorExecucao, { Editor5W2HCopia } from "@/components/EditorExecucao";
import { PreviaEvidencia } from "@/components/PreviaEvidencia";
import { toast } from "sonner";
import { COLUNAS_KANBAN } from "@shared/planoAcao";
import type { ActionStatus, CardExecucao } from "@shared/planoAcao";

/**
 * Kanban de execução. Cada ação do Plano de Ação 5W2H vira um card, e a coluna do
 * card é o status da ação — o mesmo `ActionStatus` da tabela. Arrastar o card é
 * só outra forma de escrever aquele status, então os dois lugares nunca discordam.
 *
 * Os cards nascem das linhas da matriz, por isso o provider do plano precisa
 * estar montado antes do de execução (ver `ExecucaoContext`).
 */

const CUSTO_VAZIO = "—";

/** "2,5 h" / "1 d". O zero aparece como traço: vazio é mais claro que "0 h". */
function formatarCusto(card: CardExecucao): string {
  if (!card.row.tempo) return CUSTO_VAZIO;
  const numero =
    card.row.tempo % 1 === 0
      ? String(card.row.tempo)
      : String(card.row.tempo).replace(".", ",");
  return `${numero} ${card.row.tempoUnidade === "dias" ? "d" : "h"}`;
}

/** Prefixo dos ids de coluna, para o `over` ser reconhecido mesmo em coluna vazia. */
export const PREFIXO_COLUNA = "coluna:";

/** Monta o id de coluna usado pelo DndContext como alvo de soltura. */
export function idDeColuna(status: ActionStatus): string {
  return `${PREFIXO_COLUNA}${status}`;
}

/**
 * Em qual coluna o card solto caiu.
 *
 * O `over` do dnd-kit pode ser a coluna (`coluna:Pendente`) ou outro card, já que
 * o cursor costuma estar sobre um card e não sobre o espaço vazio acima dele. Nos
 * dois casos a resposta é a mesma: um status, ou `null` se a soltura não foi
 * sobre nada do quadro.
 *
 * Isolada do componente de propósito — é a regra que decide se a execução foi
 * registrada, e ela precisa ser verificável sem navegador.
 */
export function resolverColunaDeDestino(
  overId: string | number | null | undefined,
  cards: readonly CardExecucao[]
): ActionStatus | null {
  if (overId === null || overId === undefined) return null;
  const alvo = String(overId);

  const comoColuna = COLUNAS_KANBAN.find(
    coluna => idDeColuna(coluna.status) === alvo
  );
  if (comoColuna) return comoColuna.status;

  // Soltou sobre outro card: a coluna é a daquele card.
  const cardSobreposto = cards.find(card => card.id === alvo);
  return cardSobreposto?.row.status ?? null;
}

/** Uma linha de detalhe do card. Some quando o campo está vazio. */
function Linha({ icone, children }: { icone: string; children: string }) {
  if (!children) return null;
  return (
    <p className="flex gap-1.5 text-[11px] leading-snug text-slate-600">
      <span aria-hidden="true" className="shrink-0">
        {icone}
      </span>
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}

function Cartao({
  card,
  aoAbrirDetalhe,
  aoDuplicar,
  previa = false,
}: {
  card: CardExecucao;
  aoAbrirDetalhe: (card: CardExecucao) => void;
  aoDuplicar: (card: CardExecucao) => void;
  /**
   * Cópia que segue o cursor. Os botões somem nela: o card do `DragOverlay` é só
   * imagem, então um "Duplicar" ali clicaria sem nenhum efeito visível.
   */
  previa?: boolean;
}) {
  return (
    <article
      className={`rounded-lg border border-slate-200 bg-white p-3 shadow-sm ${
        previa ? "rotate-2 shadow-lg ring-2 ring-orange-500" : ""
      }`}
    >
      <h3 className="text-xs font-bold leading-snug text-[#113366]">
        {card.row.title || "Sem título"}
      </h3>
      <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        {card.groupName}
        {card.duplicado && <span className="ml-1 text-amber-600">· cópia</span>}
      </p>

      <div className="mt-2 space-y-1">
        <Linha icone="🎯">{card.row.what}</Linha>
        <Linha icone="📍">{card.row.where}</Linha>
        <Linha icone="👤">{card.row.who}</Linha>
      </div>

      {/* Barra de progresso só aparece quando o card foi começado: um card em 0%
          não diz nada e só competiria com o texto por espaço. */}
      {card.execucao.progresso > 0 && (
        <div className="mt-2" title={`${card.execucao.progresso}% concluído`}>
          <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-orange-500 transition-[width]"
              style={{ width: `${card.execucao.progresso}%` }}
            />
          </div>
        </div>
      )}

      {/* Miniatura da evidência. Só aparece se o link for de imagem — o próprio
          componente decide — e abre o original num clique, então o card continua
          leve e não precisa carregar a foto em tamanho grande. */}
      {card.execucao.evidencia.trim() && (
        <div className="mt-2">
          <PreviaEvidencia evidencia={card.execucao.evidencia} tamanho="mini" />
        </div>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
          ⏱ {formatarCusto(card)}
        </span>
        {card.row.when && (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
            🗓 {card.row.when}
          </span>
        )}
        {!previa && (
          <>
            <button
              onClick={() => aoDuplicar(card)}
              // Os botões ficam dentro da área arrastável do card. Sem parar a
              // propagação do pointerdown, o arrasto começaria antes do clique e
              // a duplicação nunca aconteceria.
              onPointerDown={e => e.stopPropagation()}
              className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 transition-colors hover:bg-slate-100 hover:text-[#ee4d2d]"
              title={`Duplicar este card (não altera o plano de ação) — ${card.row.title || "ação"}`}
              aria-label={`Duplicar o card ${card.row.title || "sem título"}`}
            >
              ⧉
            </button>
            <button
              onClick={() => aoAbrirDetalhe(card)}
              onPointerDown={e => e.stopPropagation()}
              className="ml-auto rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 transition-colors hover:bg-slate-100 hover:text-[#ee4d2d]"
              title={`Acompanhar a execução — ${card.row.title || "ação"}`}
              aria-label={`Editar execução de ${card.row.title || "sem título"}`}
            >
              Editar
            </button>
          </>
        )}
      </div>
    </article>
  );
}

/** O card arrastável. `useSortable` dá a posição e o estado de arrasto. */
function CartaoArrastavel({
  card,
  aoAbrirDetalhe,
  aoDuplicar,
}: {
  card: CardExecucao;
  aoAbrirDetalhe: (c: CardExecucao) => void;
  aoDuplicar: (c: CardExecucao) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: card.id });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? "opacity-40" : undefined}
    >
      <div
        {...attributes}
        {...listeners}
        className="cursor-grab touch-none active:cursor-grabbing"
        // Os botões ficam dentro da área arrastável; o clique deles é isolado no
        // próprio botão, aqui basta o onClick não subir para virar arrasto.
        onClick={e => e.stopPropagation()}
      >
        <Cartao
          card={card}
          aoAbrirDetalhe={aoAbrirDetalhe}
          aoDuplicar={aoDuplicar}
        />
      </div>
    </li>
  );
}

/**
 * Registra a coluna como área de soltura. Compara o `isOver` para acender um
 * contorno: é o feedback que diz ao usuário que o card vai cair ali.
 */
function ColunaDroppavel({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={`flex min-h-[7rem] flex-col rounded-b-xl transition-shadow ${isOver ? "ring-2 ring-orange-500" : ""}`}
    >
      {children}
    </div>
  );
}

function Coluna({
  status,
  titulo,
  emoji,
  classes,
  cards,
  aoAbrirDetalhe,
  aoDuplicar,
}: {
  status: ActionStatus;
  titulo: string;
  emoji: string;
  classes: string;
  cards: CardExecucao[];
  aoAbrirDetalhe: (card: CardExecucao) => void;
  aoDuplicar: (card: CardExecucao) => void;
}) {
  return (
    <section
      className={`flex min-w-0 flex-col rounded-xl border-t-4 ${classes}`}
      aria-label={titulo}
    >
      {/* A coluna inteira é alvo de soltura, não só os cards: sem isto, soltar
          numa coluna vazia — ou no espaço abaixo do último card — não teria onde
          cair. `useDroppable` é mais barato que tornar a coluna um card. */}
      <ColunaDroppavel id={idDeColuna(status)}>
        <header className="flex items-center justify-between gap-2 px-3 py-2.5">
          <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider">
            <span aria-hidden="true">{emoji}</span>
            {titulo}
          </h2>
          <span className="rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-bold tabular-nums">
            {cards.length}
          </span>
        </header>

        {/* min-h dá a área de destino mesmo vazia: sem isso não haveria onde soltar
          o card que vem de outra coluna. */}
        <SortableContext
          items={cards.map(card => card.id)}
          strategy={verticalListSortingStrategy}
        >
          <ul className="flex min-h-[7rem] flex-1 flex-col gap-2 px-2 pb-3">
            {cards.map(card => (
              <CartaoArrastavel
                key={card.id}
                card={card}
                aoAbrirDetalhe={aoAbrirDetalhe}
                aoDuplicar={aoDuplicar}
              />
            ))}
            {cards.length === 0 && (
              <li className="rounded-lg border border-dashed border-current/30 px-3 py-6 text-center text-[11px] opacity-70">
                Arraste um card para cá
              </li>
            )}
          </ul>
        </SortableContext>
      </ColunaDroppavel>
    </section>
  );
}

/** Detalhe em diálogo: o 5W2H completo da ação, que não cabe no card. */
function DetalheCard({
  card,
  onClose,
}: {
  card: CardExecucao;
  onClose: () => void;
}) {
  const campos: ReadonlyArray<[string, string]> = [
    ["O quê (What)", card.row.what],
    ["Por quê (Why)", card.row.why],
    ["Onde (Where)", card.row.where],
    ["Quando (When)", card.row.when],
    ["Quem (Who)", card.row.who],
    ["Como (How)", card.row.how],
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Detalhe da ação ${card.row.title || ""}`}
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-white p-5 shadow-xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#113366]">
              {card.row.title || "Sem título"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">{card.groupName}</p>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 text-slate-400 transition-colors hover:text-red-500"
            aria-label="Fechar detalhe"
          >
            ×
          </button>
        </div>

        {/* A cópia mostra o 5W2H editável e dispensa a lista de leitura: mostrar
            os mesmos campos duas vezes, um copiado e outro editável, só
            duplicaria o texto na tela. */}
        {card.duplicado ? (
          <Editor5W2HCopia card={card} />
        ) : (
          <>
            <p className="mt-4 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              <span aria-hidden="true">🔒</span> Do plano de ação — somente
              leitura
            </p>
            <dl className="mt-2 space-y-3">
              {campos.map(([rotulo, valor]) => (
                <div
                  key={rotulo}
                  className="grid gap-1 sm:grid-cols-[9rem_1fr] sm:gap-3"
                >
                  <dt className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    {rotulo}
                  </dt>
                  <dd className="text-sm text-slate-700">
                    {valor || <span className="text-slate-400">—</span>}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 text-xs text-slate-600">
          <span className="rounded bg-slate-100 px-2 py-1 font-bold">
            ⏱ {formatarCusto(card)}
          </span>
          {card.execucao.progresso > 0 && (
            <span className="rounded bg-orange-50 px-2 py-1 font-bold text-orange-700">
              {card.execucao.progresso}% concluído
            </span>
          )}
          {card.row.observations && (
            <span className="italic text-slate-500">
              {card.row.observations}
            </span>
          )}
        </div>

        <EditorExecucao card={card} />
      </div>
    </div>
  );
}

export default function PlanoExecucao() {
  const {
    todosOsCards: cards,
    cardsDaMatriz,
    duplicados,
    moverCard,
    duplicarCard,
    contagemPorStatus,
  } = useExecucao();
  const [arrastando, setArrastando] = useState<CardExecucao | null>(null);
  // Guarda só o *id*, não o card. Guardar o objeto congelaria o diálogo: ele é um
  // input controlado, e digitar na nota reescreve o estado do context — que geraria
  // um card novo, mas o `detalhe` continuaria apontando para o antigo, e o texto
  // digitado nunca apareceria. Buscando o card por id a cada render, o diálogo
  // acompanha o estado vivo; de quebra, ele fecha sozinho se o card sumir.
  const [detalheId, setDetalheId] = useState<string | null>(null);

  // Distância de 6px evita que o clique simples vire arrasto — sem isso, clicar
  // num card para ler dispararia o sortable.
  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 6 },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // O array de cards só muda quando o conteúdo muda; com o memo, arrastar (que
  // mexe apenas em `arrastando`) não refaz as listas das quatro colunas.
  const porStatus = useMemo(() => {
    const mapa = new Map<ActionStatus, CardExecucao[]>();
    for (const coluna of COLUNAS_KANBAN) mapa.set(coluna.status, []);
    for (const card of cards) {
      const lista = mapa.get(card.row.status);
      if (lista) lista.push(card);
    }
    return mapa;
  }, [cards]);

  /**
   * O card do diálogo, relido do estado a cada render. Se ele não existir mais —
   * a cópia foi removida enquanto o diálogo estava aberto — o `?? null` faz o
   * diálogo fechar, em vez de deixar um formulário órfão na tela.
   */
  const detalhe = detalheId
    ? (cards.find(card => card.id === detalheId) ?? null)
    : null;

  const aoAbrirDetalhe = (card: CardExecucao) => setDetalheId(card.id);

  /**
   * Duplica o card dentro do quadro. Nada é escrito no plano de ação: a cópia é
   * uma foto do 5W2H com acompanhamento próprio, marcada como `duplicado`, e por
   * isso some do quadro assim que o card de origem sai da matriz.
   */
  const aoDuplicar = (card: CardExecucao) => {
    duplicarCard(card);
    toast.success(
      `Card "${card.row.title || "sem título"}" duplicado. O plano de ação não foi alterado.`
    );
  };

  const aoTerminarArrasto = (evento: DragEndEvent) => {
    setArrastando(null);

    const origem = cards.find(card => card.id === evento.active.id);
    const destino = resolverColunaDeDestino(evento.over?.id, cards);
    if (!origem || !destino) return;

    // Mesma coluna: o card pode ter mudado de lugar dentro dela, e o quadro não
    // guarda ordem manual — não há o que gravar.
    if (destino === origem.row.status) return;

    moverCard(origem.id, destino);
  };

  return (
    <main className="page-shell max-w-[1600px] mx-auto px-4 sm:px-6 py-6">
      <div className="bg-white p-6 rounded-lg shadow-md border border-slate-200">
        <div className="mb-5">
          <div className="eyebrow mb-2">
            <span className="eyebrow-dot" /> GESTÃO DE TURNO{" "}
            <span className="eyebrow-separator">/</span> PLANO DE EXECUÇÃO
          </div>
          <h1 className="text-xl font-bold text-[#113366]">
            Plano de Execução <em>5W2H</em> - Inventário Fulfillment
          </h1>
          <p className="mt-2 max-w-3xl text-xs text-slate-500">
            Cada ação cadastrada no <strong>Plano de Ação</strong> aparece aqui
            como um card. Arraste o card entre as colunas para mudar o status —
            a tabela 5W2H acompanha a mesma mudança. O{" "}
            <strong>5W2H do card é somente leitura</strong>: o texto vem da
            matriz e não é reescrito aqui. Use <strong>Editar</strong> para
            registrar nota de acompanhamento, evidência e progresso, e{" "}
            <strong>⧉</strong> para repetir um card — a cópia existe apenas
            neste quadro e não altera o plano de ação.
          </p>
        </div>

        {cards.length === 0 ? (
          <div className="rounded-lg border border-orange-200 bg-orange-50 p-6 text-xs text-orange-800">
            ⚠️ <strong>Nenhuma ação para executar.</strong> Cadastre as ações no{" "}
            <strong>Plano de Ação 5W2H</strong> e elas aparecem aqui
            automaticamente.
          </div>
        ) : (
          <DndContext
            sensors={sensores}
            collisionDetection={closestCorners}
            onDragStart={(evento: DragStartEvent) =>
              setArrastando(
                cards.find(card => card.id === evento.active.id) ?? null
              )
            }
            onDragCancel={() => setArrastando(null)}
            onDragEnd={aoTerminarArrasto}
          >
            {/* grid em vez de flex: as 4 colunas dividem a largura por igual e
                não encolhem de forma desigual conforme o conteúdo. */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {COLUNAS_KANBAN.map(coluna => (
                <Coluna
                  key={coluna.status}
                  status={coluna.status}
                  titulo={coluna.titulo}
                  emoji={coluna.emoji}
                  classes={coluna.classes}
                  cards={porStatus.get(coluna.status) ?? []}
                  aoAbrirDetalhe={aoAbrirDetalhe}
                  aoDuplicar={aoDuplicar}
                />
              ))}
            </div>

            {/* O card segue o cursor por cima de tudo; o de baixo continua no
                lugar, apagado, para não haver "buraco" na coluna de origem. */}
            <DragOverlay>
              {arrastando ? (
                <Cartao
                  card={arrastando}
                  aoAbrirDetalhe={aoAbrirDetalhe}
                  aoDuplicar={aoDuplicar}
                  previa
                />
              ) : null}
            </DragOverlay>
          </DndContext>
        )}

        <p className="mt-4 border-t border-slate-200 pt-3 text-xs text-slate-600">
          {cardsDaMatriz.length}{" "}
          {cardsDaMatriz.length === 1 ? "ação do plano" : "ações do plano"}
          {duplicados.length > 0 && (
            <>
              {" "}
              · {duplicados.length}{" "}
              {duplicados.length === 1 ? "cópia" : "cópias"} só neste quadro
            </>
          )}{" "}
          ·{" "}
          <strong className="text-[#ee4d2d]">
            {contagemPorStatus("Concluído")}
          </strong>{" "}
          concluídas · {contagemPorStatus("Atrasado")} atrasadas
        </p>
      </div>

      {detalhe && (
        <DetalheCard card={detalhe} onClose={() => setDetalheId(null)} />
      )}
    </main>
  );
}
