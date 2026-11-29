import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import {
  Bell,
  Boxes,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  History,
  Home,
  LogOut,
  Menu,
  Search,
  UserRound,
  Settings,
  Settings2,
  Shield,
  Warehouse,
  Wrench,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  findManagementPage,
  managementItemIsActive,
  type ManagementNode,
} from "@shared/management";
import {
  labelDoPerfil,
  CAMINHO_LOGS,
  CAMINHO_ACESSOS,
  CAMINHO_MEU_ACESSO,
} from "@shared/permissions";
import { useLayoutMode, type LayoutMode } from "@/contexts/LayoutContext";
import { useAccess } from "@/contexts/AccessContext";
import { registrarLog } from "@/lib/logs";
import AccessDenied from "./AccessDenied";
import PerfilSwitcher from "./PerfilSwitcher";
import Rodape from "./Rodape";

const itemSkHunter = { label: "SKU HUNTER", icon: Boxes, path: "/" };

/*
 * CONTRATO DE NAVEGAÇÃO — vale daqui para frente.
 *
 * Toda alteração no menu estilo site (item novo, item removido, ordem nova,
 * grupo novo, rótulo trocado) precisa ser feita TAMBÉM no menu lateral.
 *
 * As listas abaixo já são lidas pelas duas navegações, então boa parte da
 * alteração é automática:
 *   - `navBarraAbertura` → itens antes do menu GESTÃO (vazio neste módulo);
 *   - `itensTools`       → grupo TOOLS das duas;
 *   - `managementItems` (shared/management.ts) → GESTÃO das duas.
 *
 * O que NÃO é compartilhado e precisa ser espelhado na mão, sempre:
 *   - a SEQUÊNCIA dos grupos. A barra superior monta
 *     GESTÃO → TOOLS → CONFIGURAÇÕES; o `SideNav`
 *     monta a mesma sequência. Grupo novo entra na lateral na mesma
 *     posição;
 *   - CONFIGURAÇÕES — é rota (`/logs`, com a "Preferências" de toast ao
 *     lado). A posição é a mesma nas duas navegações, mas o JSX é um por
 *     lado: cada uma tem o seu botão/grupo;
 *   - o estado de abrir/fechar: cada uma tem o seu `useState`, e o padrão
 *     de cada uma pode ser diferente (a lateral começa com os grupos
 *     abertos, a barra não) sem que isso quebre o padrão de organização.
 *
 * PERMISSÃO DE EXIBIÇÃO: o filtro "ver no menu" vem do `AccessContext`
 * (matriz de `shared/permissions.ts`) e é APLICADO NAS DUAS BARRAS — um item
 * que um perfil não vê some da superior e da lateral ao mesmo tempo. Por isso
 * só existe uma fonte de verdade: `podeVer`/`itensMenu` do contexto.
 * Identidade (avatar/e-mail) e seletor de perfil também usam o mesmo contexto
 * nos dois lugares.
 *
 * Organização é ordem e agrupamento; ícone e largura são convenção de cada
 * navegação e não precisam ser iguais.
 */

/**
 * Começo da navegação: o que aparece antes do menu GESTÃO.
 *
 * Vazio neste módulo: o DASHBOARD foi removido e o SKU HUNTER já tinha ido
 * para dentro do menu TOOLS. A lista continua existindo porque as duas
 * barras leem daqui — se algum item voltar a abrir a navegação, entra nesta
 * lista e aparece nas duas de uma vez.
 */
const navBarraAbertura: { label: string; icon: typeof Boxes; path: string }[] = [
  { label: "HOME", icon: Home, path: "/" },
];

/**
 * O que existe dentro do menu TOOLS.
 *
 * SKU HUNTER está aqui porque pediram ele como submenu de TOOLS: o rótulo na
 * barra virou dropdown e a tela desceu para dentro dele. Rota e ícone não
 * mudam, só o lugar do botão. A barra lateral monta o grupo TOOLS a partir
 * desta mesma lista, na mesma posição — as duas navegações seguem o mesmo
 * padrão de organização.
 */
// VERSÃO ISOLADA — GESTÃO DE TURNO: o grupo TOOLS (SKU HUNTER) não faz parte
// deste módulo, então a lista fica vazia e o grupo não é renderizado.
const itensTools: { label: string; icon: typeof Boxes; path: string }[] = [];

