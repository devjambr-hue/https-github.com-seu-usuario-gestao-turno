export type ManagementNode = {
  label: string;
  path: string;
  title: string;
  code: string;
  description: string;
  /** Subpáginas. Ausente em leaf; nunca lista vazia, para o menu não renderizar um grupo oco. */
  children?: readonly ManagementNode[];
};

/**
 * Árvore do menu Gestão. A profundidade é livre: `AppLayout` e `Home` renderizam
 * `children` recursivamente, então descer mais um nível é só acrescentar aqui.
 */
export const managementItems: readonly ManagementNode[] = [
  // VERSÃO ISOLADA — GESTÃO DE TURNO (somente front-end).
  // A árvore do menu foi reduzida ao grupo GESTÃO DE TURNO: as demais
  // (Contagens, Endereços, Produtividade) não fazem parte deste módulo.
  {
    label: "GESTÃO DE TURNO",
    path: "/gestao/turnos",
    title: "Gestão de Turno",
    code: "TURNOS",
    description:
      "Acompanhe escalas, trocas e cobertura operacional em um só lugar.",
    children: [
      {
        label: "PLANO DE AÇÃO",
        path: "/gestao/turnos/plano-acao",
        title: "Plano de Ação",
        code: "AÇÃO",
        description:
          "Transforme desvios de inventário em ações com responsável, prazo e acompanhamento.",
      },
      {
        label: "PLANO DE EXECUÇÃO",
        path: "/gestao/turnos/plano-execucao",
        title: "Plano de Execução",
        code: "EXECUÇÃO",
        description:
          "Acompanhe a execução das ações planejadas, com checklist, responsáveis e evidências.",
      },
      {
        label: "PLANO DE INVENTÁRIO",
        path: "/gestao/turnos/plano-inventario",
        title: "Plano de Inventário",
        code: "PLANO",
        description:
          "Organize o calendário de inventários, prioridades e responsáveis por cada ciclo.",
      },
      {
        label: "COLABORADORES",
        path: "/gestao/turnos/colaboradores",
        title: "Colaboradores",
        code: "COLAB",
        description:
          "Cadastro de colaboradores do setor de inventário (nome, colaborador, e-mail, código de alocação, função e turno).",
      },
      {
        label: "PASSAGEM DE TURNO",
        path: "/gestao/turnos/passagem-turno",
        title: "Passagem de Turno",
        code: "PASSAGEM",
        description:
          "Registre o que ficou em aberto na troca de turno e quem recebeu cada pendência.",
      },
    ],
  },
];

function flatten(
  nodes: readonly ManagementNode[],
  acc: ManagementNode[] = []
): ManagementNode[] {
  for (const node of nodes) {
    acc.push(node);
    if (node.children) flatten(node.children, acc);
  }
  return acc;
}

/**
 * Todos os destinos do menu, em profundidade e com os pais antes dos filhos.
 * O `App.tsx` registra uma rota por item daqui, então um neto que não apareça
 * nesta lista fica sem rota e cai no 404.
 */
export const managementPages: readonly ManagementNode[] =
  flatten(managementItems);

/** Verdadeiro quando `currentPath` é o próprio item ou algum descendente dele. */
export function managementItemIsActive(
  item: ManagementNode,
  currentPath: string
): boolean {
  if (item.path === currentPath) return true;
  return (
    item.children?.some(child => managementItemIsActive(child, currentPath)) ??
    false
  );
}

/** O nó do menu que corresponde ao caminho, em qualquer profundidade. */
export function findManagementPage(
  currentPath: string
): ManagementNode | undefined {
  return managementPages.find(page => page.path === currentPath);
}
