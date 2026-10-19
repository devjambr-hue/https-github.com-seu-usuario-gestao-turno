import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { TextareaHTMLAttributes } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePlanoAcao } from "@/contexts/PlanoAcaoContext";
import type { ActionPlan5W2H, ActionStatus, UnidadeTempo } from "@shared/planoAcao";

type Campo5W2H = "what" | "why" | "where" | "when" | "who" | "how";

/**
 * Os 6 campos de texto do 5W2H numa fonte só, para a ordem ser sempre a mesma.
 * Todos entram na mesma linha da tabela, na ordem canônica do 5W2H.
 */
const CAMPOS_5W2H: ReadonlyArray<{ chave: Campo5W2H; titulo: string; dica: string }> = [
  { chave: "what", titulo: "O quê (What)", dica: "Ação concreta que será executada" },
  { chave: "why", titulo: "Por quê (Why)", dica: "Risco, motivo ou ganho esperado" },
  { chave: "where", titulo: "Onde (Where)", dica: "Zona, rua, CD ou área" },
  { chave: "when", titulo: "Quando (When)", dica: "Frequência, janela ou prazo" },
  { chave: "who", titulo: "Quem (Who)", dica: "Responsável e equipe" },
  { chave: "how", titulo: "Como (How)", dica: "Procedimento, ferramenta ou padrão" },
];

const UNIDADES_TEMPO: ReadonlyArray<{ valor: UnidadeTempo; sigla: string; titulo: string }> = [
  { valor: "horas", sigla: "h", titulo: "Horas" },
  { valor: "dias", sigla: "d", titulo: "Dias" },
];

/**
 * Mantém a altura do textarea igual à do conteúdo: o campo cresce a cada linha
 * digitada, então nada do que foi preenchido fica escondido atrás de uma caixa
 * de altura fixa.
 *
 * Além do valor, re-mede quando o campo muda de largura (janela redimensionada,
 * celular girado, grade refluindo), senão o texto quebraria diferente da altura
 * calculada.
 */
function useAlturaAutomatica(value: string) {
  const ref = useRef<HTMLTextAreaElement>(null);

  const medir = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useLayoutEffect(medir, [medir, value]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(medir);
    observer.observe(el);
    window.addEventListener("resize", medir);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", medir);
    };
  }, [medir]);

  return ref;
}

type CampoTextoProps = {
  value: string;
  onChange: (valor: string) => void;
  placeholder?: string;
  /** Abre a edição em janela larga. Ausente = o campo não oferece a opção. */
  onAbrirLargo?: () => void;
} & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange" | "placeholder" | "className">;

function CampoTexto({ value, onChange, placeholder, onAbrirLargo, ...resto }: CampoTextoProps) {
  const ref = useAlturaAutomatica(value);
  return (
    <textarea
      {...resto}
      ref={ref}
      rows={1}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onDoubleClick={onAbrirLargo}
      title={onAbrirLargo ? "Clique duas vezes para editar em janela larga" : undefined}
      className="w-full min-h-[30px] resize-none rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-xs leading-snug text-slate-700 whitespace-pre-wrap break-words focus:border-orange-500 focus:bg-white focus:outline-none"
    />
  );
}

/**
 * Edição do mesmo campo em janela larga, para quando o texto não cabe na célula
 * estreita da tabela. O rascunho vive só aqui: "Cancelar" descarta e "Salvar"
 * devolve o texto ao campo.
 */