/**
 * Classes por profundidade e por variante de navegação. A indentação visual
 * para no terceiro nível; níveis mais fundos continuam navegáveis, só sem um
 * degrau novo de estilo.
 */
const submenuClassNames = {
  site: ["nav-nested-menu", "nav-deep-menu"],
  side: ["side-nested-submenu", "side-deep-submenu"],
} as const;

type NavVariant = keyof typeof submenuClassNames;

/**
 * Um nível de submenu e, recursivamente, os níveis abaixo dele. A profundidade
 * vem de `managementItems`: acrescentar um `children` é o suficiente para ele
 * aparecer, sem tocar em nenhum consumidor.
 */
function ManagementSubtree({
  nodes,
  variant,
  depth = 1,
  currentPath,
  onSelect,
}: {
  nodes: readonly ManagementNode[];
  variant: NavVariant;
  depth?: number;
  currentPath: string;
  onSelect: (path: string) => void;
}) {
  const classNames = submenuClassNames[variant];
  const className = classNames[depth - 1] ?? classNames[classNames.length - 1];

  return (
    <div className={className}>
      {nodes.map(node => {
        const grandchildren = node.children ?? [];
        return (
          <div key={node.path}>
            <button
              className={currentPath === node.path ? "active" : ""}
              onClick={() => onSelect(node.path)}
              type="button"
            >
              {node.label}
            </button>
            {grandchildren.length > 0 && (
              <ManagementSubtree
                nodes={grandchildren}
                variant={variant}
                depth={depth + 1}
                currentPath={currentPath}
                onSelect={onSelect}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * A tela pedida é a que a navegação marca como ativa.
 *
 * "/" e "" são a mesma rota: o wouter devolve string vazia na raiz, e sem
 * esse trato nenhum item acende logo depois de abrir o app. Serve as duas
 * barras — superior e lateral — para o "ativo" não poder divergir entre elas.
 */
function eRotaAtiva(currentPath: string, path: string): boolean {
  return currentPath === path || (path === "/" && currentPath === "");
}

function getActiveLabel(currentPath: string): string {
  if (currentPath === "/") return "HOME";
  if (currentPath === "/sobre") return "SOBRE";
  if (currentPath === CAMINHO_LOGS) return "LOGS DE USUÁRIO";
  if (currentPath === CAMINHO_ACESSOS) return "GESTÃO DE ACESSOS";
  if (currentPath === CAMINHO_MEU_ACESSO) return "MEU ACESSO";
  return findManagementPage(currentPath)?.label ?? "GESTÃO";
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand-mark ${compact ? "brand-mark-compact" : ""}`}>
      <span className="brand-glyph">
        <span />
        <span />
        <span />
      </span>
      {!compact && (
        <span className="brand-copy">
          <span className="brand-title">
            Smart <span>Inventory</span> <b>PRO</b>
          </span>
          <small>Gestão Inteligente de Estoque</small>
        </span>
      )}
    </div>
  );
}

export function LayoutSwitcher({
  mode,
  onChange,
}: {
  mode: LayoutMode;
  onChange: (mode: LayoutMode) => void;
}) {
  return (
    <div className="layout-switcher" aria-label="Escolher estilo de navegação">
      <span className="switcher-label">Visual</span>
      <button
        className={mode === "site" ? "is-active" : ""}
        onClick={() => onChange("site")}
        type="button"
        title="Modo Site (menu superior)"
      >
        Site
      </button>
      <button
        className={mode === "lateral" ? "is-active" : ""}
        onClick={() => onChange("lateral")}
        type="button"
        title="Modo Lateral (painel WMS sistema)"
      >
        Lateral
      </button>
    </div>
  );
}

function TopNav({
  activeLabel,
  currentPath,
  onNavigate,
  mode,
  setMode,
}: {
  activeLabel: string;
  currentPath: string;
  onNavigate: (path: string) => void;
  mode: LayoutMode;
  setMode: (mode: LayoutMode) => void;
}) {
  const { podeVer, itensMenu, identidade, iniciais, sair } = useAccess();
  const [menuOpen, setMenuOpen] = useState(false);
  const [managementOpen, setManagementOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);

  // A referência de cada `nav-dropdown` é o que define o "fora" do seu
  // submenu: clique cujo alvo não está dentro do gavetão conta como fora.
  const managementRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  const configRef = useRef<HTMLDivElement>(null);

  // Itens que o perfil ativo enxerga ("ver no menu"). As duas barras usam
  // o mesmo filtro vindo do `AccessContext` — contrato em `CONTRATO DE
  // NAVEGAÇÃO` acima.
  const navVisivel = navBarraAbertura.filter(item => podeVer(item.path));
  const toolsVisiveis = itensTools.filter(item => podeVer(item.path));
  const mostraLogs = podeVer(CAMINHO_LOGS);
  const mostraAcessos = podeVer(CAMINHO_ACESSOS);
  const mostraMeuAcesso = podeVer(CAMINHO_MEU_ACESSO);

  /*
   * Clicar fora retrai os submenus.
   *
   * Antes, GESTÃO e TOOLS só fechavam no clique no próprio gatilho ou
   * depois de escolher um item dentro deles. Qualquer outro clique — no
   * cabeçalho, no conteúdo da página — deixava o dropdown aberto
   * por cima da tela, e a única forma de fechar era voltar nele.
   *
   * Cada gavetão é medido por conta própria, e não pela barra inteira: se
   * a medida fosse da barra, um clique em outro item dela manteria
   * o dropdown aberto, porque o alvo estaria dentro da barra.
   *
   * `pointerdown` e não `click`: fecha no momento em que o cursor ou o dedo
   * desaba fora, antes do clique efetivar — assim um item que navega já
   * nasce com os dois fechados.
   *
   * Só anexa com algo aberto: com os dois retraídos não há o que fechar, e
   * a página não precisa ouvir nenhum evento.
   */
  useEffect(() => {
    if (!managementOpen && !toolsOpen && !configOpen) return;

    const fechaFora = (evento: PointerEvent) => {
      const alvo = evento.target as Node;
      if (managementOpen && !managementRef.current?.contains(alvo)) {
        setManagementOpen(false);
      }
      if (toolsOpen && !toolsRef.current?.contains(alvo)) {
        setToolsOpen(false);
      }
      if (configOpen && !configRef.current?.contains(alvo)) {
        setConfigOpen(false);
      }
    };

    document.addEventListener("pointerdown", fechaFora);
    return () => document.removeEventListener("pointerdown", fechaFora);
  }, [managementOpen, toolsOpen, configOpen]);

  const selectNav = (path: string) => {
    onNavigate(path);
    setMenuOpen(false);
  };

  const isManagementActive = itensMenu.some(item =>
    managementItemIsActive(item, currentPath)
  );

  /**
   * A tela pedida é a que a barra marca como ativa. A regra mora em
   * `eRotaAtiva`, que as duas navegações compartilham.
   */
  const rotaAtiva = (path: string) => eRotaAtiva(currentPath, path);

  /**
   * O botão de uma tela com rota. Vem como função porque aparece em dois
   * lugares — na abertura da barra (quando houver item antes do GESTÃO) e
   * dentro do TOOLS — e repetir o JSX faria o ícone e a marcação de "ativo"
   * mudarem em um só.
   *
   * Fecha o menu TOOLS junto, para o item escolhido não deixar o gavetão
   * aberto depois do clique, igual ao que o GESTÃO já faz.
   */
  const botaoDeRota = (item: { label: string; path: string }) => (
    <button
      key={item.label}
      className={rotaAtiva(item.path) ? "active" : ""}
      onClick={() => {
        selectNav(item.path);
        setToolsOpen(false);
      }}
      type="button"
    >
      {item.label === "SKU HUNTER" && (
        <Search
          className="sku-hunt-nav-icon"
          size={15}
          strokeWidth={2.5}
          aria-hidden="true"
        />
      )}
      {item.label}
    </button>
  );

  return (
    <header className="site-header">
      <div className="header-inner">
        <Brand />
        <button
          className="mobile-menu-toggle"
          onClick={() => setMenuOpen(open => !open)}
          aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
          aria-expanded={menuOpen}
          type="button"
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>

        <nav
          className={`site-nav ${menuOpen ? "is-open" : ""}`}
          aria-label="Navegação principal"
        >
          {/* Só o que vem antes do menu GESTÃO. O resto da barra é o menu
              TOOLS (com SKU HUNTER dentro) e, por último, CONFIGURAÇÕES. */}
          {navVisivel.map(botaoDeRota)}

          {itensMenu.length > 0 && (
            <div
              ref={managementRef}
              className={`nav-dropdown ${managementOpen ? "is-open" : ""}`}
            >
              <button
                className={
                  isManagementActive
                    ? "active nav-dropdown-trigger"
                    : "nav-dropdown-trigger"
                }
                onClick={() => setManagementOpen(open => !open)}
                type="button"
                aria-expanded={managementOpen}
              >
                <Settings2 size={15} aria-hidden="true" /> GESTÃO{" "}
                <ChevronDown size={14} aria-hidden="true" />
              </button>
              <div className="nav-dropdown-menu">
                {itensMenu.map(item => {
                  const children = item.children ?? [];
                  const isGroupActive = managementItemIsActive(
                    item,
                    currentPath
                  );
                  return (
                    <div className="nav-management-group" key={item.path}>
                      <button
                        className={isGroupActive ? "active" : ""}
                        onClick={() => {
                          selectNav(item.path);
                          setManagementOpen(false);
                        }}
                        type="button"
                      >
                        {item.label}
                        {children.length > 0 && (
                          <ChevronRight size={13} aria-hidden="true" />
                        )}
                      </button>
                      {children.length > 0 && (
                        <ManagementSubtree
                          nodes={children}
                          variant="site"
                          currentPath={currentPath}
                          onSelect={path => {
                            selectNav(path);
                            setManagementOpen(false);
                          }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TOOLS é um menu porque SKU HUNTER virou submenu dele. Mesmo
              desenho do GESTÃO ao lado: `is-open` no pai é o que mostra a
              lista, e o item ativo também marca o gatilho. Some da barra
              quando o perfil não vê nenhum item de TOOLS. */}
          {toolsVisiveis.length > 0 && (
            <div
              ref={toolsRef}
              className={`nav-dropdown ${toolsOpen ? "is-open" : ""}`}
            >
              <button
                className={
                  toolsVisiveis.some(item => rotaAtiva(item.path))
                    ? "active nav-dropdown-trigger"
                    : "nav-dropdown-trigger"
                }
                onClick={() => setToolsOpen(open => !open)}
                type="button"
                aria-expanded={toolsOpen}
              >
                TOOLS <ChevronDown size={14} aria-hidden="true" />
              </button>
              <div className="nav-dropdown-menu">
                {toolsVisiveis.map(botaoDeRota)}
              </div>
            </div>
          )}

          {/* CONFIGURAÇÕES fecha a barra, na mesma posição em que a lateral
              tem a seção "Configurações". PREFERÊNCIAS é toast nos dois
              lados; LOGS DE USUÁRIO navega e aparece só quando o perfil tem
              o "ver" liberado. */}
          <div
            ref={configRef}
            className={`nav-dropdown ${configOpen ? "is-open" : ""}`}
          >
            <button
              className={
                rotaAtiva(CAMINHO_LOGS) ||
                rotaAtiva(CAMINHO_ACESSOS) ||
                rotaAtiva(CAMINHO_MEU_ACESSO)
                  ? "active nav-dropdown-trigger"
                  : "nav-dropdown-trigger"
              }
              onClick={() => setConfigOpen(open => !open)}
              type="button"
              aria-expanded={configOpen}
            >
              <Settings size={15} aria-hidden="true" /> CONFIGURAÇÕES{" "}
              <ChevronDown size={14} aria-hidden="true" />
            </button>
            <div className="nav-dropdown-menu">
              <button
                type="button"
                onClick={() => {
                  toast("Configurações do WMS em breve.");
                  setConfigOpen(false);
                }}
              >
                PREFERÊNCIAS
              </button>
              {mostraMeuAcesso && (
                <button
                  type="button"
                  className={rotaAtiva(CAMINHO_MEU_ACESSO) ? "active" : ""}
                  onClick={() => {
                    selectNav(CAMINHO_MEU_ACESSO);
                    setConfigOpen(false);
                  }}
                >
                  MEU ACESSO
                </button>
              )}
              {mostraAcessos && (
                <button
                  type="button"
                  className={rotaAtiva(CAMINHO_ACESSOS) ? "active" : ""}
                  onClick={() => {
                    selectNav(CAMINHO_ACESSOS);
                    setConfigOpen(false);
                  }}
                >
                  GESTÃO DE ACESSOS
                </button>
              )}
              {mostraLogs && (
                <button
                  type="button"
                  className={rotaAtiva(CAMINHO_LOGS) ? "active" : ""}
                  onClick={() => {
                    selectNav(CAMINHO_LOGS);
                    setConfigOpen(false);
                  }}
                >
                  LOGS DE USUÁRIO
                </button>
              )}
            </div>
          </div>
        </nav>

        <div className="header-actions">
          <LayoutSwitcher mode={mode} onChange={setMode} />
          {/* Mesmo seletor de perfil do rodapé lateral — vêm do mesmo
              contexto (CONTRATO DE NAVEGAÇÃO: identidade é espelhada). */}
          <PerfilSwitcher />
          <button
            className="icon-button"
            onClick={sair}
            aria-label="Sair da identificação"
            title="Sair da identificação"
            type="button"
          >
            <LogOut size={18} />
          </button>
          <button
            className="icon-button"
            onClick={() =>
              toast(
                "Você está operando no armazém BRFPE1 (Shopee Fulfillment)."
              )
            }
            aria-label="Ajuda"
            type="button"
          >
            <CircleHelp size={18} />
          </button>
          <button
            className="icon-button notification-button"
            onClick={() => toast("Tudo em dia — nenhum alerta novo.")}
            aria-label="Notificações"
            type="button"
          >
            <Bell size={18} />
            <i />
          </button>
          <div className="avatar" title={identidade ?? undefined}>
            {iniciais}
          </div>
        </div>
      </div>
    </header>
  );
}

function SideNav({
  activeLabel,
  currentPath,
  onNavigate,
  mode,
  setMode,
}: {
  activeLabel: string;
  currentPath: string;
  onNavigate: (path: string) => void;
  mode: LayoutMode;
  setMode: (mode: LayoutMode) => void;
}) {
  const [managementOpen, setManagementOpen] = useState(true);
  const [toolsOpen, setToolsOpen] = useState(true);
  // Mesma regra de "ativo" da barra superior, agora que as duas compartilham.
  const rotaAtiva = (path: string) => eRotaAtiva(currentPath, path);
  // Permissões — mesmo filtro da barra superior (contrato em CONTRATO DE
  // NAVEGAÇÃO): as duas navegações só renderizam o que o perfil ativo vê.
  const { podeVer, itensMenu, identidade, perfil, iniciais, sair } =
    useAccess();
  const navVisivel = navBarraAbertura.filter(item => podeVer(item.path));
  const toolsVisiveis = itensTools.filter(item => podeVer(item.path));
  const mostraLogs = podeVer(CAMINHO_LOGS);
  const mostraAcessos = podeVer(CAMINHO_ACESSOS);
  const mostraMeuAcesso = podeVer(CAMINHO_MEU_ACESSO);
  const isManagementActive = itensMenu.some(item =>
    managementItemIsActive(item, currentPath)
  );
  const isToolsActive = toolsVisiveis.some(item => rotaAtiva(item.path));

  return (
    <aside className="side-nav">
      <div className="side-top">
        <Brand />
        <button
          className="icon-button side-menu-button"
          onClick={() => toast("O menu lateral está fixado e expandido.")}
          aria-label="Menu"
          type="button"
        >
          <Menu size={18} />
        </button>
      </div>

      <div className="side-workspace">
        <span className="workspace-label">Workspace ativo</span>
        <button
          className="workspace-select"
          type="button"
          onClick={() => toast("Armazém BRFPE1 selecionado.")}
        >
          <span className="workspace-icon">
            <Warehouse size={16} />
          </span>
          <span>
            <strong>BRFPE1</strong>
            <small>Fulfillment center</small>
          </span>
          <ChevronDown size={15} />
        </button>
      </div>

      <nav className="side-links" aria-label="Navegação lateral">
        {/*
            Mesma organização da barra superior, na mesma ordem: GESTÃO,
            TOOLS (com SKU HUNTER dentro) e, por último, Configurações. Vem
            das mesmas listas — `navBarraAbertura` e `itensTools` —, então
            trocar a ordem em cima troca aqui também.

            O rótulo "Análise" saiu junto com o DASHBOARD: ele agrupava
            DASHBOARD e SKU HUNTER lado a lado, e essa separação não existe
            mais. Ele ficaria apontando para uma tela só, enquanto GESTÃO e
            TOOLS ficariam sem grupo nenhum — o padrão do site não tem
            rótulo.
        */}
        {navVisivel.map(item => {
          const Icon = item.icon;
          const isActive = rotaAtiva(item.path);
          return (
            <button
              key={item.label}
              className={isActive ? "active" : ""}
              onClick={() => onNavigate(item.path)}
              type="button"
            >
              <Icon size={18} />
              <span>{item.label}</span>
              {isActive && <span className="active-line" />}
            </button>
          );
        })}

        {itensMenu.length > 0 && (
          <>
            <button
              type="button"
              className={isManagementActive ? "active" : ""}
              onClick={() => setManagementOpen(open => !open)}
              aria-expanded={managementOpen}
            >
              <Settings2 size={18} />
              <span>GESTÃO</span>
              <ChevronDown
                className={`side-submenu-chevron ${managementOpen ? "is-open" : ""}`}
                size={15}
              />
              {isManagementActive && <span className="active-line" />}
            </button>

            {managementOpen && (
              <div className="side-submenu">
                {itensMenu.map(item => {
                  const children = item.children ?? [];
                  const isGroupActive = managementItemIsActive(
                    item,
                    currentPath
                  );
                  return (
                    <div className="side-management-group" key={item.path}>
                      <button
                        type="button"
                        className={isGroupActive ? "active" : ""}
                        onClick={() => onNavigate(item.path)}
                      >
                        <span>{item.label}</span>
                        {children.length > 0 && <ChevronRight size={13} />}
                      </button>
                      {children.length > 0 && (
                        <ManagementSubtree
                          nodes={children}
                          variant="side"
                          currentPath={currentPath}
                          onSelect={onNavigate}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* TOOLS é um grupo aqui do mesmo jeito que na barra superior: o
            botão abre a lista e o item ativo também marca o gatilho. Começa
            aberto porque o painel lateral tem altura de sobra e SKU HUNTER,
            que antes ficava solto no topo, não pode sumir atrás de um
            fechado. Some quando o perfil não vê nenhum item de TOOLS. */}
        {toolsVisiveis.length > 0 && (
          <>
            <button
              type="button"
              className={isToolsActive ? "active" : ""}
              onClick={() => setToolsOpen(open => !open)}
              aria-expanded={toolsOpen}
            >
              <Wrench size={18} />
              <span>TOOLS</span>
              <ChevronDown
                className={`side-submenu-chevron ${toolsOpen ? "is-open" : ""}`}
                size={15}
              />
              {isToolsActive && <span className="active-line" />}
            </button>

            {toolsOpen && (
              <div className="side-submenu">
                {toolsVisiveis.map(item => {
                  const Icon = item.icon;
                  const isActive = rotaAtiva(item.path);
                  return (
                    <button
                      key={item.label}
                      type="button"
                      className={isActive ? "active" : ""}
                      onClick={() => onNavigate(item.path)}
                    >
                      <Icon size={15} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        <span className="side-section-label side-section-spaced">
          Configurações
        </span>
        <button
          type="button"
          onClick={() => toast("Configurações do WMS em breve.")}
        >
          <Settings2 size={18} />
          <span>Preferências</span>
        </button>
        {mostraMeuAcesso && (
          <button
            type="button"
            className={rotaAtiva(CAMINHO_MEU_ACESSO) ? "active" : ""}
            onClick={() => onNavigate(CAMINHO_MEU_ACESSO)}
          >
            <UserRound size={18} />
            <span>MEU ACESSO</span>
            {rotaAtiva(CAMINHO_MEU_ACESSO) && <span className="active-line" />}
          </button>
        )}
        {/* Mesmo item do grupo CONFIGURAÇÕES da barra superior; aparece só
            com o "ver" liberado para o perfil ativo. */}
        {mostraAcessos && (
          <button
            type="button"
            className={rotaAtiva(CAMINHO_ACESSOS) ? "active" : ""}
            onClick={() => onNavigate(CAMINHO_ACESSOS)}
          >
            <Shield size={18} />
            <span>GESTÃO DE ACESSOS</span>
            {rotaAtiva(CAMINHO_ACESSOS) && <span className="active-line" />}
          </button>
        )}
        {mostraLogs && (
          <button
            type="button"
            className={rotaAtiva(CAMINHO_LOGS) ? "active" : ""}
            onClick={() => onNavigate(CAMINHO_LOGS)}
          >
            <History size={18} />
            <span>LOGS DE USUÁRIO</span>
            {rotaAtiva(CAMINHO_LOGS) && <span className="active-line" />}
          </button>
        )}
      </nav>

      <div className="side-footer">
        <LayoutSwitcher mode={mode} onChange={setMode} />
        {/* Seletor de perfil espelhado com o da barra superior (mesmo
            contexto); some quando o papel só tem um perfil disponível. */}
        <PerfilSwitcher className="mb-4 w-full bg-white/10 border-white/15 text-white data-[placeholder]:text-white/60" />
        <div className="side-profile">
          <span className="flex h-[29px] w-[29px] shrink-0 items-center justify-center rounded-full bg-[#ee4d2d] text-[11px] font-extrabold text-white">
            {iniciais}
          </span>
          <div>
            <strong className="truncate" title={identidade ?? undefined}>
              {identidade ?? "sem identificação"}
            </strong>
            <small>{perfil ? labelDoPerfil(perfil) : "—"}</small>
          </div>
          <button
            type="button"
            onClick={sair}
            aria-label="Sair da identificação"
            title="Sair da identificação"
            className="rounded-md p-1 text-[#8fa7c5] transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  const { mode, setMode } = useLayoutMode();
  const { podeAcessar, identidade } = useAccess();
  const [location, navigate] = useLocation();
  const activeLabel = getActiveLabel(location);
  const rotaRegistrada = useRef<string | null>(null);

  // Registra a troca de tela depois da entrada. A primeira rota não passa
  // por aqui: o login já é registrado no `AccessContext`, e repetir geraria
  // duas linhas para o mesmo instante.
  useEffect(() => {
    if (!identidade) return;
    const rota = location || "/";
    if (rotaRegistrada.current === null) {
      rotaRegistrada.current = rota;
      return;
    }
    if (rotaRegistrada.current === rota) return;
    rotaRegistrada.current = rota;
    void registrarLog("navegacao", { email: identidade, rota });
  }, [identidade, location]);

  // Guardia de rota: perfil ativo sem o "acessar" da tela cai no
  // `AccessDenied` — as duas navegações usam exatamente a mesma checagem
  // (contrato em CONTRATO DE NAVEGAÇÃO). Rota fora da matriz (404) passa,
  // porque la liberar é o guardia não bloquear novidade.
  const rota = location || "/";
  const conteudo = podeAcessar(rota) ? children : <AccessDenied path={rota} />;

  const handleNavigate = (path: string) => {
    navigate(path);
  };

  return (
    <div
      className={`app-shell ${mode === "lateral" ? "app-shell-side" : "app-shell-site"}`}
    >
      {mode === "site" ? (
        <>
          <TopNav
            activeLabel={activeLabel}
            currentPath={location}
            onNavigate={handleNavigate}
            mode={mode}
            setMode={setMode}
          />
          {conteudo}
          <Rodape />
        </>
      ) : (
        <div className="side-layout">
          <SideNav
            activeLabel={activeLabel}
            currentPath={location}
            onNavigate={handleNavigate}
            mode={mode}
            setMode={setMode}
          />
          <div className="side-content">
            <div className="mobile-side-top">
              <Brand compact />
              <button
                className="icon-button"
                type="button"
                onClick={() => setMode("site")}
                title="Mudar para menu superior"
              >
                <ChevronLeft size={18} />
              </button>
            </div>
            {conteudo}
            <Rodape />
          </div>
        </div>
      )}
    </div>
  );
}
