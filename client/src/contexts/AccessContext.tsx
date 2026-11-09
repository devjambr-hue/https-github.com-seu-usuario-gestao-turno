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
import { trpc } from "@/lib/trpc";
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

export const AccessProvider = ({ children }: { children: ReactNode }) => {
  const consulta = isGasRuntime
    ? useQuery({
        queryKey: ["platform-config"],
        queryFn: () => gas.platform.getConfig(),
        staleTime: 30_000,
      })
    : trpc.platform.getConfig.useQuery(undefined, { staleTime: 30_000 });

  const config = consulta.data?.config ?? configPadrao();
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

  const papel = identidade ? papelDoEmail(identidade, config) : null;
  const perfisDisponiveis = papel ? perfisPermitidos(papel) : [];

  // Chave da URL some da barra de endereços assim que a pessoa já está
  // identificada — inclusive quando abre um link com chave estando logada.
  useEffect(() => {
    if (identidade) limparChaveDaUrl();
  }, [identidade]);

  // Identificação antiga que não passa mais na porta (domínio trocou ou o
  // e-mail saiu das listas): apaga e devolve a pessoa à tela de entrada
  // explicando o motivo — sem esse passo o app ficaria montado sem papel.
  useEffect(() => {
    if (!identidade || papelDoEmail(identidade, config)) return;
    apagarChave(IDENTIDADE_STORAGE_KEY);
    setBloqueio(
      `Seu e-mail não é mais aceito no domínio @${config.dominio}. Informe outro e-mail para entrar.`
    );
    setIdentidade(null);
  }, [identidade, config]);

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
      escreverChave(IDENTIDADE_STORAGE_KEY, email);
      void registrarLog(
        metodo === "chave" ? "login_chave" : "login_email",
        { email, detalhe }
      );
      return true;
    },
    [config]
  );

  const sair = useCallback(() => {
    if (identidade) void registrarLog("saida", { email: identidade });
    apagarChave(IDENTIDADE_STORAGE_KEY);
    apagarChave(PERFIL_STORAGE_KEY);
    setBloqueio(null);
    setPerfilSalvo(null);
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
      identidade,
      papel,
      perfil,
      perfisDisponiveis,
      bloqueio,
      identificar,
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
      identidade,
      papel,
      perfil,
      perfisDisponiveis,
      bloqueio,
      identificar,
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