function ModalTexto({
  titulo,
  descricao,
  valorInicial,
  onConfirmar,
  onCancelar,
}: {
  titulo: string;
  descricao: string;
  valorInicial: string;
  onConfirmar: (valor: string) => void;
  onCancelar: () => void;
}) {
  const [rascunho, setRascunho] = useState(valorInicial);

  return (
    <Dialog
      open
      onOpenChange={(aberto) => {
        // Esc e clique no fundo passam por aqui.
        if (!aberto) onCancelar();
      }}
    >
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{descricao}</DialogDescription>
        </DialogHeader>
        <textarea
          autoFocus
          value={rascunho}
          onChange={(e) => setRascunho(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              onConfirmar(rascunho);
            }
          }}
          className="min-h-[45vh] w-full resize-y rounded border border-slate-300 bg-slate-50 p-3 text-sm leading-relaxed text-slate-800 focus:border-orange-500 focus:bg-white focus:outline-none"
        />
        <DialogFooter>
          <span className="mr-auto self-center text-xs text-slate-500">
            Ctrl+Enter salva · Esc cancela
          </span>
          <button
            onClick={onCancelar}
            className="rounded border border-slate-300 bg-white px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-700 transition-colors hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            onClick={() => onConfirmar(rascunho)}
            className="rounded bg-orange-600 px-3 py-2 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-orange-700"
          >
            Salvar
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Uma linha da matriz 5W2H com todos os campos na mesma linha. As células usam
 * textareas que crescem com o texto, então a altura da linha acompanha o
 * conteúdo mais longo dela — o texto fica visível sem abrir nada.
 */
function Linha5W2H({
  plan,
  indice,
  rotulo,
  onChangeField,
  onAbrirLargo,
  onRemoveRow,
}: {
  plan: ActionPlan5W2H;
  indice: number;
  rotulo: string;
  onChangeField: <K extends keyof ActionPlan5W2H>(id: string, field: K, value: ActionPlan5W2H[K]) => void;
  onAbrirLargo: (campo: Campo5W2H) => void;
  onRemoveRow: (id: string) => void;
}) {
  return (
    // Padding, bordas e vertical-align vêm de .w2h-tabela no index.css, porque as
    // regras globais de table/th/td são unlayered e vencem utilitários do Tailwind.
    <tr className="hover:bg-slate-50 transition-colors">
      <td className="font-bold text-slate-400 bg-slate-50/50">{indice + 1}</td>
      {CAMPOS_5W2H.map((campo) => (
        <td key={campo.chave}>
          <CampoTexto
            value={plan[campo.chave]}
            onChange={(valor) => onChangeField(plan.id, campo.chave, valor)}
            onAbrirLargo={() => onAbrirLargo(campo.chave)}
            placeholder={campo.dica}
            aria-label={`${campo.titulo} — ${rotulo}, linha ${indice + 1}`}
          />
        </td>
      ))}
      {/* Custo é tempo, não dinheiro: o número sozinho não diz se são 4 horas ou
          4 dias, então a unidade vai ao lado dele, sempre visível. */}
      <td>
        <div className="flex items-center gap-1">
          <input
            type="number"
            step="0.5"
            min="0"
            value={plan.tempo}
            onChange={(e) => onChangeField(plan.id, "tempo", Number(e.target.value))}
            className="min-w-0 flex-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-xs text-slate-700 focus:border-orange-500 focus:bg-white focus:outline-none"
            aria-label={`Custo Tempo de Execução — ${rotulo}, linha ${indice + 1}`}
          />
          <select
            value={plan.tempoUnidade}
            onChange={(e) => onChangeField(plan.id, "tempoUnidade", e.target.value as UnidadeTempo)}
            className="shrink-0 rounded border border-slate-200 bg-white px-1 py-1 text-[10px] font-bold uppercase text-slate-600 focus:border-orange-500 focus:outline-none"
            aria-label={`Unidade do custo tempo — ${rotulo}, linha ${indice + 1}`}
          >
            {UNIDADES_TEMPO.map((unidade) => (
              <option key={unidade.valor} value={unidade.valor} title={unidade.titulo}>
                {unidade.sigla}
              </option>
            ))}
          </select>
        </div>
      </td>
      <td>
        <select
          value={plan.status}
          onChange={(e) => onChangeField(plan.id, "status", e.target.value as ActionStatus)}
          className="w-full rounded border border-slate-200 bg-white px-1.5 py-1 text-xs font-bold focus:border-orange-500 focus:outline-none"
          aria-label={`Status — ${rotulo}, linha ${indice + 1}`}
        >
          <option value="Pendente">⏳ Pendente</option>
          <option value="Em Andamento">🚀 Em Andamento</option>
          <option value="Concluído">✅ Concluído</option>
          <option value="Atrasado">⚠️ Atrasado</option>
        </select>
      </td>
      <td>
        <button
          onClick={() => onRemoveRow(plan.id)}
          className="text-slate-400 hover:text-red-500 transition-colors p-0.5 rounded leading-none"
          title="Remover linha"
          aria-label={`Remover linha ${indice + 1} de ${rotulo}`}
        >
          ×
        </button>
      </td>
    </tr>
  );
}

/** A tabela 5W2H de um bloco, com o total e o botão de somar ação. */
function Tabela5W2H({
  rows,
  rotulo,
  onAddRow,
  onChangeField,
  onRemoveRow,
}: {
  rows: ActionPlan5W2H[];
  rotulo: string;
  onAddRow: () => void;
  onChangeField: <K extends keyof ActionPlan5W2H>(id: string, field: K, value: ActionPlan5W2H[K]) => void;
  onRemoveRow: (id: string) => void;
}) {
  // Qual campo está em edição larga agora. Guarda só a referência (id + chave):
  // o texto vive na linha, então cancelar é simplesmente descartar o rascunho.
  const [largo, setLargo] = useState<{ rowId: string; campo: Campo5W2H } | null>(null);

  const linhaDoLargo = largo ? rows.find((plan) => plan.id === largo.rowId) : undefined;
  const campoDoLargo = largo ? CAMPOS_5W2H.find((campo) => campo.chave === largo.campo) : undefined;
  const indiceDoLargo = largo ? rows.findIndex((plan) => plan.id === largo.rowId) : -1;

  return (
    <>
      <div className="overflow-x-auto rounded-t-lg border border-slate-200">
        <table className="w2h-tabela">
          {/* Com table-layout: fixed, a largura das colunas sai daqui e não dos
              th. As 4 colunas curtas recebem px exatos e as 6 de texto ficam sem
              largura declarada, então o navegador reparte o que sobrar entre
              elas por igual — é o que faz o texto ter espaço de verdade. */}
          <colgroup>
            <col className="w-7" />
            <col span={6} />
            <col className="w-24" />
            <col className="w-26" />
            <col className="w-7" />
          </colgroup>
          <thead>
            <tr>
              <th className="w-7">#</th>
              {CAMPOS_5W2H.map((campo) => (
                <th key={campo.chave}>{campo.titulo}</th>
              ))}
              <th>Custo Tempo</th>
              <th>Status</th>
              <th className="w-7"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((plan, index) => (
              <Linha5W2H
                key={plan.id}
                plan={plan}
                indice={index}
                rotulo={rotulo}
                onChangeField={onChangeField}
                onAbrirLargo={(campo) => setLargo({ rowId: plan.id, campo })}
                onRemoveRow={() => onRemoveRow(plan.id)}
              />
            ))}
          </tbody>
        </table>
      </div>

      {largo && linhaDoLargo && campoDoLargo && (
        <ModalTexto
          titulo={campoDoLargo.titulo}
          descricao={`${rotulo}, linha ${indiceDoLargo + 1}`}
          valorInicial={linhaDoLargo[largo.campo]}
          onCancelar={() => setLargo(null)}
          onConfirmar={(valor) => {
            onChangeField(largo.rowId, largo.campo, valor);
            setLargo(null);
          }}
        />
      )}

      {/* Sem total aqui: o custo é tempo e cada ação tem unidade própria, então
          somar "4h + 2d" não produz um número que signifique algo. A contagem de
          ações já aparece na etiqueta do cabeçalho do plano. */}
      <div className="pt-3">
        <button
          onClick={onAddRow}
          className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs py-2 px-3 rounded transition-colors uppercase tracking-wider shadow-sm"
        >
          + Adicionar ação
        </button>
      </div>
    </>
  );
}

