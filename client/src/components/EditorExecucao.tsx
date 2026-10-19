import { useState } from "react";
import type {
  ActionPlan5W2H,
  ActionStatus,
  CardExecucao,
  UnidadeTempo,
} from "@shared/planoAcao";
import { COLUNAS_KANBAN } from "@shared/planoAcao";
import { useExecucao } from "@/contexts/ExecucaoContext";
import { PreviaEvidencia } from "@/components/PreviaEvidencia";

/**
 * Edição do acompanhamento de um card.
 *
 * Só aparece dentro do diálogo de detalhe, e só toca campos de execução — nota,
 * evidência e progresso. Não há um único campo de 5W2H editável aqui: o card é
 * uma leitura da matriz, e é por isso que digitar neste formulário não pode
 * apagar o que foi planejado na tabela.
 *
 * A exceção é a cópia, tratada em `Editor5W2HCopia` logo abaixo: ela não tem
 * linha no plano, então o 5W2H dela é dela mesmo.
 */

const ROTULOS: ReadonlyArray<{
  campo: "nota" | "evidencia";
  rotulo: string;
  dica: string;
  multilinha: boolean;
}> = [
  {
    campo: "nota",
    rotulo: "Nota de acompanhamento",
    dica: "O que travou, o que foi feito, qual o próximo passo",
    multilinha: true,
  },
  {
    campo: "evidencia",
    rotulo: "Evidência",
    dica: "Link de foto, relatório, planilha ou protocolo",
    multilinha: false,
  },
];

