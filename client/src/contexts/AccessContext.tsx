import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { gas } from "@/api/gas";
import { isGasRuntime } from "@/lib/gasEnv";
import {
  IDENTIDADE_STORAGE_KEY,
  PERFIL_STORAGE_KEY,
  configPadrao,
  filtraNodosVisiveis,
  iniciaisDoEmail,
  papelDoEmail,
  perfisPermitidos,
  podeAcessar as abreRota,
  podeVer as veRota,
  type ConfigAcessos,
  type Papel,
  type Perfil,
} from "@shared/permissions";
import { managementItems, type ManagementNode } from "@shared/management";
import { limparChaveDaUrl } from "@/lib/apiKey";
import { registrarLog } from "@/lib/logs";
import { papelLiberado } from "@/lib/acessoParticular";
import { buscarRootEmail } from "@/lib/rootEmail";
import { buscarConfigAcesso } from "@/lib/acessoConfig";

/**
 * Identificação e permissões na ponta do cliente.
 *
 * O fluxo é: sem e-mail identificado → tela de entrada (`AccessGate`);
 * com e-mail → papel derivado do domínio/listas, perfil ativo escolhido
 * dentro do que o papel permite, e a matriz `ver`/`acessar` filtrando as
 * duas barras de menu e a abertura de cada rota.
 *
 * A identificação fica no `localStorage` (mesmo padrão do `LayoutContext`)
 * e é revalidada contra a configuração a cada mudança: se o domínio mudar
 * ou o e-mail sair das listas, a identificação antiga é descartada e a
 * pessoa volta para a tela de entrada com o motivo.
 */
interface AccessContextType {
  /** Configuração vigente (padrão enquanto a consulta não retorna). */
  config: ConfigAcessos;
  /** `false` quando não há banco e estamos nos padrões em memória. */
  persisted: boolean;
  /** Enquanto a RPC do root não responde, não se pode negar identidade antiga. */
  configCarregando: boolean;
  /** E-mail identificado, ou `null` na tela de entrada. */
  identidade: string | null;
  papel: Papel | null;
  /** Perfil ativo (o escolhido, se o papel ainda o permitir). */
  perfil: Perfil | null;
  /** Perfis que o seletor oferece a este papel. */
  perfisDisponiveis: Perfil[];
  /** Motivo do bloqueio a exibir na tela de entrada, quando houver. */
  bloqueio: string | null;
  /**
   * `true` quando o e-mail está no domínio liberado; `false` = negado.
   * `metodo`/`detalhe` só alimentam o log de entrada (e-mail ou chave).
   */
  identificar: (
    email: string,
    metodo?: "email" | "chave",
    detalhe?: string
  ) => boolean;
  /** Identifica um e-mail liberado pelo root (pode ser fora do domínio). */
  identificarAprovado: (email: string, papel: Papel, detalhe?: string) => void;
  sair: () => void;
  trocarPerfil: (perfil: Perfil) => void;
  podeVer: (path: string) => boolean;
  podeAcessar: (path: string) => boolean;
  /** Árvore do GESTÃO já filtrada pelo "ver" do perfil ativo. */
  itensMenu: readonly ManagementNode[];
  /** Iniciais do avatar, derivadas do e-mail identificado. */
  iniciais: string;
}

const AccessContext = createContext<AccessContextType | undefined>(undefined);

function lerChave(chave: string): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

function escreverChave(chave: string, valor: string): void {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    // Storage indisponível: a identificação vale só nesta sessão.
  }
}

function apagarChave(chave: string): void {
  try {
    localStorage.removeItem(chave);
  } catch {
    // Ignore storage write errors
  }
}

const IDENTIDADE_APROVADA_KEY = "smart-inventory-identidade-aprovada";

// Papel escolhido pelo root para um e-mail fora do domínio. Fica no navegador
// para que o recarregamento mantenha as mesmas permissões sem nova consulta.
const IDENTIDADE_PAPEL_KEY = "smart-inventory-identidade-papel";

function lerPapelExterno(): Papel | null {
  const bruto = lerChave(IDENTIDADE_PAPEL_KEY);
  return bruto === "root" || bruto === "gestor" || bruto === "usuario" ? bruto : null;
}

