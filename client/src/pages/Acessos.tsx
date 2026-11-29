import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, Plus, RefreshCw, Settings2, Shield, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useAccess } from "@/contexts/AccessContext";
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
  aprovarSolicitacao,
  listarSolicitacoesAcesso,
  recusarSolicitacao,
  type SolicitacaoAcesso,
} from "@/lib/acessoSolicitacao";
import { formatarDataHora } from "@/lib/logs";
import {
  adicionarEmailParticular,
  listarEmailsParticulares,
  removerEmailParticular,
  type EmailLiberado,
  type PapelLiberavel,
} from "@/lib/acessoParticular";
import {
  buscarConfigAcesso,
  salvarConfigAcesso,
  type ConfigAcessoUsuario,
} from "@/lib/acessoConfig";
import {
  CAMINHO_MEU_ACESSO,
  catalogoAcessos,
  labelDoPerfil,
  matrizInicial,
  normalizaPermissoes,
  perfisPermitidos,
  type Perfil,
  type Permissoes,
} from "@shared/permissions";

/**
 * Gestão de acessos (root/programador).
 * Lista solicitações para aprovar/recusar e permite adicionar ou remover
 * e-mails diretamente como usuário ou gestor. Cada liberação ganha uma matriz
 * própria, editável só aqui; Root é um e-mail único, definido no banco e fora
 * desta tela. Sem Auth, a liberação autoriza o endereço declarado, mas não
 * comprova a posse da caixa.
 */
