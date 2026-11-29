import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { KeyRound, Loader2, Lock, Send } from "lucide-react";
import { toast } from "sonner";
import { Brand } from "@/components/AppLayout";
import { useAccess } from "@/contexts/AccessContext";
import {
  lerChaveDaUrl,
  limparChaveDaUrl,
  pareceChave,
  validarChaveApi,
} from "@/lib/apiKey";
import { solicitarAcesso } from "@/lib/acessoSolicitacao";
import { papelLiberado } from "@/lib/acessoParticular";

/**
 * Porta de entrada da plataforma.
 *
 * Dois jeitos de entrar, com a mesma identidade por trás:
 *
 *   - e-mail do domínio liberado (`@gestao-turno.local` por padrão);
 *   - e-mail root único, lido do banco (pode estar fora do domínio);
 *   - e-mail fora do domínio liberado pelo root em `/acessos`, com o papel
 *     escolhido por ele;
 *   - chave de API (`jam_…`), digitada no campo ou recebida pelo link
 *     `?chave=jam_…`. A chave é conferida no banco (só o hash fica salvo) e
 *     identifica o dono dela — quem usa não precisa saber o e-mail.
 *
 * Qualquer outro domínio é negado aqui mesmo, com a mensagem dizendo qual é
 * o domínio aceito. Dentro do domínio, o e-mail define o papel (root / gestor
 * / usuário) — ver `shared/permissions.ts`.
 *
 * Renderizada no lugar do layout inteiro (App.tsx): sem identificação não
 * existe menu, rota nem conteúdo para mostrar.
 */