export default function EditorExecucao({ card }: { card: CardExecucao }) {
  const { editarCard, removerDuplicado } = useExecucao();
  const [confirmandoRemocao, setConfirmandoRemocao] = useState(false);

  return (
    <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
          Acompanhamento da execução
        </h3>
        {card.duplicado && (
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
            Cópia — não vai para o plano
          </span>
        )}
      </div>

      {ROTULOS.map(({ campo, rotulo, dica, multilinha }) => (
        <div key={campo}>
          <label
            htmlFor={`${card.id}-${campo}`}
            className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500"
          >
            {rotulo}
          </label>
          {multilinha ? (
            <textarea
              id={`${card.id}-${campo}`}
              value={card.execucao[campo]}
              onChange={e => editarCard(card.id, campo, e.target.value)}
              rows={3}
              placeholder={dica}
              className="w-full resize-y rounded border border-slate-300 bg-slate-50 p-2 text-xs leading-relaxed text-slate-700 focus:border-orange-500 focus:bg-white focus:outline-none"
            />
          ) : (
            <input
              id={`${card.id}-${campo}`}
              type="text"
              value={card.execucao[campo]}
              onChange={e => editarCard(card.id, campo, e.target.value)}
              placeholder={dica}
              className="w-full rounded border border-slate-300 bg-slate-50 p-2 text-xs text-slate-700 focus:border-orange-500 focus:bg-white focus:outline-none"
            />
          )}
        </div>
      ))}

      {/* Só aparece quando `imagemDaEvidencia` confirma que o link é de imagem.
          No campo acima pode entrar protocolo ou planilha, e nesses casos não há
          o que exibir. */}
      <PreviaEvidencia evidencia={card.execucao.evidencia} />

      <div>
        <label
          htmlFor={`${card.id}-progresso`}
          className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500"
        >
          Progresso — {card.execucao.progresso}%
        </label>
        <input
          id={`${card.id}-progresso`}
          type="range"
          min={0}
          max={100}
          step={5}
          value={card.execucao.progresso}
          onChange={e =>
            editarCard(card.id, "progresso", Number(e.target.value))
          }
          className="w-full accent-orange-600"
        />
      </div>

      {card.duplicado && (
        <div className="border-t border-slate-100 pt-3">
          {confirmandoRemocao ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="mr-auto text-xs text-slate-600">
                Remover esta cópia? O plano de ação não é afetado.
              </p>
              <button
                onClick={() => setConfirmandoRemocao(false)}
                className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-600 transition-colors hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                onClick={() => removerDuplicado(card.id)}
                className="rounded bg-red-600 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white transition-colors hover:bg-red-700"
              >
                Remover cópia
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmandoRemocao(true)}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 transition-colors hover:border-red-300 hover:text-red-600"
            >
              Remover cópia
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Os campos de texto do 5W2H, na ordem em que a matriz os apresenta. */
const CAMPOS_TEXTO: ReadonlyArray<{
  chave: "what" | "why" | "where" | "when" | "who" | "how";
  rotulo: string;
  dica: string;
  multilinha: boolean;
}> = [
  {
    chave: "what",
    rotulo: "O quê (What)",
    dica: "O que será feito",
    multilinha: true,
  },
  {
    chave: "why",
    rotulo: "Por quê (Why)",
    dica: "Por que isso importa",
    multilinha: true,
  },
  {
    chave: "where",
    rotulo: "Onde (Where)",
    dica: "Setor, zona, endereço",
    multilinha: false,
  },
  {
    chave: "when",
    rotulo: "Quando (When)",
    dica: "Prazo ou janela",
    multilinha: false,
  },
  {
    chave: "who",
    rotulo: "Quem (Who)",
    dica: "Responsável",
    multilinha: false,
  },
  {
    chave: "how",
    rotulo: "Como (How)",
    dica: "O passo a passo",
    multilinha: true,
  },
];

const rotuloClasse =
  "mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-slate-500";
const campoClasse =
  "w-full resize-y rounded border border-slate-300 bg-slate-50 p-2 text-xs leading-relaxed text-slate-700 focus:border-orange-500 focus:bg-white focus:outline-none";

/**
 * Edição completa do 5W2H de um card duplicado.
 *
 * Só faz sentido para cópia. Um card de matriz é a linha do plano lida de outro
 * lugar, e editá-lo aqui sobrescreveria o planejamento; por isso o componente
 * não se renderiza para card de matriz e o `editarCopiaDuplicada` no contexto
 * recusa o id de uma linha mesmo se ele chegar.
 *
 * Grava a cada tecla, sem botão de salvar, igual ao acompanhamento: o card no
 * quadro é o rascunho e a cópia não tem lugar nenhum onde ficar esperando
 * confirmação.
 */
export function Editor5W2HCopia({ card }: { card: CardExecucao }) {
  const { editarCopiaDuplicada } = useExecucao();

  if (!card.duplicado) return null;

  const alterar = (mudanca: Partial<Omit<ActionPlan5W2H, "id">>) =>
    editarCopiaDuplicada(card.id, mudanca);

  // O `<input type="number">` entrega string vazia quando o campo é apagado, e
  // `NaN` num card quebraria o `formatarCusto` do quadro. Zero é o valor neutro
  // do custo: vazio é mais claro que "0 h" e o traço aparece na exibição.
  const alterarTempo = (bruto: string) => {
    const numero = Number(bruto);
    alterar({ tempo: Number.isFinite(numero) && numero > 0 ? numero : 0 });
  };

  return (
    <div className="mt-3 space-y-3 rounded border border-amber-200 bg-amber-50/40 p-3">
      <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
        <span aria-hidden="true">✎</span> Cópia editável — não vai para o plano
        de ação
      </p>

      <div>
        <label htmlFor={`${card.id}-title`} className={rotuloClasse}>
          Título da ação
        </label>
        <input
          id={`${card.id}-title`}
          type="text"
          value={card.row.title}
          onChange={e => alterar({ title: e.target.value })}
          placeholder="Ex: Conferir divergência da curva C"
          className="w-full rounded border border-slate-300 bg-white p-2 text-xs font-bold text-[#113366] focus:border-orange-500 focus:outline-none"
        />
      </div>

      {CAMPOS_TEXTO.map(({ chave, rotulo, dica, multilinha }) => (
        <div key={chave}>
          <label htmlFor={`${card.id}-${chave}`} className={rotuloClasse}>
            {rotulo}
          </label>
          {multilinha ? (
            <textarea
              id={`${card.id}-${chave}`}
              rows={2}
              value={card.row[chave]}
              onChange={e => alterar({ [chave]: e.target.value })}
              placeholder={dica}
              className={campoClasse}
            />
          ) : (
            <input
              id={`${card.id}-${chave}`}
              type="text"
              value={card.row[chave]}
              onChange={e => alterar({ [chave]: e.target.value })}
              placeholder={dica}
              className={campoClasse}
            />
          )}
        </div>
      ))}

      <div className="grid gap-3 sm:grid-cols-[1fr_8rem_10rem]">
        <div>
          <label htmlFor={`${card.id}-observations`} className={rotuloClasse}>
            Observações
          </label>
          <input
            id={`${card.id}-observations`}
            type="text"
            value={card.row.observations ?? ""}
            onChange={e => alterar({ observations: e.target.value })}
            placeholder="Contexto adicional"
            className={campoClasse}
          />
        </div>

        <div>
          <label htmlFor={`${card.id}-tempo`} className={rotuloClasse}>
            Custo tempo
          </label>
          <input
            id={`${card.id}-tempo`}
            type="number"
            min={0}
            step="0.5"
            value={card.row.tempo || ""}
            onChange={e => alterarTempo(e.target.value)}
            placeholder="—"
            className="w-full rounded border border-slate-300 bg-slate-50 p-2 text-center text-xs text-slate-700 focus:border-orange-500 focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor={`${card.id}-tempoUnidade`} className={rotuloClasse}>
            Unidade
          </label>
          <select
            id={`${card.id}-tempoUnidade`}
            value={card.row.tempoUnidade}
            onChange={e =>
              alterar({ tempoUnidade: e.target.value as UnidadeTempo })
            }
            className="w-full rounded border border-slate-300 bg-slate-50 p-2 text-xs text-slate-700 focus:border-orange-500 focus:bg-white focus:outline-none"
          >
            <option value="horas">Horas</option>
            <option value="dias">Dias</option>
          </select>
        </div>
      </div>

      {/* O status também é editável aqui: mudar a coluna por arraste continua
          valendo, mas quem está com o diálogo aberto não deveria ter que
          fechar, arrastar e reabrir para corrigir uma cópia. */}
      <div>
        <label htmlFor={`${card.id}-status`} className={rotuloClasse}>
          Status
        </label>
        <select
          id={`${card.id}-status`}
          value={card.row.status}
          onChange={e => alterar({ status: e.target.value as ActionStatus })}
          className="w-full rounded border border-slate-300 bg-slate-50 p-2 text-xs font-bold text-slate-700 focus:border-orange-500 focus:bg-white focus:outline-none"
        >
          {COLUNAS_KANBAN.map(coluna => (
            <option key={coluna.status} value={coluna.status}>
              {coluna.emoji} {coluna.titulo}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
