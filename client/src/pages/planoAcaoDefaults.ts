import type { ActionPlan5W2H, ActionPlanGroup } from "@shared/planoAcao";

/**
 * Fábricas do Plano de Ação.
 *
 * Vivem fora da página porque o context que guarda o estado também precisa criar
 * linhas e blocos — duplicar estas funções faria os ids de um lado divergirem dos
 * ids do outro, e o Kanban deixaria de casar com a tabela.
 */

/**
 * Os ids de linha precisam ser únicos em toda a página, e não só dentro de um
 * bloco: as linhas de blocos diferentes se misturam quando um plano é removido e
 * a lista é reconciliada.
 */
let contadorDeLinhas = 2;

function proximoIdDeLinha() {
  contadorDeLinhas += 1;
  return `PLANO-${String(contadorDeLinhas).padStart(3, "0")}`;
}

export function criarLinha(seed: Partial<ActionPlan5W2H> = {}): ActionPlan5W2H {
  return {
    id: proximoIdDeLinha(),
    title: "Nova Ação",
    what: "",
    why: "",
    where: "",
    when: "",
    who: "",
    how: "",
    tempo: 0,
    tempoUnidade: "horas",
    status: "Pendente",
    ...seed,
  };
}

let contadorDeBlocos = 1;

export function criarBloco(seed: Partial<ActionPlanGroup> = {}): ActionPlanGroup {  contadorDeBlocos += 1;
  return {
    id: `BLOCO-${contadorDeBlocos}`,
    name: "",
    goal: "",
    owner: "",
    team: "",
    rows: [criarLinha()],
    ...seed,
  };
}

/**
 * Conteúdo de primeira execução, usado quando não há nada guardado. Serve de
 * exemplo do formato: os ids fixos deixam a linha 1 com status Pendente e a
 * linha 2 em Em Andamento, para o Kanban abrir com mais de uma coluna ocupada.
 */
export const GRUPOS_INICIAIS: ActionPlanGroup[] = [
  {
    id: "BLOCO-1",
    name: "",
    goal: "Elevar o IRA (Inventory Record Accuracy) de 94.2% para 99.5% até 30/11/2026",
    owner: "Camila Duarte (Coord. de Inventário e Prevenção de Perdas)",
    team: "CD-02 Extrema / Turnos T1, T2 e T3",
    rows: [
      {
        id: "PLANO-001",
        title: "Auditoria Preventiva (Bin Audit)",
        what: "Auditoria física completa nas posições de picking (Bin Audit)",
        why: "Estouro no índice de 'Shortage' (item não encontrado no picking)",
        where: "Área de Armazenamento Vertical (Ruas A até M)",
        when: "Diariamente na janela de Setup (04h às 06h)",
        who: "6 Auditores de Estoque (Liderados por Lucas)",
        how: "Contagem cega via coletor de dados bipando endereço e EAN",
        tempo: 2,
        tempoUnidade: "horas",
        status: "Pendente",
      },
      {
        id: "PLANO-002",
        title: "Saneamento de Avarias",
        what: "Auditoria e saneamento da gaiola de avarias (Damage Zone)",
        why: "Evitar acúmulo de SKUs danificados sem baixa no WMS",
        where: "Setor de Qualidade / Estação de Descarte",
        when: "Toda sexta-feira até às 16:00",
        who: "Assistente de Controle de Qualidade (Ana)",
        how: "Fazer o 'bota fora' sistêmico e direcionar para sinistro ou devolução",
        tempo: 1,
        tempoUnidade: "dias",
        status: "Em Andamento",
        observations: "Rotina já embutida na operação, sem custo adicional",
      },
    ],
  },
];