export default function PlanoAcao() {
  // O estado mora no context e não na página: é o Kanban de execução que lê as
  // mesmas ações, e duas cópias do mesmo dado divergiriam assim que uma delas
  // mudasse. Ver PlanoAcaoContext.
  const {
    groups,
    addGroup: handleAddGroup,
    addRow: handleAddRow,
    removeRow: handleRemoveRow,
    removeGroup: handleRemoveGroup,
    clearAll: handleClearAll,
    changeGroupField: handleGroupFieldChange,
    changeRowField: handleRowFieldChange,
  } = usePlanoAcao();

  return (
    <main className="page-shell max-w-[1600px] mx-auto px-4 sm:px-6 py-6">
      <div className="bg-white p-6 rounded-lg shadow-md border border-slate-200">
        <div className="mb-6">
          <div className="eyebrow mb-2">
            <span className="eyebrow-dot" /> GESTÃO DE TURNO <span className="eyebrow-separator">/</span> PLANO DE AÇÃO
          </div>
          <h1 className="text-xl font-bold text-[#113366]">
            Plano de Ação <em>5W2H</em> - Inventário Fulfillment
          </h1>
          <p className="mt-2 max-w-3xl text-xs text-slate-500">
            Cada plano tem o seu próprio objetivo, líder executor e team/turno, com a tabela 5W2H das
            ações logo abaixo. Todos os campos ficam na mesma linha, e cada célula cresce com o
            texto digitado. Quando o texto for comprido demais para a célula,{" "}
            <strong>clique duas vezes</strong> no campo para editá-lo em uma janela larga. A coluna{" "}
            <strong>Custo Tempo</strong> é o esforço da ação, em horas ou dias — a unidade fica
            ao lado do número em cada linha. Use <strong>+ Adicionar</strong> para criar um plano
            novo; dentro de um plano, <strong>+ Adicionar ação</strong> soma mais uma linha à
            tabela dele.
          </p>
        </div>

        {groups.map((group, groupIndex) => {
          const nomePadrao = `Plano de Ação ${groupIndex + 1}`;
          const rotulo = group.name.trim() || nomePadrao;
          const totalAcoes = group.rows.length;
          return (
            <section
              key={group.id}
              className="mb-6 border border-slate-200 rounded-lg overflow-hidden last:mb-0"
              aria-label={rotulo}
            >
              <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-slate-50 border-b border-slate-200">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <h2 className="min-w-0 flex-1 max-w-md">
                    <input
                      type="text"
                      value={group.name}
                      onChange={(e) => handleGroupFieldChange(group.id, "name", e.target.value)}
                      placeholder={nomePadrao}
                      aria-label={`Nome do ${rotulo}`}
                      className="w-full bg-transparent border-b border-dashed border-slate-300 text-xs font-extrabold uppercase tracking-wider text-[#113366] placeholder:text-slate-400 focus:border-[#ee4d2d] focus:outline-none"
                    />
                  </h2>
                  <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600 whitespace-nowrap">
                    {totalAcoes} {totalAcoes === 1 ? "ação" : "ações"}
                  </span>
                </div>
                <button
                  onClick={() => handleRemoveGroup(group.id)}
                  className="text-slate-400 hover:text-red-500 transition-colors text-xs font-semibold"
                  title={`Remover ${rotulo}`}
                >
                  Remover plano
                </button>
              </header>

              <div className="p-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                      Objetivo
                    </label>
                    <input
                      type="text"
                      value={group.goal}
                      onChange={(e) => handleGroupFieldChange(group.id, "goal", e.target.value)}
                      className="w-full p-2 border border-slate-300 rounded text-sm bg-slate-50 focus:bg-white focus:outline-none focus:border-orange-600"
                      aria-label={`Objetivo — ${rotulo}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                      Líder Executor
                    </label>
                    <input
                      type="text"
                      value={group.owner}
                      onChange={(e) => handleGroupFieldChange(group.id, "owner", e.target.value)}
                      className="w-full p-2 border border-slate-300 rounded text-sm bg-slate-50 focus:bg-white focus:outline-none focus:border-orange-600"
                      aria-label={`Líder Executor — ${rotulo}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                      Team/Turno
                    </label>
                    <input
                      type="text"
                      value={group.team}
                      onChange={(e) => handleGroupFieldChange(group.id, "team", e.target.value)}
                      className="w-full p-2 border border-slate-300 rounded text-sm bg-slate-50 focus:bg-white focus:outline-none focus:border-orange-600"
                      aria-label={`Team/Turno — ${rotulo}`}
                    />
                  </div>
                </div>

                <Tabela5W2H
                  rows={group.rows}
                  rotulo={rotulo}
                  onAddRow={() => handleAddRow(group.id)}
                  onChangeField={(rowId, field, value) => handleRowFieldChange(group.id, rowId, field, value)}
                  onRemoveRow={(rowId) => handleRemoveRow(group.id, rowId)}
                />
              </div>
            </section>
          );
        })}

        {groups.length === 0 && (
          <div className="p-4 bg-orange-50 border border-orange-200 text-xs text-orange-800 rounded-lg">
            ⚠️ <strong>Atenção:</strong> Nenhum plano de controle de inventário ativo. O estoque do fulfillment pode
            gerar furos sem auditoria cíclica!
          </div>
        )}

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pt-6 mt-2 border-t border-slate-200">
          <button
            onClick={handleAddGroup}
            className="bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs py-2.5 px-4 rounded shadow-sm flex items-center gap-1 transition-colors uppercase tracking-wider"
          >
            + Adicionar
          </button>
          <div className="flex items-center gap-3">
            <button
              onClick={handleClearAll}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs py-2.5 px-4 rounded transition-colors uppercase tracking-wider shadow-sm"
            >
              Zerar Matriz de Ação
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