export default function AccessGate() {
  const { config, configCarregando, identificar, identificarAprovado, bloqueio } =
    useAccess();
  const [valor, setValor] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [validando, setValidando] = useState(false);
  const [mostrarSolicitacao, setMostrarSolicitacao] = useState(false);
  const [nomeSolicitacao, setNomeSolicitacao] = useState("");
  const [motivoSolicitacao, setMotivoSolicitacao] = useState("");
  const [enviandoSolicitacao, setEnviandoSolicitacao] = useState(false);

  /** Já tentou a chave da URL nesta montagem (evita laço no StrictMode). */
  const chaveDaUrlTratada = useRef(false);

  /**
   * Confere a chave e, se valer, identifica o dono dela. Não mexe em estado
   * de tela: devolve o resultado para quem chamou decidir como mostrar.
   */
  const aplicarChave = useCallback(
    async (
      chave: string
    ): Promise<{ ok: boolean; erro?: string; nome?: string }> => {
      const resultado = await validarChaveApi(chave);

      if (!resultado.valido || !resultado.email) {
        return {
          ok: false,
          erro: resultado.erro ?? "Chave inválida ou revogada.",
        };
      }

      if (!identificar(resultado.email, "chave", resultado.nome)) {
        return {
          ok: false,
          erro: `A chave pertence a ${resultado.email}, que não é do domínio @${config.dominio}.`,
        };
      }

      return { ok: true, nome: resultado.nome };
    },
    [config.dominio, identificar]
  );

  // Link com chave (`?chave=jam_…`): entra direto e limpa a URL para a chave
  // não ficar no histórico nem em print de tela.
  useEffect(() => {
    if (chaveDaUrlTratada.current) return;
    chaveDaUrlTratada.current = true;

    const chave = lerChaveDaUrl();
    if (!chave) return;

    let ativo = true;
    setValidando(true);

    void aplicarChave(chave).then(resultado => {
      if (!ativo) return;
      setValidando(false);

      if (!resultado.ok) {
        setErro(resultado.erro ?? "Chave inválida ou revogada.");
        return;
      }

      limparChaveDaUrl();
      toast.success(
        `Acesso liberado pela chave${resultado.nome ? ` "${resultado.nome}"` : ""}.`
      );
    });

    return () => {
      ativo = false;
    };
  }, [aplicarChave]);

  const enviar = async (evento: FormEvent) => {
    evento.preventDefault();
    const digitado = valor.trim();
    if (!digitado) {
      setErro("Informe um e-mail ou uma chave de API.");
      return;
    }

    if (pareceChave(digitado)) {
      setValidando(true);
      const resultado = await aplicarChave(digitado);
      setValidando(false);

      if (!resultado.ok) {
        setErro(resultado.erro ?? "Chave inválida ou revogada.");
        return;
      }

      setErro(null);
      setValor("");
      toast.success(
        `Acesso liberado pela chave${resultado.nome ? ` "${resultado.nome}"` : ""}.`
      );
      return;
    }

    if (identificar(digitado)) {
      setErro(null);
      toast(`Acesso liberado para ${digitado.toLowerCase()}.`);
      return;
    }

    // O domínio é o caminho normal; esta consulta cobre quem o root liberou fora
    // dele. Pedido pendente não entra: só a liberação grava em `emails_liberados`.
    setValidando(true);
    const papel = await papelLiberado(digitado);
    setValidando(false);
    if (papel) {
      identificarAprovado(digitado, papel, "acesso liberado pelo root");
      setErro(null);
      toast(`Acesso liberado para ${digitado.toLowerCase()}.`);
      return;
    }

    setErro(
      `Acesso negado: e-mail fora do domínio @${config.dominio} e sem liberação aprovada. Você pode solicitar acesso abaixo.`
    );
    setMostrarSolicitacao(true);
  };

  const enviarSolicitacao = async (evento: FormEvent) => {
    evento.preventDefault();
    const email = valor.trim().toLowerCase();
    if (!email) {
      toast.error("Informe o e-mail para solicitar acesso.");
      return;
    }
    // Reaproveita o e-mail digitado na entrada — quem foi negado não redigita.
    // O envio só cria a solicitação pendente; quem libera é o root.
    setEnviandoSolicitacao(true);
    const r = await solicitarAcesso({
      email,
      nome: nomeSolicitacao,
      motivo: motivoSolicitacao,
    });
    setEnviandoSolicitacao(false);
    if (!r.ok) {
      toast.error(r.erro ?? "Não foi possível enviar a solicitação.");
      return;
    }
    toast.success("Solicitação enviada. Aguarde a liberação pelo root/programador.");
    setNomeSolicitacao("");
    setMotivoSolicitacao("");
    setMostrarSolicitacao(false);
  };

  const mensagem = erro ?? bloqueio;

  return (
    <main className="construction-page" style={{ minHeight: "100vh" }}>
      <div className="construction-orbit construction-orbit-one" />
      <div className="construction-orbit construction-orbit-two" />
      <section className="construction-card" aria-labelledby="titulo-entrada">
        <div className="construction-brand">JAMES</div>
        <div className="construction-topline">
          <span>
            <span className="construction-status-dot" /> ACESSO RESTRITO
          </span>
          <Brand compact />
        </div>
        <span className="construction-kicker">
          <Lock size={13} /> IDENTIFIQUE-SE
        </span>
        <h1 id="titulo-entrada">
          Entrar na <em>plataforma</em>
          <span className="heading-dot">.</span>
        </h1>
        <p>
          Informe o seu e-mail ou a sua chave de API. Entram endereços do
          domínio <b>@{config.dominio}</b>, o e-mail root configurado, e-mails
          liberados pelo root e chaves emitidas para eles.
        </p>

        <form
          onSubmit={enviar}
          className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center"
        >
          <input
            type="text"
            value={valor}
            onChange={evento => {
              setValor(evento.target.value);
              if (erro) setErro(null);
            }}
            placeholder={`seunome@${config.dominio} ou jam_…`}
            aria-label="E-mail ou chave de API"
            autoFocus
            autoComplete="off"
            spellCheck={false}
            disabled={validando || configCarregando}
            className="h-[39px] w-full rounded-lg border border-[#dce4ed] bg-white px-3 text-sm text-[#113366] shadow-xs outline-none transition-colors focus:border-[#ee4d2d] disabled:opacity-70 sm:w-72"
          />
          <button
            type="submit"
            disabled={validando || configCarregando}
            className="construction-primary h-[39px] rounded-lg px-6 text-[11px] font-bold disabled:opacity-70"
          >
            {validando || configCarregando ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 size={13} className="animate-spin" /> Validando
              </span>
            ) : (
              "Entrar"
            )}
          </button>
        </form>

        {mensagem && (
          <p role="alert" className="mt-4 text-[11px] font-bold text-[#ee4d2d]">
            {mensagem}
          </p>
        )}

        <p className="mt-4 inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#8a97a8]">
          <KeyRound size={11} /> Também dá para entrar pelo link com{" "}
          <code className="rounded bg-[#f2f5f9] px-1 py-0.5 text-[10px] text-[#41577a]">
            ?chave=jam_…
          </code>
        </p>

        <div className="mt-5 border-t border-[#e7edf5] pt-4">
          <button
            type="button"
            onClick={() => setMostrarSolicitacao(v => !v)}
            className="text-[11px] font-bold text-[#113366] underline underline-offset-2 hover:text-[#ee4d2d]"
          >
            {mostrarSolicitacao ? "Fechar solicitação de acesso" : "Solicitar acesso"}
          </button>
          {mostrarSolicitacao && (
            <form onSubmit={enviarSolicitacao} className="mt-3 space-y-2 text-left">
              <p className="text-[10px] text-[#5f6f86]">
                Informe o e-mail (pode ser fictício para identificação interna). A liberação será feita no acesso root/programador.
              </p>
              <input
                value={valor}
                onChange={evento => setValor(evento.target.value)}
                placeholder="E-mail para solicitar acesso"
                className="h-[36px] w-full rounded-lg border border-[#dce4ed] bg-white px-3 text-sm text-[#113366] outline-none focus:border-[#ee4d2d]"
              />
              <input
                value={nomeSolicitacao}
                onChange={e => setNomeSolicitacao(e.target.value)}
                placeholder="Nome (opcional)"
                className="h-[36px] w-full rounded-lg border border-[#dce4ed] bg-white px-3 text-sm text-[#113366] outline-none focus:border-[#ee4d2d]"
              />
              <textarea
                value={motivoSolicitacao}
                onChange={e => setMotivoSolicitacao(e.target.value)}
                placeholder="Motivo/observação (opcional)"
                rows={2}
                className="w-full rounded-lg border border-[#dce4ed] bg-white px-3 py-2 text-sm text-[#113366] outline-none focus:border-[#ee4d2d]"
              />
              <button
                type="submit"
                disabled={enviandoSolicitacao}
                className="construction-primary inline-flex h-[36px] items-center gap-2 rounded-lg px-4 text-[11px] font-bold disabled:opacity-70"
              >
                {enviandoSolicitacao ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                Enviar solicitação
              </button>
            </form>
          )}
        </div>

        <p className="construction-note mt-5">
          Gestores principais confirmados e a conta root já estão cadastrados;
          e-mails do domínio ou liberados por aprovação do root podem entrar.
        </p>
      </section>
    </main>
  );
}
