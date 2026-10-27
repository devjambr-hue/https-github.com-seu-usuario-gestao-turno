import { useState, type FormEvent } from "react";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { Brand } from "@/components/AppLayout";
import { useAccess } from "@/contexts/AccessContext";

/**
 * Porta de entrada da plataforma.
 *
 * Só passa quem informa um e-mail do domínio liberado (`@shopee.com` por
 * padrão); qualquer outro domínio é negado aqui mesmo, com a mensagem
 * dizendo qual é o domínio aceito. Dentro do domínio, o e-mail define o
 * papel (root / gestor / usuário) — ver `shared/permissions.ts`.
 *
 * Renderizada no lugar do layout inteiro (App.tsx): sem identificação não
 * existe menu, rota nem conteúdo para mostrar.
 */
export default function AccessGate() {
  const { config, identificar, bloqueio } = useAccess();
  const [valor, setValor] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  const mensagem = erro ?? bloqueio;

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    if (!identificar(valor)) {
      setErro(
        `Acesso negado: informe um e-mail do domínio @${config.dominio}. Outros domínios não são aceitos.`
      );
      return;
    }
    setErro(null);
    toast(`Acesso liberado para ${valor.trim().toLowerCase()}.`);
  };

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
          Informe o seu e-mail corporativo. Só entram endereços do domínio{" "}
          <b>@{config.dominio}</b> — outros domínios são recusados na porta de
          entrada.
        </p>

        <form
          onSubmit={enviar}
          className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center"
        >
          <input
            type="email"
            value={valor}
            onChange={evento => {
              setValor(evento.target.value);
              if (erro) setErro(null);
            }}
            placeholder={`seunome@${config.dominio}`}
            aria-label="E-mail corporativo"
            autoFocus
            autoComplete="email"
            className="h-[39px] w-full rounded-lg border border-[#dce4ed] bg-white px-3 text-sm text-[#113366] shadow-xs outline-none transition-colors focus:border-[#ee4d2d] sm:w-72"
          />
          <button
            type="submit"
            className="construction-primary h-[39px] rounded-lg px-6 text-[11px] font-bold"
          >
            Entrar
          </button>
        </form>

        {mensagem && (
          <p role="alert" className="mt-4 text-[11px] font-bold text-[#ee4d2d]">
            {mensagem}
          </p>
        )}

        <p className="construction-note mt-5">
          Gestores principais confirmados e a conta root já estão cadastrados;
          dentro do domínio, o seu e-mail define o perfil de acesso.
        </p>
      </section>
    </main>
  );
}
