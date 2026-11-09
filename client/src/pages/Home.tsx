import { useMemo } from "react";
import { useLocation } from "wouter";
import {
  ArrowRight,
  ClipboardList,
  KanbanSquare,
  LayoutDashboard,
  Users,
  ArrowRightLeft,
  History,
  Target,
} from "lucide-react";
import { useAccess } from "@/contexts/AccessContext";
import { usePlanoAcao } from "@/contexts/PlanoAcaoContext";
import { useExecucao } from "@/contexts/ExecucaoContext";
import { carregarColaboradores } from "@/lib/colaboradoresLocal";
import { CAMINHO_LOGS } from "@shared/permissions";

/**
 * Home — ponto de entrada da aplicação de gestão.
 *
 * Não é uma tela operacional: é o painel de acesso. Mostra o estado do turno
 * em números e os cartões de navegação para cada módulo, para que a pessoa
 * chegue onde precisa sem decorar rotas.
 */
export default function Home() {
  const [, navigate] = useLocation();
  const { identidade, podeVer } = useAccess();
  const { groups } = usePlanoAcao();
  const { todosOsCards, contagemPorStatus } = useExecucao();

  const colaboradores = useMemo(() => carregarColaboradores(), []);
  const totalAcoes = useMemo(
    () => groups.reduce((s, g) => s + g.rows.length, 0),
    [groups]
  );

  const cards = [
    {
      path: "/gestao/turnos/plano-inventario",
      titulo: "Plano de Inventário",
      descricao:
        "Headcount, metas de contagem e cobertura operacional por turno.",
      icone: ClipboardList,
      acento: "#ee4d2d",
    },
    {
      path: "/gestao/turnos/plano-acao",
      titulo: "Plano de Ação",
      descricao: "Desvios em ações 5W2H com responsável, prazo e acompanhamento.",
      icone: Target,
      acento: "#113366",
    },
    {
      path: "/gestao/turnos/plano-execucao",
      titulo: "Plano de Execução",
      descricao: "Kanban das ações planejadas, com checklist e evidências.",
      icone: KanbanSquare,
      acento: "#4f8ac9",
    },
    {
      path: "/gestao/turnos/passagem-turno",
      titulo: "Passagem de Turno",
      descricao: "O que ficou em aberto na troca de turno e quem recebeu.",
      icone: ArrowRightLeft,
      acento: "#f59e0b",
    },
    {
      path: "/gestao/turnos/colaboradores",
      titulo: "Colaboradores",
      descricao: "Cadastro de colaboradores, funções e turnos.",
      icone: Users,
      acento: "#10b981",
    },
  ];

  if (podeVer(CAMINHO_LOGS)) {
    cards.push({
      path: CAMINHO_LOGS,
      titulo: "Logs de Usuário",
      descricao: "Histórico de acesso e alterações da aplicação.",
      icone: History,
      acento: "#7c3aed",
    });
  }

  const metricas = [
    { rotulo: "Colaboradores", valor: colaboradores.length, cor: "#113366" },
    { rotulo: "Planos de ação", valor: groups.length, cor: "#ee4d2d" },
    { rotulo: "Ações", valor: totalAcoes, cor: "#4f8ac9" },
    {
      rotulo: "Cards em execução",
      valor: todosOsCards.length,
      cor: "#10b981",
    },
    {
      rotulo: "Concluídos",
      valor: contagemPorStatus("Concluído"),
      cor: "#f59e0b",
    },
  ];

  return (
    <main className="page-shell max-w-[1400px] mx-auto px-4 sm:px-8 py-8">
      <div className="welcome-row flex flex-wrap justify-between items-end gap-6 mb-8">
        <div>
          <div className="eyebrow flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
            <span className="eyebrow-dot w-2 h-2 rounded-full bg-[#ee4d2d]" />
            Centro de controle{" "}
            <span className="eyebrow-separator text-gray-300">/</span> HOME
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#113366] tracking-tight">
            Início
            <span className="heading-dot text-[#ee4d2d]">.</span>
          </h1>
          <p className="text-gray-600 text-sm mt-2 max-w-xl">
            Bem-vindo{identidade ? `, ${identidade.split("@")[0]}` : ""}. Acompanhe
            o turno e acesse os módulos de gestão abaixo.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        {metricas.map(metrica => (
          <article
            key={metrica.rotulo}
            className="bg-white border border-[#edf0f4] rounded-xl p-5 shadow-sm relative overflow-hidden"
          >
            <div className="flex justify-between items-center text-xs font-extrabold text-gray-500 uppercase tracking-wider mb-2">
              <span>{metrica.rotulo}</span>
            </div>
            <strong
              className="text-3xl font-extrabold block my-1"
              style={{ color: metrica.cor }}
            >
              {metrica.valor}
            </strong>
          </article>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map(card => {
          const Icone = card.icone;
          return (
            <button
              key={card.path}
              type="button"
              onClick={() => navigate(card.path)}
              className="group text-left bg-white border border-[#edf0f4] rounded-xl p-5 shadow-sm hover:shadow-md hover:border-[#ee4d2d]/40 transition-all"
            >
              <div className="flex items-start justify-between gap-3 mb-3">
                <span
                  className="inline-flex items-center justify-center w-10 h-10 rounded-lg"
                  style={{ background: `${card.acento}14`, color: card.acento }}
                >
                  <Icone size={20} />
                </span>
                <ArrowRight
                  size={16}
                  className="text-gray-300 group-hover:text-[#ee4d2d] transition-colors"
                />
              </div>
              <h2 className="text-base font-bold text-[#113366] mb-1">
                {card.titulo}
              </h2>
              <p className="text-xs text-gray-500 leading-relaxed">
                {card.descricao}
              </p>
            </button>
          );
        })}
      </div>
    </main>
  );
}