export const AccessProvider = ({ children }: { children: ReactNode }) => {
  const consulta = isGasRuntime
    ? useQuery({
        queryKey: ["platform-config"],
        queryFn: () => gas.platform.getConfig(),
        staleTime: 30_000,
      })
    : useQuery({
        queryKey: ["platform-config"],
        queryFn: async () => {
          const root = await buscarRootEmail();
          const config = configPadrao();
          return {
            config: root ? { ...config, rootEmails: [root] } : config,
            persisted: Boolean(root),
          };
        },
        staleTime: 30_000,
      });

  const configBase = consulta.data?.config ?? configPadrao();
  const persisted = consulta.data?.persisted ?? false;

  const [identidade, setIdentidade] = useState<string | null>(() =>
    lerChave(IDENTIDADE_STORAGE_KEY)
  );
  const [perfilSalvo, setPerfilSalvo] = useState<Perfil | null>(() => {
    const bruto = lerChave(PERFIL_STORAGE_KEY);
    return bruto === "root" || bruto === "gestor" || bruto === "operador"
      ? bruto
      : null;
  });
  const [bloqueio, setBloqueio] = useState<string | null>(null);
  const [aprovadoExterno, setAprovadoExterno] = useState<boolean>(
    () => lerChave(IDENTIDADE_APROVADA_KEY) === "1"
  );
  const [papelExterno, setPapelExterno] = useState<Papel | null>(lerPapelExterno);

  const papelBase = identidade ? papelDoEmail(identidade, configBase) : null;
  const papel: Papel | null =
    papelBase ?? (identidade && aprovadoExterno ? (papelExterno ?? "usuario") : null);

  // E-mails liberados fora do domínio têm matriz própria no banco. Enquanto
  // ela não chega, a config global responde só como ponto de partida — o
  // guardião fica em carregando para não aplicar permissão emprestada.
  const deveBuscarConfig =
    !isGasRuntime && Boolean(identidade) && papel !== null && papel !== "root";
  const consultaConfigUsuario = useQuery({
    queryKey: ["acesso-config", identidade, papel],
    queryFn: () => buscarConfigAcesso(identidade ?? "", papel ?? "usuario"),
    enabled: deveBuscarConfig,
    staleTime: 30_000,
  });
  const configCarregando =
    consulta.isPending ||
    consulta.isLoading ||
    (deveBuscarConfig && consultaConfigUsuario.isLoading);
  const config = useMemo<ConfigAcessos>(() => {
    const propria = consultaConfigUsuario.data;
    if (!propria || papel === "root") return configBase;
    return { ...configBase, permissoes: propria.permissoes };
  }, [configBase, consultaConfigUsuario.data, papel]);
  const perfisPermitidosDoSistema = papel ? perfisPermitidos(papel) : [];
  const perfisDisponiveis = consultaConfigUsuario.data?.perfis.length
    ? perfisPermitidosDoSistema.filter(perfil =>
        consultaConfigUsuario.data?.perfis.includes(perfil)
      )
    : perfisPermitidosDoSistema;

  // Chave da URL some da barra de endereços assim que a pessoa já está
  // identificada — inclusive quando abre um link com chave estando logada.
  useEffect(() => {
    if (identidade) limparChaveDaUrl();
  }, [identidade]);

  // Identificação antiga que não passa mais na porta: apaga e devolve à tela
  // de entrada. Exceção: e-mail liberado por aprovação do root (pode ser fora
  // do domínio) — valida em segundo plano e revoga se não estiver mais liberado.
  useEffect(() => {
    if (!identidade || configCarregando) return;
    if (papelDoEmail(identidade, config)) return;
    if (aprovadoExterno) {
      let ativo = true;
      void papelLiberado(identidade).then(papel => {
        if (!ativo) return;
        if (papel) {
          setPapelExterno(papel);
          escreverChave(IDENTIDADE_PAPEL_KEY, papel);
          return;
        }
        apagarChave(IDENTIDADE_STORAGE_KEY);
        apagarChave(IDENTIDADE_APROVADA_KEY);
        apagarChave(IDENTIDADE_PAPEL_KEY);
        setAprovadoExterno(false);
        setPapelExterno(null);
        setBloqueio("Sua liberação de acesso não está mais ativa. Solicite acesso novamente.");
        setIdentidade(null);
      });
      return () => {
        ativo = false;
      };
    }
    apagarChave(IDENTIDADE_STORAGE_KEY);
    setBloqueio(
      `Seu e-mail não é mais aceito no domínio @${config.dominio}. Informe outro e-mail para entrar.`
    );
    setIdentidade(null);
  }, [identidade, config, aprovadoExterno, configCarregando]);

  const perfil: Perfil | null =
    perfilSalvo && perfisDisponiveis.includes(perfilSalvo)
      ? perfilSalvo
      : (perfisDisponiveis[0] ?? null);

  const identificar = useCallback(
    (
      digitado: string,
      metodo: "email" | "chave" = "email",
      detalhe?: string
    ): boolean => {
      const email = digitado.trim().toLowerCase();
      if (!papelDoEmail(email, config)) return false;
      setIdentidade(email);
      setBloqueio(null);
      setAprovadoExterno(false);
      setPapelExterno(null);
      apagarChave(IDENTIDADE_APROVADA_KEY);
      apagarChave(IDENTIDADE_PAPEL_KEY);
      escreverChave(IDENTIDADE_STORAGE_KEY, email);
      void registrarLog(
        metodo === "chave" ? "login_chave" : "login_email",
        { email, detalhe }
      );
      return true;
    },
    [config]
  );

  const identificarAprovado = useCallback(
    (digitado: string, papel: Papel, detalhe?: string) => {
      const email = digitado.trim().toLowerCase();
      if (!email) return;
      setIdentidade(email);
      setBloqueio(null);
      setAprovadoExterno(true);
      setPapelExterno(papel);
      escreverChave(IDENTIDADE_STORAGE_KEY, email);
      escreverChave(IDENTIDADE_APROVADA_KEY, "1");
      escreverChave(IDENTIDADE_PAPEL_KEY, papel);
      void registrarLog("login_email", { email, detalhe: detalhe ?? "acesso liberado pelo root" });
    },
    []
  );

  const sair = useCallback(() => {
    if (identidade) void registrarLog("saida", { email: identidade });
    apagarChave(IDENTIDADE_STORAGE_KEY);
    apagarChave(PERFIL_STORAGE_KEY);
    apagarChave(IDENTIDADE_APROVADA_KEY);
    apagarChave(IDENTIDADE_PAPEL_KEY);
    setBloqueio(null);
    setPerfilSalvo(null);
    setAprovadoExterno(false);
    setPapelExterno(null);
    setIdentidade(null);
  }, [identidade]);

  const trocarPerfil = useCallback((novo: Perfil) => {
    setPerfilSalvo(novo);
    escreverChave(PERFIL_STORAGE_KEY, novo);
  }, []);

  const podeVer = useCallback(
    (path: string) => veRota(perfil, config.permissoes, path),
    [perfil, config.permissoes]
  );
  const podeAcessar = useCallback(
    (path: string) => abreRota(perfil, config.permissoes, path),
    [perfil, config.permissoes]
  );

  const itensMenu = useMemo(
    () => filtraNodosVisiveis(managementItems, config.permissoes, perfil),
    [config.permissoes, perfil]
  );

  const value = useMemo<AccessContextType>(
    () => ({
      config,
      persisted,
      configCarregando,
      identidade,
      papel,
      perfil,
      perfisDisponiveis,
      bloqueio,
      identificar,
      identificarAprovado,
      sair,
      trocarPerfil,
      podeVer,
      podeAcessar,
      itensMenu,
      iniciais: identidade ? iniciaisDoEmail(identidade) : "?",
    }),
    [
      config,
      persisted,
      configCarregando,
      identidade,
      papel,
      perfil,
      perfisDisponiveis,
      bloqueio,
      identificar,
      identificarAprovado,
      sair,
      trocarPerfil,
      podeVer,
      podeAcessar,
      itensMenu,
    ]
  );

  return (
    <AccessContext.Provider value={value}>{children}</AccessContext.Provider>
  );
};

export function useAccess() {
  const context = useContext(AccessContext);
  if (!context) {
    throw new Error("useAccess must be used within an AccessProvider");
  }
  return context;
}



