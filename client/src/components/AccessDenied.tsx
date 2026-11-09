import { Home, ShieldAlert } from "lucide-react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useAccess } from "@/contexts/AccessContext";
import { labelDoPerfil } from "@shared/permissions";

/**
 * Tela mostrada quando a rota atual não tem o "acessar" liberado para o
 * perfil ativo: o menu já escondia o item (o "ver"), e quem digitou o
 * endereço direto cai aqui em vez de abrir a página.
 *
 * Caminho fora da matriz (404) não passa por este guardia — `podeAcessar`
 * libera o que não está no catálogo, para o 404 continuar sendo 404.
 */
export default function AccessDenied({ path }: { path: string }) {
  const { perfil } = useAccess();
  const [, navigate] = useLocation();

  return (
    <main className="construction-page">
      <div className="construction-orbit construction-orbit-one" />
      <div className="construction-orbit construction-orbit-two" />
      <section className="construction-card" aria-labelledby="titulo-negado">
        <div className="construction-topline">
          <span>
            <span className="construction-status-dot" /> ACESSO NEGADO
          </span>
          <span>SEGURANÇA / PERMISSÕES</span>
        </div>
        <span className="construction-kicker">
          <ShieldAlert size={13} /> PERMISSÃO INSUFICIENTE
        </span>
        <h1 id="titulo-negado">
          Acesso <em>negado</em>
          <span className="heading-dot">.</span>
        </h1>
        <p>
          O perfil <b>{perfil ? labelDoPerfil(perfil) : "sem perfil"}</b> não
          tem permissão para abrir <b>{path}</b>. Peça a liberação ao gestor
          responsável pela matriz de permissões, na coluna "Acessar".
        </p>
        <div className="construction-actions">
          <Button
            type="button"
            className="construction-primary"
            onClick={() => navigate("/")}
          >
            <Home size={16} /> Voltar ao início
          </Button>
        </div>
      </section>
    </main>
  );
}
