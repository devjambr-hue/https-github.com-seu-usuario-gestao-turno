import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, RefreshCw, Shield, X } from "lucide-react";
import { toast } from "sonner";
import { useAccess } from "@/contexts/AccessContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  aprovarSolicitacao,
  listarSolicitacoesAcesso,
  recusarSolicitacao,
  type SolicitacaoAcesso,
} from "@/lib/acessoSolicitacao";
import { formatarDataHora } from "@/lib/logs";

/**
 * Gestão de acessos (root/programador).
 * Lista solicitações de acesso enviadas pela porta de entrada e permite
 * aprovar ou recusar. Na aprovação, o e-mail (mesmo fictício/fora do domínio)
 * é liberado para entrada e registrado em `emails_liberados` — aprovar não
 * comprova posse da caixa, só autoriza o e-mail declarado no pedido.
 */
export default function Acessos() {
  const { identidade } = useAccess();
  const [itens, setItens] = useState<SolicitacaoAcesso[]>([]);
  const [erro, setErro] = useState<string | undefined>();
  const [carregando, setCarregando] = useState(true);
  const [processando, setProcessando] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    const r = await listarSolicitacoesAcesso();
    setItens(r.itens);
    setErro(r.erro);
    setCarregando(false);
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const pendentes = useMemo(() => itens.filter(i => i.status === "pendente").length, [itens]);

  async function aprovar(item: SolicitacaoAcesso) {
    const obs = window.prompt(`Aprovar acesso para ${item.email}? (observação opcional)`) ?? undefined;
    if (obs === null) return;
    setProcessando(item.id);
    const r = await aprovarSolicitacao(item.id, identidade ?? "root", obs || undefined);
    setProcessando(null);
    if (!r.ok) {
      toast.error(r.erro ?? "Falha ao aprovar.");
      return;
    }
    toast.success(`Acesso liberado para ${r.email ?? item.email}.`);
    void carregar();
  }

  async function recusar(item: SolicitacaoAcesso) {
    const obs = window.prompt(`Recusar solicitação de ${item.email}? (observação opcional)`) ?? undefined;
    if (obs === null) return;
    setProcessando(item.id);
    const r = await recusarSolicitacao(item.id, identidade ?? "root", obs || undefined);
    setProcessando(null);
    if (!r.ok) {
      toast.error(r.erro ?? "Falha ao recusar.");
      return;
    }
    toast.success(`Solicitação recusada: ${item.email}.`);
    void carregar();
  }

  return (
    <div className="p-6 space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-[#ee4d2d]" />
            Gestão de Acessos
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Solicitações enviadas pela porta de entrada. A liberação é feita pelo
            root/programador: ao aprovar, o e-mail (inclusive fictício/fora do domínio)
            passa a poder entrar.
          </p>
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
              erro ? "border-amber-200 bg-amber-50 text-amber-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            <span>
              {erro ? (
                <>Não foi possível carregar: {erro}</>
              ) : (
                <>
                  <b>{itens.length}</b> solicitação(ões), <b>{pendentes}</b> pendente(s).
                </>
              )}
            </span>
            <Button variant="ghost" size="sm" onClick={() => void carregar()} disabled={carregando}>
              <RefreshCw className={`mr-2 h-3.5 w-3.5 ${carregando ? "animate-spin" : ""}`} />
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
                <TableHead className="w-[150px]">Data</TableHead>
                <TableHead>E-mail solicitado</TableHead>
                <TableHead>Nome</TableHead>
                <TableHead>Motivo</TableHead>
                <TableHead className="w-[110px]">Status</TableHead>
                <TableHead>Decisão</TableHead>
                <TableHead className="w-[180px]">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {itens.map(item => (
                <TableRow key={item.id}>
                  <TableCell className="whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                    {formatarDataHora(item.created_at)}
                  </TableCell>
                  <TableCell className="text-xs font-semibold">{item.email}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{item.nome || "—"}</TableCell>
                  <TableCell className="text-xs text-muted-foreground max-w-[260px] truncate" title={item.motivo || ""}>
                    {item.motivo || "—"}
                  </TableCell>
                  <TableCell>
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        item.status === "aprovado"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : item.status === "recusado"
                            ? "border-red-200 bg-red-50 text-red-700"
                            : "border-amber-200 bg-amber-50 text-amber-800"
                      }`}
                    >
                      {item.status}
                    </span>
                  </TableCell>
                  <TableCell className="text-[11px] text-muted-foreground">
                    {item.decidido_por ? (
                      <>
                        {item.decidido_por}
                        {item.decidido_em ? ` · ${formatarDataHora(item.decidido_em)}` : ""}
                        {item.observacao ? <div className="truncate max-w-[220px]" title={item.observacao}>{item.observacao}</div> : null}
                      </>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell>
                    {item.status === "pendente" ? (
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          className="h-7 bg-emerald-600 hover:bg-emerald-700 text-white px-2"
                          disabled={processando === item.id}
                          onClick={() => void aprovar(item)}
                        >
                          <Check className="h-3.5 w-3.5 mr-1" /> Aprovar
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 border-red-200 text-red-600 hover:bg-red-50 px-2"
                          disabled={processando === item.id}
                          onClick={() => void recusar(item)}
                        >
                          <X className="h-3.5 w-3.5 mr-1" /> Recusar
                        </Button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {itens.length === 0 && (
            <p className="p-6 text-center text-sm text-muted-foreground">
              {carregando ? "Carregando solicitações…" : "Nenhuma solicitação registrada."}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
