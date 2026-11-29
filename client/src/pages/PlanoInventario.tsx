import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import {
  Users,
  UserCheck,
  UserX,
  Percent,
  Calendar,
  Warehouse,
  Clock,
  CheckCircle2,
  Save,
  Target,
  CircleHelp,
} from "lucide-react";
import { toast } from "sonner";
import {
  calcularMetricasDashboard,
  defaultHeadcountData,
  formatShiftLabel,
  FALLBACK_SHIFT_CODE,
  type HeadcountRawInput,
} from "@shared/headcount";
import TabelaHeadcount from "@/components/TabelaHeadcount";
import { trpc } from "@/lib/trpc";
import { gas } from "@/api/gas";
import { isGasRuntime } from "@/lib/gasEnv";
import { carregarColaboradores, type Colaborador } from "@/lib/colaboradoresLocal";
import { carregarFuncoes } from "@/lib/funcoesLocal";
import {
  aplicarOverrides,
  calcularOverride,
  carregarOverrides,
  type OverridesNomes,
} from "@/lib/nomesPlanoLocal";
import {
  carregarDadosInventario,
  salvarOverridesRemoto,
  type OrigemInventario,
} from "@/lib/inventarioSupabase";
import {
  funcaoDaLinhaPlano,
  funcaoDoColaborador,
  turnoBate,
  type FuncaoConfig,
} from "@shared/colaboradorFuncao";

// ─── Paleta de funções operacionais ─────────────────────────────────────────
const ROLE_COLORS = [
  "#ee4d2d", // laranja Shopee  → TL
  "#113366", // azul naval      → Selecionadores
  "#f59e0b", // âmbar           → Conferentes
  "#4f8ac9", // azul médio      → Auditores
  "#7c3aed", // violeta         → Empilhadeiras / outros
  "#10b981", // esmeralda       → extra
];

type ChartTooltipProps = {
  active?: boolean;
  payload?: Array<{ name: string; value: number }>;
};

function ChartTooltip({ active, payload }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <span>{payload[0].name}</span>
      <strong>{payload[0].value} presentes</strong>
    </div>
  );
}

type ResumoPresencaDonutProps = {
  metricas: import("@shared/headcount").HeadcountRow[];
};

