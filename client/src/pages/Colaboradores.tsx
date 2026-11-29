import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Trash2,
  Pencil,
  Plus,
  Save,
  X,
  RotateCcw,
  Cloud,
  CloudOff,
  RefreshCw,
} from "lucide-react";
import { carregarColaboradores, type Colaborador } from "@/lib/colaboradoresLocal";
import { carregarFuncoes, novoIdFuncao } from "@/lib/funcoesLocal";
import { useAccess } from "@/contexts/AccessContext";
import { registrarLog } from "@/lib/logs";
import {
  atualizarColaboradorRemoto,
  carregarDadosInventario,
  criarColaboradorRemoto,
  excluirColaboradorRemoto,
  salvarFuncoesRemoto,
  type OrigemInventario,
} from "@/lib/inventarioSupabase";
import {
  funcoesPadrao,
  normalizarTexto,
  type FuncaoConfig,
} from "@shared/colaboradorFuncao";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const TURNO_OPCOES = ["Turno 1", "Turno 2", "Turno 3"];

const FORM_VAZIO = {
  nome: "",
  colaborador: "",
  funcao: "",
  turno: "",
  email: "",
  codigo_alocacao: "",
};

const FORM_FUNCAO_VAZIO = {
  nome: "",
  termos: "",
};

export default function Colaboradores() {
  const { identidade } = useAccess();
  // Abre com a cópia do navegador e busca o banco em seguida: a tela nunca
  // fica vazia esperando rede.
  const [items, setItems] = useState<Colaborador[]>(() =>
    carregarColaboradores()
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(FORM_VAZIO);
  const [funcaoOutro, setFuncaoOutro] = useState(false);

  const [funcoes, setFuncoes] = useState<FuncaoConfig[]>(() =>
    carregarFuncoes()
  );
  const [novaFuncao, setNovaFuncao] = useState(FORM_FUNCAO_VAZIO);
  const [funcaoEditando, setFuncaoEditando] = useState<string | null>(null);

  const [origem, setOrigem] = useState<OrigemInventario>("local");
  const [erroSync, setErroSync] = useState<string | undefined>();
  const [carregando, setCarregando] = useState(true);

  const carregar = useCallback(async () => {
    setCarregando(true);
    const dados = await carregarDadosInventario();
    setItems(dados.colaboradores);
    setFuncoes(dados.funcoes);
    setOrigem(dados.origem);
    setErroSync(dados.erro);
    setCarregando(false);
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  // Ao voltar o foco para a aba, relê o banco: a alteração pode ter sido feita
  // em outro dispositivo.
  useEffect(() => {
    const aoFocar = () => void carregar();
    window.addEventListener("focus", aoFocar);
    return () => window.removeEventListener("focus", aoFocar);
  }, [carregar]);

  /** Registra o resultado de uma escrita e avisa quando caiu no modo local. */
  const conferirSincronizacao = (resultado: {
    sincronizado: boolean;
    erro?: string;
  }) => {
    if (resultado.sincronizado) {
      setOrigem("supabase");
      setErroSync(undefined);
      return;
    }
    setOrigem("local");
    setErroSync(resultado.erro);
    toast.warning("Salvo apenas neste navegador.", {
      description:
        resultado.erro ?? "O Supabase não respondeu; tente novamente.",
    });
  };

  const resetForm = () => {
    setForm(FORM_VAZIO);
    setEditingId(null);
    setFuncaoOutro(false);
  };

  const salvar = async () => {
    if (!form.nome.trim()) {
      toast.error("Nome é obrigatório.");
      return;
    }
    if (funcaoOutro && !form.funcao.trim()) {
      toast.error("Especifique a função.");
      return;
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      toast.error("Informe um e-mail válido.");
      return;
    }

    const payload = {
      nome: form.nome.trim(),
      colaborador: form.colaborador.trim(),
      funcao: form.funcao.trim(),
      turno: form.turno.trim(),
      email: form.email.trim().toLowerCase(),
      codigo_alocacao: form.codigo_alocacao.trim(),
    };

    const resultado = editingId
      ? await atualizarColaboradorRemoto(editingId, payload)
      : await criarColaboradorRemoto(payload);

    setItems(resultado.itens);
    conferirSincronizacao(resultado);

    if (resultado.sincronizado) {
      void registrarLog(
        editingId ? "colaborador_editado" : "colaborador_criado",
        { email: identidade ?? undefined, detalhe: payload.nome }
      );
      toast.success(
        editingId ? "Colaborador atualizado." : "Colaborador cadastrado."
      );
    }
    resetForm();
  };

  const editar = (c: Colaborador) => {
    // Se a função não está na lista configurada, abre o campo livre para não
    // perder valores legados ou digitados manualmente antes do cadastro existir.
    const funcaoConhecida = funcoes.some(
      f => normalizarTexto(f.nome) === normalizarTexto(c.funcao)
    );
    setEditingId(c.id);
    setFuncaoOutro(c.funcao.trim() !== "" && !funcaoConhecida);
    setForm({
      nome: c.nome,
      colaborador: c.colaborador,
      funcao: c.funcao,
      turno: c.turno,
      email: c.email,
      codigo_alocacao: c.codigo_alocacao,
    });
  };

  const deletar = async (id: string) => {
    if (!confirm("Deseja realmente excluir este colaborador?")) return;
    const alvo = items.find(item => item.id === id);
    const resultado = await excluirColaboradorRemoto(id);
    setItems(resultado.itens);
    conferirSincronizacao(resultado);
    if (editingId === id) resetForm();
    if (resultado.sincronizado) {
      void registrarLog("colaborador_excluido", {
        email: identidade ?? undefined,
        detalhe: alvo?.nome,
      });
      toast.success("Colaborador excluído.");
    }
  };

  const total = useMemo(() => items.length, [items]);

  // ─── Configuração das funções ──────────────────────────────────────────────

  const cancelarEdicaoFuncao = () => {
    setNovaFuncao(FORM_FUNCAO_VAZIO);
    setFuncaoEditando(null);
  };

  const iniciarEdicaoFuncao = (funcao: FuncaoConfig) => {
    setFuncaoEditando(funcao.id);
    setNovaFuncao({ nome: funcao.nome, termos: funcao.termos.join(", ") });
  };

  const salvarFuncaoConfig = async () => {
    const nome = novaFuncao.nome.trim();
    if (!nome) {
      toast.error("Informe o nome da função.");
      return;
    }

    const termosDigitados = novaFuncao.termos
      .split(",")
      .map(termo => termo.trim())
      .filter(Boolean);
    // Sem palavra-chave digitada, o próprio nome da função é usado no vínculo
    // com o plano — evita função configurada que nunca encontra linha.
    const termos = termosDigitados.length ? termosDigitados : [nome];

    const nomeNormalizado = normalizarTexto(nome);
    const duplicada = funcoes.some(
      f => f.id !== funcaoEditando && normalizarTexto(f.nome) === nomeNormalizado
    );
    if (duplicada) {
      toast.error("Já existe uma função com esse nome.");
      return;
    }

    const atualizadas = funcaoEditando
      ? funcoes.map(f => (f.id === funcaoEditando ? { ...f, nome, termos } : f))
      : [...funcoes, { id: novoIdFuncao(), nome, termos }];

    setFuncoes(atualizadas);
    const resultado = await salvarFuncoesRemoto(atualizadas);
    conferirSincronizacao(resultado);
    if (resultado.sincronizado) {
      void registrarLog(
        funcaoEditando ? "funcao_atualizada" : "funcao_adicionada",
        { email: identidade ?? undefined, detalhe: nome }
      );
      toast.success(funcaoEditando ? "Função atualizada." : "Função adicionada.");
    }
    cancelarEdicaoFuncao();
  };

  const excluirFuncaoConfig = async (funcao: FuncaoConfig) => {
    if (
      !confirm(
        `Remover a função "${funcao.nome}"? Os colaboradores já cadastrados com ela continuam salvos.`
      )
    ) {
      return;
    }
    const atualizadas = funcoes.filter(f => f.id !== funcao.id);
    setFuncoes(atualizadas);
    const resultado = await salvarFuncoesRemoto(atualizadas);
    conferirSincronizacao(resultado);
    if (funcaoEditando === funcao.id) cancelarEdicaoFuncao();
    if (resultado.sincronizado) {
      void registrarLog("funcao_removida", {
        email: identidade ?? undefined,
        detalhe: funcao.nome,
      });
      toast.success("Função removida.");
    }
  };

  const restaurarPadrao = async () => {
    if (!confirm("Restaurar a lista padrão de funções? A configuração atual será substituída.")) {
      return;
    }
    const padrao = funcoesPadrao();
    setFuncoes(padrao);
    const resultado = await salvarFuncoesRemoto(padrao);
    conferirSincronizacao(resultado);
    cancelarEdicaoFuncao();
    if (resultado.sincronizado) {
      void registrarLog("funcoes_restauradas", {
        email: identidade ?? undefined,
      });
      toast.success("Funções padrão restauradas.");
    }
  };

  return (
    <div className="p-6 space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Cadastro de Colaboradores — Inventário</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1">
              <Label>Nome</Label>
              <Input
                value={form.nome}
                onChange={e => setForm(f => ({ ...f, nome: e.target.value }))}
                placeholder="Nome completo"
              />
            </div>
            <div className="space-y-1">
              <Label>Colaborador</Label>
              <Input
                value={form.colaborador}
                onChange={e => setForm(f => ({ ...f, colaborador: e.target.value }))}
                placeholder="Código/ID do colaborador"
              />
            </div>
            <div className="space-y-1">
              <Label>E-mail</Label>
              <Input
                type="email"
                value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                placeholder="nome@gestao-turno.local"
              />
            </div>
            <div className="space-y-1">
              <Label>Código de alocação</Label>
              <Input
                value={form.codigo_alocacao}
                onChange={e =>
                  setForm(f => ({ ...f, codigo_alocacao: e.target.value }))
                }
                placeholder="Ex.: ALOC-00123"
              />
            </div>
            <div className="space-y-1">
              <Label>Função</Label>
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={funcaoOutro ? "__outro__" : form.funcao}
                onChange={e => {
                  const valor = e.target.value;
                  if (valor === "__outro__") {
                    setFuncaoOutro(true);
                    setForm(f => ({ ...f, funcao: "" }));
                  } else {
                    setFuncaoOutro(false);
                    setForm(f => ({ ...f, funcao: valor }));
                  }
                }}
              >
                <option value="">Selecione</option>
                {funcoes.map(funcao => (
                  <option key={funcao.id} value={funcao.nome}>
                    {funcao.nome}
                  </option>
                ))}
                <option value="__outro__">Outro (especificar)</option>
              </select>
              {funcaoOutro && (
                <Input
                  className="mt-2"
                  value={form.funcao}
                  onChange={e => setForm(f => ({ ...f, funcao: e.target.value }))}
                  placeholder="Descreva a função"
                />
              )}
            </div>
            <div className="space-y-1">
              <Label>Turno</Label>
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={form.turno}
                onChange={e => setForm(f => ({ ...f, turno: e.target.value }))}
              >
                <option value="">Selecione</option>
                {TURNO_OPCOES.map(t => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex gap-2">
            <Button onClick={salvar}>
              {editingId ? (
                <>
                  <Save className="mr-2 h-4 w-4" /> Salvar
                </>
              ) : (
                <>
                  <Plus className="mr-2 h-4 w-4" /> Cadastrar
                </>
              )}
            </Button>
            {editingId && (
              <Button variant="outline" onClick={resetForm}>
                <X className="mr-2 h-4 w-4" /> Cancelar
              </Button>
            )}
          </div>
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
              carregando && origem === "local"
                ? "border-slate-200 bg-slate-50 text-slate-600"
                : origem === "supabase"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-amber-200 bg-amber-50 text-amber-800"
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {carregando && origem === "local" ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Conectando ao Supabase…
                </>
              ) : origem === "supabase" ? (
                <>
                  <Cloud className="h-4 w-4" />
                  Sincronizado com o Supabase — o cadastro vale para todos os
                  dispositivos.
                </>
              ) : (
                <>
                  <CloudOff className="h-4 w-4" />
                  Sem conexão com o Supabase: as alterações ficam só neste
                  navegador.
                  {erroSync ? ` (${erroSync})` : ""}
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
        <CardHeader>
          <CardTitle>Funções do inventário (configurável)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Estas funções alimentam o seletor de Função do cadastro e ligam cada
            colaborador à linha correspondente do Plano de Inventário. As
            palavras-chave são comparadas com o nome da linha no plano — por
            exemplo, "conferente" reconhece a linha "Conferentes de Inventário".
          </p>

          <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[1fr_1.4fr_auto]">
            <div className="space-y-1">
              <Label>Nome da função</Label>
              <Input
                value={novaFuncao.nome}
                onChange={e =>
                  setNovaFuncao(f => ({ ...f, nome: e.target.value }))
                }
                placeholder="Ex.: Auxiliar de inventário"
              />
            </div>
            <div className="space-y-1">
              <Label>Palavras-chave (separadas por vírgula)</Label>
              <Input
                value={novaFuncao.termos}
                onChange={e =>
                  setNovaFuncao(f => ({ ...f, termos: e.target.value }))
                }
                placeholder="Ex.: auxiliar, apoio"
              />
            </div>
            <div className="flex gap-2">
              <Button onClick={salvarFuncaoConfig}>
                {funcaoEditando ? (
                  <>
                    <Save className="mr-2 h-4 w-4" /> Salvar
                  </>
                ) : (
                  <>
                    <Plus className="mr-2 h-4 w-4" /> Adicionar
                  </>
                )}
              </Button>
              {funcaoEditando && (
                <Button variant="outline" onClick={cancelarEdicaoFuncao}>
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>

          {funcoes.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhuma função configurada. O cadastro fica apenas com a opção
              "Outro (especificar)".
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Função</TableHead>
                  <TableHead>Palavras-chave</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {funcoes.map(funcao => (
                  <TableRow key={funcao.id}>
                    <TableCell className="font-medium">{funcao.nome}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {funcao.termos.join(", ") || "—"}
                    </TableCell>
                    <TableCell className="space-x-2 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => iniciarEdicaoFuncao(funcao)}
                        aria-label={`Editar ${funcao.nome}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => excluirFuncaoConfig(funcao)}
                        aria-label={`Remover ${funcao.nome}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          <div className="flex justify-end">
            <Button variant="outline" size="sm" onClick={restaurarPadrao}>
              <RotateCcw className="mr-2 h-4 w-4" /> Restaurar funções padrão
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Colaboradores cadastrados ({total})</CardTitle>
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhum colaborador cadastrado.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Colaborador</TableHead>
                  <TableHead>E-mail</TableHead>
                  <TableHead>Código de alocação</TableHead>
                  <TableHead>Função</TableHead>
                  <TableHead>Turno</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map(c => (
                  <TableRow key={c.id}>
                    <TableCell>{c.nome}</TableCell>
                    <TableCell>{c.colaborador || "—"}</TableCell>
                    <TableCell>{c.email || "—"}</TableCell>
                    <TableCell>{c.codigo_alocacao || "—"}</TableCell>
                    <TableCell>{c.funcao || "—"}</TableCell>
                    <TableCell>{c.turno || "—"}</TableCell>
                    <TableCell className="text-right space-x-2">
                      <Button size="sm" variant="outline" onClick={() => editar(c)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => deletar(c.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
