import React, { useState } from "react";
import type { HeadcountRow, HeadcountRawInput } from "@shared/headcount";
import { normalizarTexto } from "@shared/colaboradorFuncao";
import {
  Plus,
  Trash2,
  RotateCcw,
  Copy,
  Download,
  Pencil,
  Check,
  X,
} from "lucide-react";
import { toast } from "sonner";

interface Props {
  dados: HeadcountRow[];
  dadosBrutos?: HeadcountRawInput[];
  onUpdateRaw?: (dados: HeadcountRawInput[]) => void;
  onReset?: () => void;
  editable?: boolean;
  /**
   * Nomes dos colaboradores do turno aberto, indexados pelo `id` da linha do
   * quadro. Linhas ausentes do mapa não recebem lista (função sem vínculo
   * configurado); linhas presentes com array vazio mostram o aviso de turno
   * sem cadastro.
   */
  nomesPorLinhaId?: Record<string, string[]>;
  /**
   * Chamado quando o usuário adiciona, renomeia ou remove um nome no quadro.
   * Sem este callback, a lista é apenas leitura.
   */
  onNomesChange?: (linhaId: string, nomes: string[]) => void;
}

export const TabelaHeadcount: React.FC<Props> = ({
  dados,
  dadosBrutos,
  onUpdateRaw,
  onReset,
  editable = true,
  nomesPorLinhaId,
  onNomesChange,
}) => {
  const [novoColaborador, setNovoColaborador] = useState("");
  const [novoPrevisto, setNovoPrevisto] = useState("1");
  const [novoPresente, setNovoPresente] = useState("1");
  const [novoAbsenteismo, setNovoAbsenteismo] = useState("0");
  const [mostraFormNovo, setMostraFormNovo] = useState(false);
  /**
   * Índice da linha em edição, ou `null` quando o formulário está criando uma
   * função nova. Índice e não `id` porque o formulário já opera por índice, nas
   * células — misturar as duas referências aqui criaria um segundo jeito de
   * apontar para a mesma linha.
   */
  const [indiceEmEdicao, setIndiceEmEdicao] = useState<number | null>(null);

  // ─── Edição manual dos nomes exibidos por função ───────────────────────────
  // Os nomes do cadastro continuam sendo a base; o que o usuário fizer aqui
  // vira diferença (adicionado/removido) guardada pelo componente pai.
  const [nomeEmEdicao, setNomeEmEdicao] = useState<{
    linhaId: string;
    original: string;
  } | null>(null);
  const [valorEdicao, setValorEdicao] = useState("");
  const [linhaAdicionando, setLinhaAdicionando] = useState<string | null>(null);
  const [valorNovo, setValorNovo] = useState("");

  const podeEditarNomes = editable && !!onNomesChange;

  const emitirNomes = (linhaId: string, nomes: string[]) => {
    onNomesChange?.(linhaId, nomes);
  };

  const adicionarNome = (linhaId: string, nomes: string[]) => {
    const nome = valorNovo.trim();
    if (!nome) return;
    if (nomes.some(item => normalizarTexto(item) === normalizarTexto(nome))) {
      toast.error("Esse nome já está na lista.");
      return;
    }
    emitirNomes(linhaId, [...nomes, nome]);
    setLinhaAdicionando(null);
    setValorNovo("");
  };

  const salvarNomeEditado = (linhaId: string, nomes: string[]) => {
    if (!nomeEmEdicao) return;
    const novo = valorEdicao.trim();
    if (!novo) {
      setNomeEmEdicao(null);
      return;
    }
    const original = nomeEmEdicao.original;
    if (novo === original) {
      setNomeEmEdicao(null);
      return;
    }
    if (
      nomes.some(
        item =>
          item !== original &&
          normalizarTexto(item) === normalizarTexto(novo)
      )
    ) {
      toast.error("Já existe um nome igual na lista.");
      return;
    }
    emitirNomes(
      linhaId,
      nomes.map(item => (item === original ? novo : item))
    );
    setNomeEmEdicao(null);
  };

  const removerNome = (linhaId: string, nomes: string[], nome: string) => {
    emitirNomes(
      linhaId,
      nomes.filter(item => item !== nome)
    );
  };

  // Função auxiliar para formatar a exibição da porcentagem
  const formatarPercentual = (valor: number) => {
    return (valor * 100).toFixed(2) + "%";
  };

  const handleCellChange = (
    index: number,
    campo: keyof HeadcountRawInput,
    valor: string
  ) => {
    if (!dadosBrutos || !onUpdateRaw) return;
    const num = Math.max(0, parseInt(valor, 10) || 0);
    const atualizados = [...dadosBrutos];
    const linha = { ...atualizados[index] };
    linha[campo] = num as never;

    // Auto-ajuste de absenteísmo se alterar previsto ou presente
    if (campo === "previsto" || campo === "presente") {
      const prev = campo === "previsto" ? num : linha.previsto || 0;
      const pres = campo === "presente" ? num : linha.presente || 0;
      linha.absenteismo = Math.max(0, prev - pres);
    }

    atualizados[index] = linha;
    onUpdateRaw(atualizados);

    // A linha em edição não pode ficar com números diferentes dos que estão na
    // tabela: o formulário é a fonte do que vai ser salvo, e salvar depois
    // sobrescreveria a edição da célula com o valor antigo do formulário.
    if (indiceEmEdicao === index) carregarFormulario(index);
  };

  /** Esvazia o formulário e volta para o modo "criar". */
  const resetarFormulario = () => {
    setNovoColaborador("");
    setNovoPrevisto("1");
    setNovoPresente("1");
    setNovoAbsenteismo("0");
    setIndiceEmEdicao(null);
    setMostraFormNovo(false);
  };

  /**
   * Abre o formulário já preenchido com a linha de `indice`, ou em branco para
   * criar uma função nova. Índice e não linha: o resto do componente — as
   * células, o remover — já trabalha por índice, e a linha pode ter sido
   * trocada por um novo array entre o clique e a renderização.
   */
  const carregarFormulario = (indice?: number) => {
    const linha = indice === undefined ? undefined : dadosBrutos?.[indice];
    setIndiceEmEdicao(linha && indice !== undefined ? indice : null);
    setNovoColaborador(linha?.colaborador ?? "");
    setNovoPrevisto(String(linha?.previsto ?? 1));
    setNovoPresente(String(linha?.presente ?? 1));
    setNovoAbsenteismo(String(linha?.absenteismo ?? 0));
    setMostraFormNovo(true);
  };

  const handleAddColaborador = (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoColaborador.trim() || !dadosBrutos || !onUpdateRaw) return;
    const prev = Math.max(0, parseInt(novoPrevisto, 10) || 0);
    const pres = Math.max(0, parseInt(novoPresente, 10) || 0);
    const abs = Math.max(
      0,
      parseInt(novoAbsenteismo, 10) || (prev - pres >= 0 ? prev - pres : 0)
    );

    const linha: HeadcountRawInput = {
      id: `custom-${Date.now()}`,
      colaborador: novoColaborador.trim(),
      previsto: prev,
      presente: pres,
      absenteismo: abs,
    };

    // Edição preserva o `id` original. Trocá-lo deixaria o acompanhamento de
    // presença daquela função órfão, porque o id é o que liga a linha ao resto
    // do quadro.
    if (indiceEmEdicao !== null && dadosBrutos[indiceEmEdicao]) {
      const atualizados = [...dadosBrutos];
      atualizados[indiceEmEdicao] = {
        ...atualizados[indiceEmEdicao],
        ...linha,
        id: atualizados[indiceEmEdicao].id,
      };
      onUpdateRaw(atualizados);
      resetarFormulario();
      toast.success(`Função "${linha.colaborador}" atualizada.`);
      return;
    }

    onUpdateRaw([...dadosBrutos, linha]);
    resetarFormulario();
    toast.success(`Função "${linha.colaborador}" adicionada.`);
  };

  const handleDelete = (index: number) => {
    if (!dadosBrutos || !onUpdateRaw) return;
    const nome = dadosBrutos[index]?.colaborador;
    const atualizados = dadosBrutos.filter((_, i) => i !== index);
    onUpdateRaw(atualizados);
    // Se a linha removida era a que estava em edição, fechar o formulário: os
    // campos da esquerda seriam os de uma função que não existe mais, e salvar
    // recriaria a linha sob o mesmo índice.
    if (indiceEmEdicao === index) resetarFormulario();
    toast.info(`"${nome}" removido do quadro.`);
  };

  const handleCopy = async () => {
    const lines = ["Colaborador\tPrevisto\tPresente\tAbsenteísmo\t%"];
    dados.forEach(l => {
      lines.push(
        `${l.colaborador}\t${l.previsto}\t${l.presente}\t${l.absenteismo}\t${formatarPercentual(l.porcentagemPresenca)}`
      );
    });
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast.success(
        "Tabela de Headcount copiada para a área de transferência!"
      );
    } catch {
      toast.error("Erro ao copiar.");
    }
  };

  const handleExportCsv = () => {
    const lines = ["Colaborador,Previsto,Presente,Absenteísmo,Porcentagem"];
    dados.forEach(l => {
      lines.push(
        `"${l.colaborador}",${l.previsto},${l.presente},${l.absenteismo},"${formatarPercentual(l.porcentagemPresenca)}"`
      );
    });
    // BOM para o Excel no Windows reconhecer acentuação em UTF-8.
    const blob = new Blob([`\uFEFF${lines.join("\n")}`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `headcount-plano-inventario.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Arquivo CSV exportado com sucesso.");
  };

  return (
    <div className="w-full font-sans bg-white border border-[#e2e7ee] rounded-xl shadow-sm overflow-hidden">
      <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 border-b border-gray-100">
        <div>
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#ee4d2d]">
            Gestão Operacional
          </span>
          <h2 className="text-[#113366] text-lg font-bold">
            1. Resumo de Presença (Headcount):
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Acompanhe a aderência do efetivo previsto versus presente para o
            ciclo.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {editable && (
            <button
              type="button"
              onClick={() => {
                // O botão alterna entre criar e fechar. Se o formulário estava
                // editando uma linha, o mesmo clique deve encerrar a edição em
                // vez de trocar os campos para os valores padrão do modo criação.
                if (mostraFormNovo) resetarFormulario();
                else carregarFormulario();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-[#ee4d2d] hover:bg-[#d94226] transition-colors shadow-sm"
            >
              <Plus size={14} /> Adicionar Função
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            title="Copiar dados da tabela"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#526173] bg-[#f0f3f8] hover:bg-[#e4eaf3] transition-colors"
          >
            <Copy size={13} /> Copiar
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            title="Exportar CSV"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#113366] bg-[#eef3f9] hover:bg-[#dfe9f5] transition-colors"
          >
            <Download size={13} /> CSV
          </button>
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              title="Resetar para valores padrão do turno"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold text-gray-500 hover:text-[#ee4d2d] hover:bg-orange-50 transition-colors"
            >
              <RotateCcw size={13} /> Reset
            </button>
          )}
        </div>
      </div>

      {mostraFormNovo && (
        <form
          onSubmit={handleAddColaborador}
          className="p-4 bg-orange-50/70 border-b border-orange-100 flex flex-wrap items-end gap-3"
        >
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[11px] font-bold text-[#113366] mb-1">
              Nome da Função / Colaborador
            </label>
            <input
              type="text"
              required
              value={novoColaborador}
              onChange={e => setNovoColaborador(e.target.value)}
              placeholder="Ex: Auditor Noturno, Conferente Extra..."
              aria-label="Nome da função ou colaborador"
              className="w-full text-xs px-3 py-1.5 bg-white border border-gray-300 rounded-md focus:border-[#ee4d2d] focus:outline-none"
            />
          </div>
          <div className="w-24">
            <label className="block text-[11px] font-bold text-[#113366] mb-1">
              Previsto
            </label>
            <input
              type="number"
              min="0"
              value={novoPrevisto}
              onChange={e => setNovoPrevisto(e.target.value)}
              className="w-full text-xs px-3 py-1.5 bg-white border border-gray-300 rounded-md focus:border-[#ee4d2d] focus:outline-none text-center"
            />
          </div>
          <div className="w-24">
            <label className="block text-[11px] font-bold text-[#113366] mb-1">
              Presente
            </label>
            <input
              type="number"
              min="0"
              value={novoPresente}
              onChange={e => setNovoPresente(e.target.value)}
              className="w-full text-xs px-3 py-1.5 bg-white border border-gray-300 rounded-md focus:border-[#ee4d2d] focus:outline-none text-center"
            />
          </div>
          <div className="w-24">
            <label className="block text-[11px] font-bold text-[#113366] mb-1">
              Absenteísmo
            </label>
            <input
              type="number"
              min="0"
              value={novoAbsenteismo}
              onChange={e => setNovoAbsenteismo(e.target.value)}
              className="w-full text-xs px-3 py-1.5 bg-white border border-gray-300 rounded-md focus:border-[#ee4d2d] focus:outline-none text-center"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-bold text-white bg-[#ee4d2d] hover:bg-[#d94226] rounded-md transition-colors"
            >
              {indiceEmEdicao !== null ? "Salvar alterações" : "Salvar"}
            </button>
            <button
              type="button"
              onClick={resetarFormulario}
              className="px-3 py-1.5 text-xs font-semibold text-gray-600 bg-white border border-gray-200 rounded-md hover:bg-gray-50"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#EE4D2D] text-white font-semibold text-sm">
              <th className="p-2.5 border border-orange-400 pl-4">
                Colaborador
              </th>
              <th className="p-2.5 border border-orange-400 text-center w-24">
                Previsto
              </th>
              <th className="p-2.5 border border-orange-400 text-center w-24">
                Presente
              </th>
              <th className="p-2.5 border border-orange-400 text-center w-24">
                Absenteísmo
              </th>
              <th className="p-2.5 border border-orange-400 text-center w-28">
                %
              </th>
              {editable && (
                <th className="p-2.5 border border-orange-400 text-center w-20" />
              )}
            </tr>
          </thead>
          <tbody>
            {dados.map((linha, index) => {
              const isTotal = linha.colaborador.toLowerCase() === "total";
              const rawIndex = index; // Maps 1:1 before total row
              const idLinha = dadosBrutos?.[rawIndex]?.id;
              const nomesLinha =
                !isTotal && idLinha ? nomesPorLinhaId?.[idLinha] ?? [] : [];

              return (
                <tr
                  key={index}
                  className={`text-sm text-gray-800 transition-colors ${
                    isTotal
                      ? "bg-orange-100/90 font-bold border-t-2 border-orange-400"
                      : "bg-white hover:bg-orange-50/30 border-b border-gray-200"
                  }`}
                >
                  <td
                    className={`p-2.5 pl-4 border border-gray-200 ${isTotal ? "text-[#113366] font-bold text-base" : "font-medium"}`}
                  >
                    <div>{linha.colaborador}</div>
                    {nomesLinha.length > 0 && (
                      <ul className="mt-1 space-y-0.5">
                        {nomesLinha.map(nome => {
                          const editando =
                            !!nomeEmEdicao &&
                            nomeEmEdicao.linhaId === idLinha &&
                            nomeEmEdicao.original === nome;

                          return (
                            <li
                              key={nome}
                              className="group flex items-start gap-1.5 text-[11px] font-normal leading-snug text-[#526173]"
                            >
                              <span
                                aria-hidden="true"
                                className="mt-[5px] h-1 w-1 shrink-0 rounded-full bg-[#ee4d2d]"
                              />
                              {editando ? (
                                <input
                                  autoFocus
                                  value={valorEdicao}
                                  onChange={e => setValorEdicao(e.target.value)}
                                  onBlur={() =>
                                    idLinha &&
                                    salvarNomeEditado(idLinha, nomesLinha)
                                  }
                                  onKeyDown={e => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      if (idLinha) {
                                        salvarNomeEditado(
                                          idLinha,
                                          nomesLinha
                                        );
                                      }
                                    }
                                    if (e.key === "Escape") {
                                      e.preventDefault();
                                      setNomeEmEdicao(null);
                                    }
                                  }}
                                  aria-label={`Editar ${nome}`}
                                  className="w-full rounded border border-[#ee4d2d] bg-white px-1 py-0.5 text-[11px] text-gray-800 focus:outline-none"
                                />
                              ) : (
                                <>
                                  <span>{nome}</span>
                                  {podeEditarNomes && idLinha && (
                                    <span className="flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity focus-within:opacity-100 md:opacity-0 md:group-hover:opacity-100">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setNomeEmEdicao({
                                            linhaId: idLinha,
                                            original: nome,
                                          });
                                          setValorEdicao(nome);
                                        }}
                                        title="Editar nome"
                                        aria-label={`Editar ${nome}`}
                                        className="p-0.5 text-gray-400 transition-colors hover:text-[#113366]"
                                      >
                                        <Pencil size={11} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          removerNome(idLinha, nomesLinha, nome)
                                        }
                                        title="Remover nome"
                                        aria-label={`Remover ${nome}`}
                                        className="p-0.5 text-gray-400 transition-colors hover:text-red-600"
                                      >
                                        <X size={11} />
                                      </button>
                                    </span>
                                  )}
                                </>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {nomesLinha.length === 0 && !isTotal && !!nomesPorLinhaId && (
                      <p className="mt-1 text-[10px] font-normal italic text-gray-400">
                        Nenhum colaborador neste turno
                      </p>
                    )}
                    {podeEditarNomes &&
                      idLinha &&
                      (linhaAdicionando === idLinha ? (
                        <form
                          onSubmit={e => {
                            e.preventDefault();
                            adicionarNome(idLinha, nomesLinha);
                          }}
                          className="mt-1 flex items-center gap-1"
                        >
                          <input
                            autoFocus
                            value={valorNovo}
                            onChange={e => setValorNovo(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === "Escape") {
                                e.preventDefault();
                                setLinhaAdicionando(null);
                                setValorNovo("");
                              }
                            }}
                            placeholder="Nome do colaborador"
                            aria-label="Nome do colaborador para adicionar"
                            className="w-full rounded border border-gray-300 bg-white px-1.5 py-0.5 text-[11px] text-gray-800 focus:border-[#ee4d2d] focus:outline-none"
                          />
                          <button
                            type="submit"
                            title="Adicionar"
                            aria-label="Adicionar nome"
                            className="p-0.5 text-emerald-600 transition-colors hover:text-emerald-700"
                          >
                            <Check size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLinhaAdicionando(null);
                              setValorNovo("");
                            }}
                            title="Cancelar"
                            aria-label="Cancelar adição"
                            className="p-0.5 text-gray-400 transition-colors hover:text-red-600"
                          >
                            <X size={12} />
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setLinhaAdicionando(idLinha);
                            setValorNovo("");
                          }}
                          className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[#ee4d2d] hover:underline"
                        >
                          <Plus size={11} /> Adicionar nome
                        </button>
                      ))}
                  </td>
                  <td className="p-2 text-center border border-gray-200">
                    {!isTotal && editable && dadosBrutos ? (
                      <input
                        type="number"
                        min="0"
                        value={
                          dadosBrutos[rawIndex]?.previsto ?? linha.previsto
                        }
                        onChange={e =>
                          handleCellChange(rawIndex, "previsto", e.target.value)
                        }
                        className="w-16 text-center font-semibold bg-gray-50/60 border border-gray-200 rounded py-1 px-1 focus:bg-white focus:border-[#ee4d2d] focus:outline-none"
                      />
                    ) : (
                      <span
                        className={isTotal ? "font-bold text-[#113366]" : ""}
                      >
                        {linha.previsto}
                      </span>
                    )}
                  </td>
                  <td className="p-2 text-center border border-gray-200">
                    {!isTotal && editable && dadosBrutos ? (
                      <input
                        type="number"
                        min="0"
                        value={
                          dadosBrutos[rawIndex]?.presente ?? linha.presente
                        }
                        onChange={e =>
                          handleCellChange(rawIndex, "presente", e.target.value)
                        }
                        className="w-16 text-center font-semibold bg-gray-50/60 border border-gray-200 rounded py-1 px-1 focus:bg-white focus:border-[#ee4d2d] focus:outline-none"
                      />
                    ) : (
                      <span
                        className={isTotal ? "font-bold text-[#113366]" : ""}
                      >
                        {linha.presente}
                      </span>
                    )}
                  </td>
                  <td className="p-2 text-center border border-gray-200">
                    {!isTotal && editable && dadosBrutos ? (
                      <input
                        type="number"
                        min="0"
                        value={
                          dadosBrutos[rawIndex]?.absenteismo ??
                          linha.absenteismo
                        }
                        onChange={e =>
                          handleCellChange(
                            rawIndex,
                            "absenteismo",
                            e.target.value
                          )
                        }
                        className="w-16 text-center font-semibold bg-gray-50/60 border border-gray-200 rounded py-1 px-1 focus:bg-white focus:border-[#ee4d2d] focus:outline-none text-red-600"
                      />
                    ) : (
                      <span
                        className={
                          linha.absenteismo > 0
                            ? "text-red-600 font-bold"
                            : "text-gray-600"
                        }
                      >
                        {linha.absenteismo}
                      </span>
                    )}
                  </td>
                  <td
                    className={`p-2.5 text-center border border-gray-200 font-bold ${
                      linha.porcentagemPresenca < 1 && !isTotal
                        ? "text-red-600"
                        : isTotal
                          ? "text-[#113366]"
                          : "text-emerald-700"
                    }`}
                  >
                    <span
                      className={`inline-block px-2 py-0.5 rounded ${
                        linha.porcentagemPresenca < 1 && !isTotal
                          ? "bg-red-50"
                          : isTotal
                            ? "bg-orange-200/60"
                            : "bg-emerald-50"
                      }`}
                    >
                      {formatarPercentual(linha.porcentagemPresenca)}
                    </span>
                  </td>
                  {editable && (
                    <td className="p-1 text-center border border-gray-200">
                      {!isTotal && dadosBrutos && (
                        <div className="flex items-center justify-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => carregarFormulario(rawIndex)}
                            className={`text-gray-400 hover:text-[#113366] p-1 rounded hover:bg-blue-50 transition-colors ${
                              indiceEmEdicao === rawIndex
                                ? "text-[#113366] bg-blue-50"
                                : ""
                            }`}
                            title="Editar linha"
                            aria-label={`Editar ${linha.colaborador}`}
                          >
                            <Pencil size={14} />
                          </button>
                          {dadosBrutos.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDelete(rawIndex)}
                              className="text-gray-400 hover:text-red-600 p-1 rounded hover:bg-red-50 transition-colors"
                              title="Remover linha"
                              aria-label={`Remover ${linha.colaborador}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
export default TabelaHeadcount;
