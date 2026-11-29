import { useCallback, useEffect, useMemo, useState } from "react";
import { History, RefreshCw, Search } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  EVENTOS,
  ROTULO_EVENTO,
  carregarLogs,
  familiaDoEvento,
  formatarDataHora,
  listarUsuariosDoLog,
  type RegistroLog,
} from "@/lib/logs";

/**
 * Logs de usuário.
 *
 * Janela de acompanhamento do uso da aplicação de gestão: entradas (e-mail
 * ou chave), saídas, telas abertas e alterações no cadastro. A leitura é
 * paginada por data — o banco guarda tudo, a tela mostra o recorte pedido.
 *
 * O acesso é restrito a gestor/root pela matriz de permissões (`/logs` nasce
 * fechada para operador, ver `shared/permissions.ts`). O histórico fica no
 * Supabase; nenhum detalhe pode carregar chave de API — quem lê esta tela não
 * deveria herdar credencial por causa de um log.
 */

type Periodo = "hoje" | "7" | "30" | "tudo";

const PERIODO_OPCOES: { valor: Periodo; rotulo: string }[] = [
  { valor: "hoje", rotulo: "Hoje" },
  { valor: "7", rotulo: "Últimos 7 dias" },
  { valor: "30", rotulo: "Últimos 30 dias" },
  { valor: "tudo", rotulo: "Tudo" },
];

const LIMITE = 300;

function desdeDoPeriodo(periodo: Periodo): string | undefined {
  if (periodo === "tudo") return undefined;
  const data = new Date();
  if (periodo === "hoje") {
    data.setHours(0, 0, 0, 0);
  } else {
    data.setDate(data.getDate() - Number(periodo));
  }
  return data.toISOString();
}

const CLASSE_FAMILIA: Record<string, string> = {
  entrada: "border-emerald-200 bg-emerald-50 text-emerald-700",
  saida: "border-slate-200 bg-slate-50 text-slate-600",
  navegacao: "border-sky-200 bg-sky-50 text-sky-700",
  alteracao: "border-amber-200 bg-amber-50 text-amber-800",
};

export default function Logs() {
  const [itens, setItens] = useState<RegistroLog[]>([]);
  const [total, setTotal] = useState(0);
  const [erro, setErro] = useState<string | undefined>();
  const [carregando, setCarregando] = useState(true);

  const [busca, setBusca] = useState("");
  const [usuario, setUsuario] = useState("");
  const [evento, setEvento] = useState("");
  const [periodo, setPeriodo] = useState<Periodo>("7");

  const [usuarios, setUsuarios] = useState<string[]>([]);

  const carregar = useCallback(async () => {
    setCarregando(true);
    const resultado = await carregarLogs({
      limite: LIMITE,
      busca,
      email: usuario || undefined,
      evento: evento || undefined,
      desde: desdeDoPeriodo(periodo),
    });
    setItens(resultado.itens);
    setTotal(resultado.total);
    setErro(resultado.erro);
    setCarregando(false);
  }, [busca, usuario, evento, periodo]);

  // Busca digitada espera o usuário parar de escrever; os selects aplicam na
  // hora (o `useEffect` roda de novo a cada mudança de filtro).
  useEffect(() => {
    const timer = setTimeout(() => void carregar(), busca ? 400 : 0);
    return () => clearTimeout(timer);
  }, [carregar, busca]);

  useEffect(() => {
    void listarUsuariosDoLog().then(setUsuarios);
    // Outra pessoa pode ter gerado log enquanto a aba estava em segundo plano;
    // voltar a ela atualiza a janela sem depender do botão Recarregar.
    const aoFocar = () => void carregar();
    window.addEventListener("focus", aoFocar);
    return () => window.removeEventListener("focus", aoFocar);
  }, [carregar]);

  // `eventos` é a contagem do banco; `noDia` e `pessoas` vêm só do recorte
  // carregado (no máximo LIMITE linhas). Não são o mesmo universo de propósito:
  // o total responde quantos houve, os outros descrevem o que está na tela.
  const resumo = useMemo(() => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const doDia = itens.filter(item => new Date(item.created_at) >= hoje);
    return {
      eventos: total,
      noDia: doDia.length,
      pessoas: new Set(doDia.map(item => item.email)).size,
    };
  }, [itens, total]);

  return (
    <div className="p-6 space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-[#ee4d2d]" />
            Logs de Usuário
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Quem entrou, como entrou, que telas abriu e o que alterou no
            cadastro. Registro só de leitura: nada aqui pode ser editado ou
            apagado pelo app.
          </p>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1">
              <Label>Buscar</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={busca}
                  onChange={e => setBusca(e.target.value)}
                  placeholder="E-mail, tela ou detalhe"
                  className="pl-8"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Usuário</Label>
              <select
                value={usuario}
                onChange={e => setUsuario(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">Todos</option>
                {usuarios.map(email => (
                  <option key={email} value={email}>
                    {email}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label>Evento</Label>
              <select
                value={evento}
                onChange={e => setEvento(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">Todos</option>
                {EVENTOS.map(codigo => (
                  <option key={codigo} value={codigo}>
                    {ROTULO_EVENTO[codigo] ?? codigo}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label>Período</Label>
              <select
                value={periodo}
                onChange={e => setPeriodo(e.target.value as Periodo)}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {PERIODO_OPCOES.map(opcao => (
                  <option key={opcao.valor} value={opcao.valor}>
                    {opcao.rotulo}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
              erro
                ? "border-amber-200 bg-amber-50 text-amber-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            <span>
              {erro ? (
                <>Não foi possível ler os logs: {erro}</>
              ) : (
                <>
                  <b>{resumo.eventos}</b> registro(s) neste recorte —{" "}
                  {resumo.noDia} hoje, de {resumo.pessoas} usuário(s). Mostrando
                  até {LIMITE}.
                </>
              )}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void carregar()}
              disabled={carregando}
            >
              <RefreshCw
                className={`mr-2 h-3.5 w-3.5 ${carregando ? "animate-spin" : ""}`}
              />
              Recarregar
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[150px]">Data / hora</TableHead>
                <TableHead className="w-[220px]">Usuário</TableHead>
                <TableHead className="w-[180px]">Evento</TableHead>
                <TableHead className="w-[210px]">Tela</TableHead>
                <TableHead>Detalhe</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {itens.map(item => (
                <TableRow key={item.id}>
                  <TableCell className="whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                    {formatarDataHora(item.created_at)}
                  </TableCell>
                  <TableCell className="text-xs">
                    {item.email || "—"}
                  </TableCell>
                  <TableCell>
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        CLASSE_FAMILIA[familiaDoEvento(item.evento)] ??
                        CLASSE_FAMILIA.alteracao
                      }`}
                    >
                      {ROTULO_EVENTO[item.evento] ?? item.evento}
                    </span>
                  </TableCell>
                  <TableCell className="font-mono text-[11px] text-muted-foreground">
                    {item.rota || "—"}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {item.detalhe || "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {itens.length === 0 && (
            <p className="p-6 text-center text-sm text-muted-foreground">
              {carregando
                ? "Carregando registros…"
                : "Nenhum registro para os filtros escolhidos."}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