export default function Acessos() {
  const { identidade } = useAccess();
  const [itens, setItens] = useState<SolicitacaoAcesso[]>([]);
  const [erro, setErro] = useState<string | undefined>();
  const [carregando, setCarregando] = useState(true);
  const [processando, setProcessando] = useState<string | null>(null);
  const [liberados, setLiberados] = useState<EmailLiberado[]>([]);
  const [erroLiberados, setErroLiberados] = useState<string | undefined>();
  const [novoEmail, setNovoEmail] = useState("");
  const [novoPapel, setNovoPapel] = useState<PapelLiberavel>("usuario");
  const [adicionando, setAdicionando] = useState(false);
  const [removendo, setRemovendo] = useState<string | null>(null);
  const [editando, setEditando] = useState<EmailLiberado | null>(null);
  const [configEditando, setConfigEditando] = useState<ConfigAcessoUsuario | null>(null);
  const [matrizEditando, setMatrizEditando] = useState<Permissoes | null>(null);
  const [perfisEditando, setPerfisEditando] = useState<Perfil[]>([]);
  const [salvandoConfig, setSalvandoConfig] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    const [solicitacoes, liberacao] = await Promise.all([
      listarSolicitacoesAcesso(),
      listarEmailsParticulares(),
    ]);
    setItens(solicitacoes.itens);
    setErro(solicitacoes.erro);
    setLiberados(liberacao.itens);
    setErroLiberados(liberacao.erro);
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

  async function adicionar(evento: FormEvent) {
    evento.preventDefault();
    const email = novoEmail.trim().toLowerCase();
    if (!email || !email.includes("@")) {
      toast.error("Informe um e-mail válido.");
      return;
    }
    setAdicionando(true);
    const r = await adicionarEmailParticular({
      email,
      papel: novoPapel,
      liberadoPor: identidade ?? "root",
      permissoes: matrizInicial(novoPapel),
      perfis: perfisPermitidos(novoPapel),
    });
    setAdicionando(false);
    if (!r.ok) {
      toast.error(r.erro ?? "Falha ao adicionar o e-mail.");
      return;
    }
    toast.success(`Acesso liberado para ${email} como ${novoPapel}.`);
    setNovoEmail("");
    setNovoPapel("usuario");
    void carregar();
  }

  async function remover(item: EmailLiberado) {
    setRemovendo(item.email);
    const r = await removerEmailParticular(item.email);
    setRemovendo(null);
    if (!r.ok) {
      toast.error(r.erro ?? "Falha ao remover o e-mail.");
      return;
    }
    toast.success(`Acesso removido: ${item.email}.`);
    void carregar();
  }

  async function abrirEditor(item: EmailLiberado) {
    setEditando(item);
    const cfg = await buscarConfigAcesso(item.email, item.papel);
    setConfigEditando(cfg);
    setMatrizEditando(normalizaPermissoes(cfg.permissoes));
    setPerfisEditando(cfg.perfis);
  }

  function fecharEditor() {
    setEditando(null);
    setConfigEditando(null);
    setMatrizEditando(null);
    setPerfisEditando([]);
  }

  function alternarPerfil(perfil: Perfil) {
    setPerfisEditando(atual =>
      atual.includes(perfil)
        ? atual.filter(item => item !== perfil)
        : [...atual, perfil]
    );
  }

  function alternarPermissao(
    perfil: Perfil,
    path: string,
    campo: "ver" | "acessar"
  ) {
    setMatrizEditando(atual => {
      if (!atual) return atual;
      const linha = atual[perfil]?.[path] ?? { ver: false, acessar: false };
      return {
        ...atual,
        [perfil]: {
          ...(atual[perfil] ?? {}),
          [path]: { ...linha, [campo]: !linha[campo] },
        },
      };
    });
  }

  async function salvarEditor() {
    if (!editando || !matrizEditando) return;
    if (perfisEditando.length === 0) {
      toast.error("Selecione ao menos um perfil para este acesso.");
      return;
    }
    setSalvandoConfig(true);
    const r = await salvarConfigAcesso({
      email: editando.email,
      permissoes: matrizEditando,
      perfis: perfisEditando,
      liberadoPor: identidade ?? "root",
    });
    setSalvandoConfig(false);
    if (!r.ok) {
      toast.error(r.erro ?? "Falha ao salvar o acesso.");
      return;
    }
    toast.success(`Acesso personalizado de ${editando.email} salvo.`);
    fecharEditor();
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
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="h-5 w-5 text-[#ee4d2d]" />
            Acesso particular
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Adicione um e-mail fora do domínio padrão como usuário ou gestor. Cada
            e-mail recebe uma matriz própria: o que for personalizado aqui não
            muda a config global nem o acesso de outra pessoa. Root é um e-mail
            único, fixado no banco. Sem Auth, a liberação autoriza o endereço
            declarado — não prova a posse da caixa.
          </p>

          <form onSubmit={adicionar} className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end">
            <div className="space-y-1">
              <Label htmlFor="email-particular">E-mail</Label>
              <Input
                id="email-particular"
                type="email"
                value={novoEmail}
                onChange={e => setNovoEmail(e.target.value)}
                placeholder="nome@exemplo.com"
                className="h-9"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="papel-particular">Papel</Label>
              <select
                id="papel-particular"
                value={novoPapel}
                onChange={e =>
                  setNovoPapel(e.target.value === "gestor" ? "gestor" : "usuario")
                }
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="usuario">Usuário</option>
                <option value="gestor">Gestor</option>
              </select>
            </div>
            <Button type="submit" disabled={adicionando} className="h-9">
              <Plus className="mr-2 h-3.5 w-3.5" />
              {adicionando ? "Adicionando…" : "Adicionar"}
            </Button>
          </form>

          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>E-mail liberado</TableHead>
                  <TableHead className="w-[100px]">Papel</TableHead>
                  <TableHead className="w-[180px]">Liberado por</TableHead>
                  <TableHead className="w-[150px]">Data</TableHead>
                  <TableHead className="w-[230px]">Ação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {liberados.map(item => (
                  <TableRow key={item.email}>
                    <TableCell className="text-xs font-semibold">{item.email}</TableCell>
                    <TableCell className="text-xs capitalize">{item.papel}</TableCell>
                    <TableCell className="text-[11px] text-muted-foreground">
                      {item.liberado_por || "—"}
                    </TableCell>
                    <TableCell className="text-[11px] text-muted-foreground">
                      {item.created_at ? formatarDataHora(item.created_at) : "—"}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2"
                          onClick={() => void abrirEditor(item)}
                        >
                          <Settings2 className="mr-1 h-3.5 w-3.5" /> Personalizar
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 border-red-200 px-2 text-red-600 hover:bg-red-50"
                          disabled={removendo === item.email}
                          onClick={() => void remover(item)}
                        >
                          <Trash2 className="mr-1 h-3.5 w-3.5" /> Remover
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {liberados.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="p-4 text-center text-xs text-muted-foreground">
                      Nenhum e-mail liberado fora do domínio.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {erroLiberados && (
            <p className="text-xs text-amber-700">
              Não foi possível carregar a lista de liberados: {erroLiberados}
            </p>
          )}
        </CardContent>
      </Card>

      {editando && configEditando && matrizEditando && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between gap-2 text-sm">
              <span className="flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-[#ee4d2d]" />
                Acesso de {editando.email}
              </span>
              <Button variant="ghost" size="sm" onClick={fecharEditor} aria-label="Fechar editor">
                <X className="h-4 w-4" />
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs text-muted-foreground">
              Matriz exclusiva deste e-mail
              {configEditando.personalizado ? " (personalizada)" : " (cópia inicial dos padrões)"}.
              Alterar aqui não afeta a config global nem outro acesso. A tela
              "Meu acesso" de cada pessoa é sempre liberada.
            </p>

            <div className="flex flex-wrap gap-4">
              {perfisPermitidos(editando.papel).map(perfil => (
                <label key={perfil} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={perfisEditando.includes(perfil)}
                    onChange={() => alternarPerfil(perfil)}
                  />
                  {labelDoPerfil(perfil)}
                </label>
              ))}
            </div>

            {perfisEditando.map(perfil => (
              <div key={perfil} className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Rota</TableHead>
                      <TableHead className="w-[100px]">Ver no menu</TableHead>
                      <TableHead className="w-[100px]">Abrir tela</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {catalogoAcessos().map(({ path, label }) => {
                      const fixo = path === CAMINHO_MEU_ACESSO;
                      const permissao = matrizEditando[perfil]?.[path] ?? {
                        ver: false,
                        acessar: false,
                      };
                      return (
                        <TableRow key={path}>
                          <TableCell className="text-xs">
                            {label}{" "}
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {path}
                            </span>
                          </TableCell>
                          <TableCell>
                            <input
                              type="checkbox"
                              aria-label={`Ver ${path} como ${perfil}`}
                              checked={fixo || permissao.ver}
                              disabled={fixo}
                              onChange={() => alternarPermissao(perfil, path, "ver")}
                            />
                          </TableCell>
                          <TableCell>
                            <input
                              type="checkbox"
                              aria-label={`Abrir ${path} como ${perfil}`}
                              checked={fixo || permissao.acessar}
                              disabled={fixo}
                              onChange={() => alternarPermissao(perfil, path, "acessar")}
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            ))}

            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={fecharEditor}>
                Cancelar
              </Button>
              <Button size="sm" onClick={() => void salvarEditor()} disabled={salvandoConfig}>
                <Check className="mr-2 h-3.5 w-3.5" />
                {salvandoConfig ? "Salvando…" : "Salvar acesso"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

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
