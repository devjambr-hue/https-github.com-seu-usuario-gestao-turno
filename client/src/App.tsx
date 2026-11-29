import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import PlanoInventario from "./pages/PlanoInventario";
import Home from "./pages/Home";
import PlanoAcao from "./pages/PlanoAcao";
import PlanoExecucao from "./pages/PlanoExecucao";
import PassagemTurno from "./pages/PassagemTurno";
import Colaboradores from "./pages/Colaboradores";
import Logs from "./pages/Logs";
import Acessos from "./pages/Acessos";
import MeuAcesso from "./pages/MeuAcesso";
import Sobre from "./pages/Sobre";

/**
 * VERSÃO ISOLADA — GESTÃO DE TURNO (somente front-end)
 * Somente as telas do módulo de Gestão de Turno têm rota:
 *   - Plano de Inventário  → /gestao/turnos (+ plano-inventario)
 *   - Plano de Ação        → /gestao/turnos/plano-acao
 *   - Plano de Execução    → /gestao/turnos/plano-execucao
 *   - Passagem de Turno    → /gestao/turnos/passagem-turno
 * As demais funcionalidades (SKU Hunter, Etiquetas, Plataforma) foram
 * removidas nesta extração.
 */
function Router() {
  return (
    <Switch>
      {/* Home é a tela de entrada; o Plano de Inventário segue acessível
          pelas rotas dedicadas abaixo. */}
      <Route path={"/"} component={Home} />
      <Route path={"/gestao/turnos"} component={PlanoInventario} />
      <Route
        path={"/gestao/turnos/plano-inventario"}
        component={PlanoInventario}
      />
      <Route path={"/gestao/turnos/plano-acao"} component={PlanoAcao} />
      <Route path={"/gestao/turnos/plano-execucao"} component={PlanoExecucao} />
      <Route path={"/gestao/turnos/passagem-turno"} component={PassagemTurno} />
      <Route path={"/gestao/turnos/colaboradores"} component={Colaboradores} />
      <Route path={"/logs"} component={Logs} />
      <Route path={"/acessos"} component={Acessos} />
      <Route path={"/meu-acesso"} component={MeuAcesso} />
      {/* SOBRE saiu do menu; a rota segue disponível por URL direta. */}
      <Route path={"/sobre"} component={Sobre} />
      <Route path={"/404"} component={NotFound} />
      {/* Final fallback route */}
      <Route component={NotFound} />
    </Switch>
  );
}

import { LayoutProvider } from "./contexts/LayoutContext";
import { AccessProvider, useAccess } from "./contexts/AccessContext";
import AccessGate from "./components/AccessGate";
import { PlanoAcaoProvider } from "./contexts/PlanoAcaoContext";
import { ExecucaoProvider } from "./contexts/ExecucaoContext";
import AppLayout from "./components/AppLayout";

/**
 * Sem e-mail identificado no domínio liberado não existe app: a porta de
 * entrada substitui o layout inteiro (menu, rotas e conteúdo ficam fora do
 * ar). Com identificação, o guardia de rota dentro do `AppLayout` passa a
 * valer — ver `podeAcessar` em `AccessContext`.
 */
function Aplicacao() {
  const { identidade, perfil } = useAccess();
  if (!identidade || !perfil) return <AccessGate />;
  return (
    <AppLayout>
      <Router />
    </AppLayout>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <LayoutProvider>
          {/* A ordem importa: o de execução consome o do plano, porque os cards
              do Kanban se originam das linhas da matriz 5W2H. */}
          <PlanoAcaoProvider>
            <ExecucaoProvider>
              <AccessProvider>
                <TooltipProvider>
                  <Toaster />
                  <Aplicacao />
                </TooltipProvider>
              </AccessProvider>
            </ExecucaoProvider>
          </PlanoAcaoProvider>
        </LayoutProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