function ResumoPresencaDonut({ metricas }: ResumoPresencaDonutProps) {
  const linhas = metricas.filter(r => r.colaborador.toLowerCase() !== "total");

  const donutData = linhas.map(r => ({
    name: r.colaborador,
    // Garante fatia visível no gráfico mesmo sem presentes; o tooltip usa `real`.
    value: Math.max(r.presente, 1),
    real: r.presente,
    previsto: r.previsto,
    absenteismo: r.absenteismo,
  }));

  const totalPresente = linhas.reduce((s, r) => s + r.presente, 0);
  const totalPrevisto = linhas.reduce((s, r) => s + r.previsto, 0);
  const totalAbsenteismo = linhas.reduce((s, r) => s + r.absenteismo, 0);
  const taxaPresenca =
    totalPrevisto > 0 ? (totalPresente / totalPrevisto) * 100 : 100;

  const shortLabel = (name: string) => {
    if (name.includes("Team Leader") || name.includes("(TL)")) return "TL";
    if (name.includes("Selecionad")) return "Pickers";
    if (name.includes("Conferente")) return "Confer.";
    if (name.includes("Auditor")) return "Auditores";
    if (name.includes("Empilhadei")) return "Empilh.";
    return name.split(" ")[0];
  };

  return (
    <section
      className="chart-card"
      style={{ minHeight: 0, padding: "20px 20px 16px" }}
    >
      <div className="card-heading">
        <div>
          <span className="section-kicker">Efetivo do turno</span>
          <h2>Resumo de Presença</h2>
        </div>
        <button
          className="round-more"
          type="button"
          title="Cada fatia representa colaboradores presentes por função."
          onClick={() =>
            alert(
              "Cada fatia = colaboradores presentes por função.\n" +
                "O número indica presente / previsto.\n" +
                "Vermelho = ausências no grupo."
            )
          }
        >
          <CircleHelp size={16} />
        </button>
      </div>

      <div className="donut-wrap" style={{ marginTop: 12 }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={donutData}
              dataKey="value"
              nameKey="name"
              innerRadius="62%"
              outerRadius="82%"
              paddingAngle={3}
              stroke="none"
            >
              {donutData.map((_, i) => (
                <Cell key={i} fill={ROLE_COLORS[i % ROLE_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center">
          <strong style={{ fontSize: 22, letterSpacing: "-.05em" }}>
            {totalPresente}
          </strong>
          <span>presentes</span>
        </div>
      </div>

      <div className="abc-legend" style={{ marginTop: 12 }}>
        {linhas.map((r, i) => (
          <div key={r.colaborador}>
            <span>
              <i style={{ background: ROLE_COLORS[i % ROLE_COLORS.length] }} />
              {shortLabel(r.colaborador)}
            </span>
            <strong
              style={{ color: r.absenteismo > 0 ? "#ee4d2d" : "#113366" }}
            >
              {r.presente}
              <span
                style={{
                  color: "#a0abba",
                  fontWeight: 400,
                  marginLeft: 3,
                  fontSize: 9,
                }}
              >
                /{r.previsto}
              </span>
            </strong>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 14 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 10,
            marginBottom: 5,
            color: "#6b7b8e",
            fontWeight: 700,
          }}
        >
          <span>Taxa de presença geral</span>
          <span
            style={{
              color:
                taxaPresenca >= 95
                  ? "#10b981"
                  : taxaPresenca >= 85
                    ? "#f59e0b"
                    : "#ee4d2d",
              fontWeight: 800,
            }}
          >
            {taxaPresenca.toFixed(1)}%
          </span>
        </div>
        <div
          style={{
            height: 5,
            borderRadius: 99,
            background: "#f0f2f5",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${Math.min(taxaPresenca, 100)}%`,
              borderRadius: 99,
              background:
                taxaPresenca >= 95
                  ? "#10b981"
                  : taxaPresenca >= 85
                    ? "#f59e0b"
                    : "#ee4d2d",
              transition: "width .4s ease",
            }}
          />
        </div>
        <p
          style={{
            fontSize: 10,
            marginTop: 6,
            fontWeight: 600,
            color: totalAbsenteismo > 0 ? "#ee4d2d" : "#10b981",
          }}
        >
          {totalAbsenteismo > 0
            ? `\u26a0 ${totalAbsenteismo} aus\u00eancia${totalAbsenteismo > 1 ? "s" : ""} registrada${totalAbsenteismo > 1 ? "s" : ""} no turno.`
            : "\u2713 Efetivo completo \u2014 nenhuma aus\u00eancia registrada."}
        </p>
      </div>
    </section>
  );
}

export default function PlanoInventario() {
  const shiftsQuery = isGasRuntime
    ? useQuery({
        queryKey: ["gas", "shifts", "list"],
        queryFn: () => gas.shifts.list(),
      })
    : trpc.shifts.list.useQuery();
  const shiftsData = shiftsQuery.data?.shifts;
  const shifts = shiftsData ?? [];
  const [turnoSelecionado, setTurnoSelecionado] =
    useState<string>(FALLBACK_SHIFT_CODE);
  const [dataOperacao, setDataOperacao] = useState<string>(
    new Date().toISOString().split("T")[0] || ""
  );

  const [dadosBrutos, setDadosBrutos] = useState<HeadcountRawInput[]>(() => {
    return defaultHeadcountData[FALLBACK_SHIFT_CODE] ?? [];
  });

  // Cadastro, funções e ajustes de nomes vêm do Supabase. O cache do navegador
  // preenche a tela na primeira pintura e cobre a falta de rede.
  const [colaboradores, setColaboradores] = useState<Colaborador[]>(() =>
    carregarColaboradores()
  );
  const [funcoes, setFuncoes] = useState<FuncaoConfig[]>(() => carregarFuncoes());
  const [overridesNomes, setOverridesNomes] = useState<OverridesNomes>(() =>
    carregarOverrides()
  );
  const [origemNomes, setOrigemNomes] = useState<OrigemInventario>("local");
  const [erroNomes, setErroNomes] = useState<string | undefined>();
  const [carregandoNomes, setCarregandoNomes] = useState(true);

  const sincronizarInventario = useCallback(async () => {
    setCarregandoNomes(true);
    const dados = await carregarDadosInventario();
    setColaboradores(dados.colaboradores);
    setFuncoes(dados.funcoes);
    setOverridesNomes(dados.overrides);
    setOrigemNomes(dados.origem);
    setErroNomes(dados.erro);
    setCarregandoNomes(false);
  }, []);

  useEffect(() => {
    void sincronizarInventario();
    // O cadastro é editado em outra rota; ao voltar o foco para a aba, relê.
    const aoFocar = () => void sincronizarInventario();
    window.addEventListener("focus", aoFocar);
    return () => window.removeEventListener("focus", aoFocar);
  }, [sincronizarInventario]);

  // A escala chega do servidor de forma assíncrona, então o turno inicial só pode
  // ser resolvido depois do primeiro carregamento. Isso roda uma única vez: refetches
  // posteriores (inclusive o disparado ao salvar um horário) não podem sobrescrever a
  // seleção do usuário nem descartar o quadro em edição.
  const initialShiftResolvedRef = useRef(false);
  useEffect(() => {
    if (initialShiftResolvedRef.current) return;
    const code = shiftsData?.[0]?.code;
    if (!code) return;
    initialShiftResolvedRef.current = true;
    setTurnoSelecionado(code);
    setDadosBrutos(defaultHeadcountData[code] ?? []);
  }, [shiftsData]);
  const [observacoes, setObservacoes] = useState<string>(
    "Foco prioritário na auditoria de endereços da Zona A2 (Curva A/B) e conciliação de pré-pick pendente."
  );

  // Calcula métricas com base no controller fornecido
  const metricasProcessadas = useMemo(() => {
    return calcularMetricasDashboard(dadosBrutos);
  }, [dadosBrutos]);

  // Linha de total consolidado
  const totalConsolidado = useMemo(() => {
    return (
      metricasProcessadas.find(
        r => r.colaborador.toLowerCase() === "total"
      ) ?? {
        colaborador: "Total",
        previsto: 0,
        presente: 0,
        absenteismo: 0,
        porcentagemPresenca: 1,
      }
    );
  }, [metricasProcessadas]);

  // Estatísticas operacionais estimadas
  const conferentesPresentes = useMemo(() => {
    const conf = dadosBrutos.find(d =>
      d.colaborador.toLowerCase().includes("conferente")
    );
    return conf ? conf.presente : 0;
  }, [dadosBrutos]);

  const capacidadeEstimada = conferentesPresentes * 350; // 350 posições / turno por conferente
  const metaPosicoes = 1400;
  const taxaCapacidade = Math.min(
    (capacidadeEstimada / metaPosicoes) * 100,
    150
  );

  const handleTrocaTurno = (novoTurno: string) => {
    setTurnoSelecionado(novoTurno);
    if (defaultHeadcountData[novoTurno]) {
      setDadosBrutos(defaultHeadcountData[novoTurno]);
      const shift = shifts.find(item => item.code === novoTurno);
      toast.info(
        `Quadro de colaboradores atualizado para ${shift ? formatShiftLabel(shift) : novoTurno}`
      );
    }
  };

  const handleReset = () => {
    if (defaultHeadcountData[turnoSelecionado]) {
      setDadosBrutos(defaultHeadcountData[turnoSelecionado]);
      toast.success("Quadro restaurado para os valores padrão do turno.");
    }
  };

  const handleSalvarPlano = () => {
    toast.success("Plano de Inventário do turno salvo com sucesso!");
  };

  // ─── Nomes dos colaboradores por função ───────────────────────────────────

  const rotuloTurno = useMemo(
    () =>
      shifts.find(shift => shift.code === turnoSelecionado)?.label ??
      turnoSelecionado,
    [shifts, turnoSelecionado]
  );

  const colaboradoresDoTurno = useMemo(
    () =>
      colaboradores.filter(colaborador =>
        turnoBate(turnoSelecionado, rotuloTurno, colaborador.turno)
      ),
    [colaboradores, turnoSelecionado, rotuloTurno]
  );

  /**
   * Nomes que vêm do cadastro, por linha do quadro. É a base usada tanto para
   * exibir quanto para calcular a diferença quando o usuário edita no plano.
   */
  const nomesDerivadosPorLinhaId = useMemo(() => {
    const mapa: Record<string, string[]> = {};
    for (const linha of dadosBrutos) {
      if (!linha.id) continue;
      const funcaoDaLinha = funcaoDaLinhaPlano(linha.colaborador, funcoes);
      if (!funcaoDaLinha) continue;
      mapa[linha.id] = colaboradoresDoTurno
        .filter(
          colaborador =>
            funcaoDoColaborador(colaborador.funcao, funcoes)?.id ===
            funcaoDaLinha.id
        )
        .map(colaborador => colaborador.nome)
        .sort((a, b) => a.localeCompare(b, "pt-BR"));
    }
    return mapa;
  }, [dadosBrutos, funcoes, colaboradoresDoTurno]);

  /** Lista final exibida: cadastro + ajustes manuais do turno. */
  const nomesPorLinhaId = useMemo(() => {
    const mapa: Record<string, string[]> = {};
    for (const linha of dadosBrutos) {
      if (!linha.id) continue;
      mapa[linha.id] = aplicarOverrides(
        nomesDerivadosPorLinhaId[linha.id] ?? [],
        overridesNomes[turnoSelecionado]?.[linha.id]
      );
    }
    return mapa;
  }, [dadosBrutos, nomesDerivadosPorLinhaId, overridesNomes, turnoSelecionado]);

  const atualizarNomesLinha = useCallback(
    (linhaId: string, nomes: string[]) => {
      const derivados = nomesDerivadosPorLinhaId[linhaId] ?? [];
      // Salva só o delta em relação ao cadastro para não duplicar dados vindos do Supabase.
      const override = calcularOverride(derivados, nomes);

      const porLinha = { ...(overridesNomes[turnoSelecionado] ?? {}) };
      if (!override.adicionados.length && !override.removidos.length) {
        delete porLinha[linhaId];
      } else {
        porLinha[linhaId] = override;
      }
      const proximo: OverridesNomes = {
        ...overridesNomes,
        [turnoSelecionado]: porLinha,
      };

      setOverridesNomes(proximo);
      void salvarOverridesRemoto(proximo).then(resultado => {
        setOrigemNomes(resultado.sincronizado ? "supabase" : "local");
        setErroNomes(resultado.erro);
        if (!resultado.sincronizado) {
          toast.warning("Nome salvo apenas neste navegador.", {
            description: resultado.erro,
          });
        }
      });
    },
    [nomesDerivadosPorLinhaId, overridesNomes, turnoSelecionado]
  );

  /** Nomes do turno que não caem em nenhuma linha do quadro. */
  const colaboradoresForaDoPlano = useMemo(() => {
    const funcoesCobertas = new Set(
      dadosBrutos
        .map(linha => funcaoDaLinhaPlano(linha.colaborador, funcoes)?.id)
        .filter((id): id is string => !!id)
    );
    return colaboradoresDoTurno.filter(colaborador => {
      const funcao = funcaoDoColaborador(colaborador.funcao, funcoes);
      return !funcao || !funcoesCobertas.has(funcao.id);
    });
  }, [colaboradoresDoTurno, dadosBrutos, funcoes]);

  return (
    <main className="page-shell max-w-[1400px] mx-auto px-4 sm:px-8 py-8">
      {/* Welcome Row */}
      <div className="welcome-row flex flex-wrap justify-between items-end gap-6 mb-8">
        <div>
          <div className="eyebrow flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
            <span className="eyebrow-dot w-2 h-2 rounded-full bg-[#ee4d2d]" />
            Centro de controle{" "}
            <span className="eyebrow-separator text-gray-300">/</span> GESTÃO DE
            TURNO <span className="eyebrow-separator text-gray-300">/</span>{" "}
            PLANO DE INVENTÁRIO
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#113366] tracking-tight">
            Plano de <em>Inventário</em>
            <span className="heading-dot text-[#ee4d2d]">.</span>
          </h1>
          <p className="text-gray-600 text-sm mt-2 max-w-xl">
            Organize o efetivo de headcount, metas de contagem e cobertura
            operacional de posições por turno.
          </p>
        </div>

        <div className="welcome-actions flex items-center gap-3 flex-wrap">
          <button
            onClick={handleSalvarPlano}
            type="button"
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#ee4d2d] text-white text-xs font-bold rounded-lg hover:bg-[#d94226] transition-colors shadow-sm"
          >
            <Save size={15} /> Salvar Turno
          </button>
        </div>
      </div>

      {/* Shift Control & Filter Bar */}
      <div className="bg-white border border-[#e2e7ee] rounded-xl p-4 mb-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          {/* Warehouse Badge */}
          <div className="flex items-center gap-2 px-3 py-1.5 bg-[#113366] text-white rounded-lg text-xs font-bold">
            <Warehouse size={15} />
            <span>BRFPE1 (Fulfillment)</span>
          </div>

          {/* Turno Selector */}
          <div className="flex items-center gap-2">
            <Clock size={16} className="text-[#ee4d2d]" />
            <span className="text-xs font-bold text-gray-600">
              Turno Operacional:
            </span>
            <select
              value={turnoSelecionado}
              onChange={e => handleTrocaTurno(e.target.value)}
              className="text-xs font-bold text-[#113366] bg-gray-50 border border-gray-300 rounded-lg px-3 py-1.5 focus:border-[#ee4d2d] focus:outline-none"
            >
              {shifts.map(shift => (
                <option key={shift.code} value={shift.code}>
                  {shift.label}
                </option>
              ))}
              {!shifts.length && (
                <option value={FALLBACK_SHIFT_CODE}>
                  {FALLBACK_SHIFT_CODE}
                </option>
              )}
            </select>
          </div>

          {/* Date Picker */}
          <div className="flex items-center gap-2">
            <Calendar size={16} className="text-gray-400" />
            <input
              type="date"
              value={dataOperacao}
              onChange={e => setDataOperacao(e.target.value)}
              className="text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-1.5 focus:border-[#ee4d2d] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* 4 KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {/* 1. Previsto */}
        <article className="bg-white border border-[#edf0f4] rounded-xl p-5 shadow-sm relative overflow-hidden">
          <div className="flex justify-between items-center text-xs font-extrabold text-gray-500 uppercase tracking-wider mb-2">
            <span>Efetivo Previsto</span>
            <Users size={18} className="text-[#113366]" />
          </div>
          <strong className="text-3xl font-extrabold text-[#113366] block my-1">
            {totalConsolidado.previsto}{" "}
            <span className="text-sm font-semibold text-gray-400">colab.</span>
          </strong>
          <p className="text-xs text-gray-500">Planejado no dimensionamento</p>
        </article>

        {/* 2. Presente */}
        <article className="bg-white border border-[#edf0f4] rounded-xl p-5 shadow-sm relative overflow-hidden">
          <div className="flex justify-between items-center text-xs font-extrabold text-gray-500 uppercase tracking-wider mb-2">
            <span>Efetivo Presente</span>
            <UserCheck size={18} className="text-emerald-600" />
          </div>
          <strong className="text-3xl font-extrabold text-emerald-700 block my-1">
            {totalConsolidado.presente}{" "}
            <span className="text-sm font-semibold text-gray-400">colab.</span>
          </strong>
          <p className="text-xs text-emerald-600 font-medium flex items-center gap-1">
            <CheckCircle2 size={13} /> Atuando em piso no momento
          </p>
        </article>

        {/* 3. Absenteísmo */}
        <article className="bg-white border border-[#edf0f4] rounded-xl p-5 shadow-sm relative overflow-hidden">
          <div className="flex justify-between items-center text-xs font-extrabold text-gray-500 uppercase tracking-wider mb-2">
            <span>Total Absenteísmo</span>
            <UserX
              size={18}
              className={
                totalConsolidado.absenteismo > 0
                  ? "text-red-500"
                  : "text-gray-400"
              }
            />
          </div>
          <strong
            className={`text-3xl font-extrabold block my-1 ${
              totalConsolidado.absenteismo > 0
                ? "text-red-600"
                : "text-gray-700"
            }`}
          >
            {totalConsolidado.absenteismo}{" "}
            <span className="text-sm font-semibold text-gray-400">
              ausências
            </span>
          </strong>
          <p className="text-xs text-gray-500">
            {totalConsolidado.absenteismo > 0
              ? "Faltas ou desvios registrados"
              : "Nenhuma ausência no turno"}
          </p>
        </article>

        {/* 4. Taxa de Presença */}
        <article
          className={`border rounded-xl p-5 shadow-sm relative overflow-hidden ${
            totalConsolidado.porcentagemPresenca >= 0.95
              ? "bg-emerald-50/50 border-emerald-200"
              : totalConsolidado.porcentagemPresenca >= 0.85
                ? "bg-amber-50/50 border-amber-200"
                : "bg-red-50/50 border-red-200"
          }`}
        >
          <div className="flex justify-between items-center text-xs font-extrabold text-gray-600 uppercase tracking-wider mb-2">
            <span>Taxa de Presença (%)</span>
            <Percent
              size={18}
              className={
                totalConsolidado.porcentagemPresenca >= 0.95
                  ? "text-emerald-600"
                  : totalConsolidado.porcentagemPresenca >= 0.85
                    ? "text-amber-600"
                    : "text-red-600"
              }
            />
          </div>
          <strong
            className={`text-3xl font-extrabold block my-1 ${
              totalConsolidado.porcentagemPresenca >= 0.95
                ? "text-emerald-700"
                : totalConsolidado.porcentagemPresenca >= 0.85
                  ? "text-amber-700"
                  : "text-red-700"
            }`}
          >
            {(totalConsolidado.porcentagemPresenca * 100).toFixed(1)}%
          </strong>
          <div className="w-full bg-gray-200 rounded-full h-2 mt-2 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                totalConsolidado.porcentagemPresenca >= 0.95
                  ? "bg-emerald-500"
                  : totalConsolidado.porcentagemPresenca >= 0.85
                    ? "bg-amber-500"
                    : "bg-red-500"
              }`}
              style={{
                width: `${Math.min(totalConsolidado.porcentagemPresenca * 100, 100)}%`,
              }}
            />
          </div>
        </article>
      </div>

      {/* Grid de 2 Colunas: Headcount Table + Capacidade Operacional */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-8">
        {/* Headcount Component (8 colunas) */}
        <div className="lg:col-span-8">
          <TabelaHeadcount
            dados={metricasProcessadas}
            dadosBrutos={dadosBrutos}
            onUpdateRaw={setDadosBrutos}
            onReset={handleReset}
            editable={true}
            nomesPorLinhaId={nomesPorLinhaId}
            onNomesChange={atualizarNomesLinha}
          />
          {colaboradoresForaDoPlano.length > 0 && (
            <p className="mt-2 text-[11px] text-gray-500">
              <span className="font-semibold text-gray-600">
                Fora das funções do plano:
              </span>{" "}
              {colaboradoresForaDoPlano
                .map(colaborador => colaborador.nome)
                .join(", ")}
            </p>
          )}
          <p className="mt-1 text-[10px] text-gray-400">
            {carregandoNomes && origemNomes === "local"
              ? "Conectando ao Supabase…"
              : origemNomes === "supabase"
                ? "Nomes e funções sincronizados com o Supabase."
                : `Nomes e funções salvos apenas neste navegador${
                    erroNomes ? ` — ${erroNomes}` : ""
                  }.`}
          </p>
        </div>

        {/* Capacidade Operacional & Metas (4 colunas) */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          <ResumoPresencaDonut metricas={metricasProcessadas} />
        </div>
      </div>

      {/* Passagem de Turno & Observações */}
      <section className="bg-white border border-[#e2e7ee] rounded-xl p-5 shadow-sm">
        <h3 className="text-[#113366] text-base font-bold mb-2">
          Passagem de Turno e Observações
        </h3>
        <textarea
          value={observacoes}
          onChange={e => setObservacoes(e.target.value)}
          rows={3}
          placeholder="Registre ocorrências, bloqueios de endereço, divergências encontradas ou recados para o próximo turno..."
          className="w-full text-xs text-gray-700 p-3 bg-gray-50 border border-gray-200 rounded-lg focus:border-[#ee4d2d] focus:bg-white focus:outline-none"
        />
      </section>
    </main>
  );
}
