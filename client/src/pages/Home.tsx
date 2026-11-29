import { DragEvent, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import {
  Download,
  Edit2,
  GripVertical,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { IDENTIDADE_STORAGE_KEY } from "@shared/permissions";
import {
  MAX_BOTOES,
  normalizarLista,
  type BotaoGrade,
} from "@shared/homeGrade";
import { getOwnerEmail } from "@/lib/supabase";
import {
  carregarGradeRemota,
  descarregarGradeRemota,
  salvarGradeRemota,
} from "@/lib/homeGrade";

const STORAGE_KEY = "home-grade-botoes-v1";
const COLUNAS = 6;
const LINHAS = 5;
const BOTOES_INICIAIS = COLUNAS * LINHAS;

function padrao(): BotaoGrade[] {
  return Array.from({ length: BOTOES_INICIAIS }, (_, i) => ({
    nome: `Botão ${i + 1}`,
    link: "",
    cor: "",
    alarme: false,
    alarmeHorario: "",
    alarmeDias: [0, 1, 2, 3, 4, 5, 6],
    alarmeDisparadoEm: "",
    checklist: false,
    checklistItens: [],
    trilha: false,
    trilhaItens: [],
  }));
}

function carregar(): BotaoGrade[] {
  try {
    const bruto = localStorage.getItem(STORAGE_KEY);
    if (!bruto) return padrao();
    const dados = JSON.parse(bruto);
    const lista = normalizarLista(dados);
    return lista.length ? lista : padrao();
  } catch {
    // JSON corrompido não pode travar a abertura da Home.
    return padrao();
  }
}

function salvar(lista: BotaoGrade[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lista));
  } catch {
    // storage indisponível: a grade segue em memória nesta sessão
  }
}

// Só http(s) sai do app; qualquer outro valor é tratado como rota interna.
function ehExterno(link: string) {
  return /^https?:\/\//i.test(link);
}

/** Decide a cor do texto com base no fundo (contraste simples). */
function corTexto(hex: string): string {
  const limpo = hex.replace("#", "");
  if (limpo.length !== 6) return "#113366";
  const r = parseInt(limpo.slice(0, 2), 16);
  const g = parseInt(limpo.slice(2, 4), 16);
  const b = parseInt(limpo.slice(4, 6), 16);
  const luminancia = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminancia > 0.6 ? "#113366" : "#ffffff";
}

const PALETA = [
  "",
  "#ffffff",
  "#ee4d2d",
  "#113366",
  "#4f8ac9",
  "#10b981",
  "#f59e0b",
  "#7c3aed",
  "#ef4444",
  "#64748b",
];

export default function Home() {
  const [, navigate] = useLocation();
  const [itens, setItens] = useState<BotaoGrade[]>(carregar);
  const [editando, setEditando] = useState<number | null>(null);
  const [formNome, setFormNome] = useState("");
  const [formLink, setFormLink] = useState("");
  const [formCor, setFormCor] = useState("");
  const [formAlarme, setFormAlarme] = useState(false);
  const [formAlarmeHorario, setFormAlarmeHorario] = useState("");
  const [formAlarmeDias, setFormAlarmeDias] = useState<number[]>([
    0, 1, 2, 3, 4, 5, 6,
  ]);
  const [formChecklist, setFormChecklist] = useState(false);
  const [formChecklistItens, setFormChecklistItens] = useState<
    { texto: string; feito: boolean }[]
  >([]);
  const [novoItemChecklist, setNovoItemChecklist] = useState("");
  const [popupChecklist, setPopupChecklist] = useState<number | null>(null);
  const [novoItemPopup, setNovoItemPopup] = useState("");
  const [formTrilha, setFormTrilha] = useState(false);
  const [formTrilhaItens, setFormTrilhaItens] = useState<
    { titulo: string; feito: boolean; tipo: "texto" | "link" | "pdf"; url: string }[]
  >([]);
  const [novoTrilhaTitulo, setNovoTrilhaTitulo] = useState("");
  const [novoTrilhaTipo, setNovoTrilhaTipo] = useState<"texto" | "link" | "pdf">("texto");
  const [novoTrilhaUrl, setNovoTrilhaUrl] = useState("");
  const [popupTrilha, setPopupTrilha] = useState<number | null>(null);
  const [novoPopupTrilhaTitulo, setNovoPopupTrilhaTitulo] = useState("");
  const [novoPopupTrilhaTipo, setNovoPopupTrilhaTipo] = useState<"texto" | "link" | "pdf">("texto");
  const [novoPopupTrilhaUrl, setNovoPopupTrilhaUrl] = useState("");
  const [qtdCriar, setQtdCriar] = useState(5);
  const [popupAlarme, setPopupAlarme] = useState<number | null>(null);
  // Dispensar cala o aviso só nesta sessão; ao recarregar, ele pode aparecer de novo.
  const [dispensados, setDispensados] = useState<Set<number>>(new Set());

  const itensRef = useRef(itens);
  itensRef.current = itens;
  const arrastando = useRef<number | null>(null);
  // O click emitido logo após soltar um botão precisa ser ignorado; por isso um ref, não state.
  const houveArrasto = useRef(false);
  const inputArquivoRef = useRef<HTMLInputElement>(null);

  // Persistência remota: uma única linha em `home_grade` (id `principal`) serve para todo mundo.
  const [sincronismo, setSincronismo] = useState<
    "carregando" | "sincronizado" | "salvando" | "erro" | "local"
  >("carregando");
  const sincronizadoRef = useRef(false);
  const pendenteRef = useRef(false);
  const timerRemotoRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const versaoRef = useRef(0);

  // Sem SSO, a identidade é declarada no cliente; o valor vai como autor da gravação.
  function identidadeAtual(): string {
    try {
      return localStorage.getItem(IDENTIDADE_STORAGE_KEY) || getOwnerEmail();
    } catch {
      return getOwnerEmail();
    }
  }

  // Na entrada, o banco manda: se houver grade salva, ela substitui a local.
  // Se o banco estiver vazio, a grade atual é migrada para ele (primeira vez).
  useEffect(() => {
    let ativo = true;
    void carregarGradeRemota().then(({ ok, lista, atualizadoEm }) => {
      if (!ativo) return;
      if (ok && lista) {
        // Cópia de segurança: se outra máquina havia enviado uma grade diferente,
        // o que estava neste navegador continua recuperável.
        try {
          if (JSON.stringify(itensRef.current) !== JSON.stringify(lista)) {
            localStorage.setItem(
              "home-grade-botoes-local-anterior-v1",
              JSON.stringify(itensRef.current)
            );
          }
        } catch {
          // storage indisponível
        }
        itensRef.current = lista;
        setItens(lista);
        salvar(lista);
        setSincronismo("sincronizado");
      } else if (ok) {
        void salvarGradeRemota(itensRef.current, identidadeAtual()).then(
          ({ ok: gravou }) => {
            if (!ativo) return;
            setSincronismo(gravou ? "sincronizado" : "erro");
          }
        );
      } else {
        setSincronismo("local");
      }
      sincronizadoRef.current = true;
    });
    return () => {
      ativo = false;
    };
  }, []);

  // Qualquer alteração (nome, link, cor, alarme, checklist, trilha, ordem,
  // criação, exclusão ou importação) é enviada ao banco automaticamente.
  useEffect(() => {
    salvar(itens);
    if (!sincronizadoRef.current) return;

    const versao = ++versaoRef.current;
    pendenteRef.current = true;
    setSincronismo("salvando");
    if (timerRemotoRef.current) clearTimeout(timerRemotoRef.current);
    // Arrastar ou digitar gera vários estados seguidos; esperar um pouco evita uma gravação por estado.
    timerRemotoRef.current = setTimeout(() => {
      void salvarGradeRemota(itensRef.current, identidadeAtual()).then(
        ({ ok }) => {
          // Uma resposta atrasada não pode mudar o indicador da versão mais recente.
          if (versao !== versaoRef.current) return;
          if (!ok) {
            setSincronismo("erro");
            return;
          }
          pendenteRef.current = false;
          setSincronismo("sincronizado");
        }
      );
    }, 500);
    return () => {
      if (timerRemotoRef.current) clearTimeout(timerRemotoRef.current);
    };
  }, [itens]);

  // Fechar/recarregar a aba não pode perder a última alteração pendente.
  useEffect(() => {
    const descarregar = () => {
      if (pendenteRef.current) {
        descarregarGradeRemota(itensRef.current, identidadeAtual());
      }
    };
    const aoOcultar = () => {
      if (document.visibilityState === "hidden") descarregar();
    };
    window.addEventListener("pagehide", descarregar);
    document.addEventListener("visibilitychange", aoOcultar);
    return () => {
      window.removeEventListener("pagehide", descarregar);
      document.removeEventListener("visibilitychange", aoOcultar);
    };
  }, []);

  useEffect(() => {
    salvar(itens);
    // Reavalia os alarmes a cada mudança; `dispensados` impede insistir no mesmo aviso.
    if (popupAlarme === null) {
      const agora = new Date();
      const agoraMin = agora.getHours() * 60 + agora.getMinutes();
      const idx = itens.findIndex((item, i) => {
        if (!item.alarme || dispensados.has(i)) return false;
        if (
          item.alarmeDias.length &&
          !item.alarmeDias.includes(new Date().getDay())
        )
          return false;
        if (item.alarmeHorario && /^\d{2}:\d{2}$/.test(item.alarmeHorario)) {
          const partes = item.alarmeHorario.split(":");
          const alvo = Number(partes[0]) * 60 + Number(partes[1] || 0);
          if (agoraMin < alvo) return false;
        }
        return true;
      });
      if (idx !== -1) setPopupAlarme(idx);
    } else if (
      popupAlarme >= itens.length ||
      !itens[popupAlarme]?.alarme
    ) {
      setPopupAlarme(null);
    }
  }, [itens, popupAlarme, dispensados]);

  useEffect(() => {
    const verificar = () => {
      const lista = itensRef.current;
      const agora = new Date();
      // getDay() e `alarmeDias` usam 0 = domingo; a data em `alarmeDisparadoEm`
      // limita cada alarme a um aviso por dia, mesmo com a checagem a cada 30s.
      const hoje = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}-${String(agora.getDate()).padStart(2, "0")}`;
      const agoraMin = agora.getHours() * 60 + agora.getMinutes();
      for (let i = 0; i < lista.length; i++) {
        const item = lista[i];
        if (!item.alarme || dispensados.has(i)) continue;
        if (item.alarmeDisparadoEm === hoje) continue;
        if (
          item.alarmeDias.length &&
          !item.alarmeDias.includes(agora.getDay())
        )
          continue;
        let alvoMin: number | null = null;
        if (item.alarmeHorario && /^\d{2}:\d{2}$/.test(item.alarmeHorario)) {
          const partes = item.alarmeHorario.split(":");
          alvoMin = Number(partes[0]) * 60 + Number(partes[1] || 0);
        }
        if (alvoMin !== null && agoraMin < alvoMin) continue;
        setItens(prev => {
          const copia = [...prev];
          if (copia[i]) copia[i] = { ...copia[i], alarmeDisparadoEm: hoje };
          return copia;
        });
        setPopupAlarme(i);
        break;
      }
    };
    const id = window.setInterval(verificar, 30000);
    verificar();
    return () => window.clearInterval(id);
  }, [dispensados]);

  function abrirEdicao(indice: number) {
    setEditando(indice);
    setFormNome(itens[indice].nome);
    setFormLink(itens[indice].link);
    setFormCor(itens[indice].cor);
    setFormAlarme(itens[indice].alarme);
    setFormAlarmeHorario(itens[indice].alarmeHorario);
    setFormAlarmeDias(
      itens[indice].alarmeDias.length
        ? [...itens[indice].alarmeDias]
        : [0, 1, 2, 3, 4, 5, 6]
    );
    setFormChecklist(itens[indice].checklist);
    setFormChecklistItens(
      itens[indice].checklistItens.map(x => ({ ...x }))
    );
    setNovoItemChecklist("");
    setFormTrilha(itens[indice].trilha);
    setFormTrilhaItens(itens[indice].trilhaItens.map(x => ({ ...x })));
    setNovoTrilhaTitulo("");
    setNovoTrilhaTipo("texto");
    setNovoTrilhaUrl("");
  }

  function adicionarItemChecklistForm(texto: string) {
    const t = texto.trim().slice(0, 80);
    if (!t) return;
    setFormChecklistItens(prev => [...prev, { texto: t, feito: false }]);
    setNovoItemChecklist("");
  }

  function adicionarItemTrilhaForm() {
    const titulo = novoTrilhaTitulo.trim().slice(0, 120);
    const url = novoTrilhaUrl.trim().slice(0, 500);
    if (!titulo && !url) return;
    setFormTrilhaItens(prev => [...prev, { titulo: titulo || (novoTrilhaTipo === "pdf" ? "PDF" : "Link"), feito: false, tipo: novoTrilhaTipo, url }]);
    setNovoTrilhaTitulo("");
    setNovoTrilhaTipo("texto");
    setNovoTrilhaUrl("");
  }

  function fecharEdicao() {
    setEditando(null);
    setFormNome("");
    setFormLink("");
    setFormCor("");
    setFormAlarme(false);
    setFormAlarmeHorario("");
    setFormAlarmeDias([0, 1, 2, 3, 4, 5, 6]);
    setFormChecklist(false);
    setFormChecklistItens([]);
    setNovoItemChecklist("");
    setFormTrilha(false);
    setFormTrilhaItens([]);
    setNovoTrilhaTitulo("");
    setNovoTrilhaTipo("texto");
    setNovoTrilhaUrl("");
  }

  function excluir(indice: number) {
    if (!window.confirm("Excluir este botão?")) return;
    setItens(prev => prev.filter((_, i) => i !== indice));
    if (editando === indice) fecharEdicao();
    toast.success("Botão excluído.");
  }

  function criarVarios(quantidade: number) {
    const q = Math.max(1, Math.min(quantidade, MAX_BOTOES - itens.length));
    if (q <= 0) {
      toast("Limite de botões atingido.");
      return;
    }
    setItens(prev => {
      const novos = Array.from({ length: q }, (_, i) => ({
        nome: `Botão ${prev.length + i + 1}`,
        link: "",
        cor: "",
        alarme: false,
        alarmeHorario: "",
        alarmeDias: [0, 1, 2, 3, 4, 5, 6],
        alarmeDisparadoEm: "",
        checklist: false,
        checklistItens: [],
        trilha: false,
        trilhaItens: [],
      }));
      return [...prev, ...novos];
    });
    toast.success(`${q} botão(ões) criado(s).`);
  }

  function exportarModelo() {
    try {
      const payload = {
        tipo: "james-controle-turno-home",
        versao: 1,
        exportadoEm: new Date().toISOString(),
        botoes: itens,
      };
      const texto = JSON.stringify(payload, null, 2);
      const blob = new Blob([texto], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
      a.href = url;
      a.download = `modelo-controle-james-${stamp}.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Modelo exportado em .txt.");
    } catch {
      toast.error("Não foi possível exportar o modelo.");
    }
  }

  async function importarModelo(arquivo: File) {
    try {
      const texto = await arquivo.text();
      const dados = JSON.parse(texto);
      // Vários formatos de arquivo são aceitos de propósito: o normalizador converte tudo para o modelo atual.
      const origem = Array.isArray(dados)
        ? dados
        : Array.isArray(dados?.botoes)
          ? dados.botoes
          : Array.isArray(dados?.itens)
            ? dados.itens
            : Array.isArray(dados?.data)
              ? dados.data
              : null;
      if (!origem) {
        toast.error("Arquivo inválido: não encontrei a lista de botões.");
        return;
      }
      const lista = normalizarLista(origem);
      if (!lista.length) {
        toast.error("Nenhum botão válido encontrado no arquivo.");
        return;
      }
      salvar(lista);
      itensRef.current = lista;
      setItens([...lista]);
      setDispensados(new Set());
      setPopupAlarme(null);
      setPopupChecklist(null);
      setPopupTrilha(null);
      setEditando(null);
      toast.success(`Modelo importado e aplicado: ${lista.length} botão(ões).`);
    } catch {
      toast.error("Não foi possível importar. Use um .txt/.json exportado pelo JAMES.");
    } finally {
      if (inputArquivoRef.current) inputArquivoRef.current.value = "";
    }
  }

  function fecharPopup() {
    if (popupAlarme !== null) {
      setDispensados(prev => {
        const n = new Set(prev);
        n.add(popupAlarme);
        return n;
      });
    }
    setPopupAlarme(null);
  }

  function fecharPopupTrilha() {
    setPopupTrilha(null);
    setNovoPopupTrilhaTitulo("");
    setNovoPopupTrilhaTipo("texto");
    setNovoPopupTrilhaUrl("");
  }

  function alternarItemTrilha(indiceBotao: number, indiceItem: number) {
    setItens(prev => {
      const copia = [...prev];
      if (!copia[indiceBotao]) return prev;
      const itensTr = [...copia[indiceBotao].trilhaItens];
      if (!itensTr[indiceItem]) return prev;
      itensTr[indiceItem] = {
        ...itensTr[indiceItem],
        feito: !itensTr[indiceItem].feito,
      };
      copia[indiceBotao] = { ...copia[indiceBotao], trilhaItens: itensTr };
      return copia;
    });
  }

  function adicionarItemTrilha(indiceBotao: number, tituloIn: string, tipoIn: "texto" | "link" | "pdf", urlIn: string) {
    const titulo = tituloIn.trim().slice(0, 120);
    const url = urlIn.trim().slice(0, 500);
    if (!titulo && !url) return;
    setItens(prev => {
      const copia = [...prev];
      if (!copia[indiceBotao]) return prev;
      copia[indiceBotao] = {
        ...copia[indiceBotao],
        trilhaItens: [...copia[indiceBotao].trilhaItens, { titulo: titulo || (tipoIn === "pdf" ? "PDF" : "Link"), feito: false, tipo: tipoIn, url }],
      };
      return copia;
    });
  }

  function removerItemTrilha(indiceBotao: number, indiceItem: number) {
    setItens(prev => {
      const copia = [...prev];
      if (!copia[indiceBotao]) return prev;
      const itensTr = copia[indiceBotao].trilhaItens.filter(
        (_, i) => i !== indiceItem
      );
      copia[indiceBotao] = { ...copia[indiceBotao], trilhaItens: itensTr };
      return copia;
    });
  }

  function fecharPopupChecklist() {
    setPopupChecklist(null);
  }

  function alternarItemChecklist(indiceBotao: number, indiceItem: number) {
    setItens(prev => {
      const copia = [...prev];
      if (!copia[indiceBotao]) return prev;
      const itensCl = [...copia[indiceBotao].checklistItens];
      if (!itensCl[indiceItem]) return prev;
      itensCl[indiceItem] = {
        ...itensCl[indiceItem],
        feito: !itensCl[indiceItem].feito,
      };
      copia[indiceBotao] = { ...copia[indiceBotao], checklistItens: itensCl };
      return copia;
    });
  }

  function adicionarItemChecklist(indiceBotao: number, texto: string) {
    const t = texto.trim().slice(0, 80);
    if (!t) return;
    setItens(prev => {
      const copia = [...prev];
      if (!copia[indiceBotao]) return prev;
      copia[indiceBotao] = {
        ...copia[indiceBotao],
        checklistItens: [...copia[indiceBotao].checklistItens, { texto: t, feito: false }],
      };
      return copia;
    });
  }

  function removerItemChecklist(indiceBotao: number, indiceItem: number) {
    setItens(prev => {
      const copia = [...prev];
      if (!copia[indiceBotao]) return prev;
      const itensCl = copia[indiceBotao].checklistItens.filter(
        (_, i) => i !== indiceItem
      );
      copia[indiceBotao] = { ...copia[indiceBotao], checklistItens: itensCl };
      return copia;
    });
  }

  function desativarAlarme(indice: number) {
    setItens(prev => {
      const copia = [...prev];
      if (copia[indice]) copia[indice] = { ...copia[indice], alarme: false };
      return copia;
    });
    setPopupAlarme(null);
    setDispensados(prev => {
      const n = new Set(prev);
      n.add(indice);
      return n;
    });
  }

  function confirmarEdicao() {
    if (editando === null) return;
    const nome = formNome.trim().slice(0, 40) || `Botão ${editando + 1}`;
    const link = formLink.trim().slice(0, 500);
    const horario = formAlarme
      ? /^\d{2}:\d{2}$/.test(formAlarmeHorario.trim())
        ? formAlarmeHorario.trim()
        : ""
      : "";
    const dias = formAlarme
      ? formAlarmeDias.length
        ? Array.from(new Set(formAlarmeDias)).filter((d: number) => d >= 0 && d <= 6)
        : [0, 1, 2, 3, 4, 5, 6]
      : [0, 1, 2, 3, 4, 5, 6];
    const horarioMudou = horario !== itens[editando].alarmeHorario;
    const alarmeMudou = formAlarme !== itens[editando].alarme;
    const diasMudou =
      JSON.stringify(dias) !== JSON.stringify(itens[editando].alarmeDias);
    setItens(prev => {
      const copia = [...prev];
      copia[editando] = {
        nome,
        link,
        cor: formCor,
        alarme: formAlarme,
        alarmeHorario: horario,
        alarmeDias: dias,
        // Se o horário ou os dias mudaram, o disparo de hoje não serve mais.
        alarmeDisparadoEm:
          !formAlarme || horarioMudou || alarmeMudou || diasMudou
            ? ""
            : itens[editando].alarmeDisparadoEm,
        checklist: formChecklist,
        checklistItens: formChecklist
          ? formChecklistItens
              .map(x => ({ texto: x.texto.trim().slice(0, 80), feito: x.feito }))
              .filter(x => x.texto !== "")
          : [],
        trilha: formTrilha,
        trilhaItens: formTrilha
          ? formTrilhaItens
              .map(x => ({
                titulo: x.titulo.trim().slice(0, 120),
                feito: x.feito,
                tipo: x.tipo,
                url: x.url.trim().slice(0, 500),
              }))
              .filter(x => x.titulo !== "" || x.url !== "")
          : [],
      };
      return copia;
    });
    if (formAlarme) {
      setDispensados(prev => {
        const n = new Set(prev);
        n.delete(editando);
        return n;
      });
      const hoje = new Date().getDay();
      const diaPermitido = dias.includes(hoje);
      const agora = new Date();
      const agoraMin = agora.getHours() * 60 + agora.getMinutes();
      let passou = true;
      if (horario && /^\d{2}:\d{2}$/.test(horario)) {
        const partes = horario.split(":");
        const alvo = Number(partes[0]) * 60 + Number(partes[1] || 0);
        passou = agoraMin >= alvo;
      }
      if (diaPermitido && passou) setPopupAlarme(editando);
    }
    fecharEdicao();
    toast.success("Botão atualizado.");
  }

  function clicarBotao(indice: number) {
    if (houveArrasto.current) return;
    const item = itens[indice];
    if (item.checklist) {
      setPopupChecklist(indice);
      return;
    }
    if (item.trilha) {
      setPopupTrilha(indice);
      return;
    }
    if (!item.link) {
      toast("Defina um link neste botão antes de abrir.");
      return;
    }
    if (ehExterno(item.link)) {
      window.open(item.link, "_blank", "noopener,noreferrer");
    } else {
      navigate(item.link);
    }
  }

  function aoArrastarInicio(indice: number) {
    arrastando.current = indice;
    houveArrasto.current = true;
  }

  function aoArrastarSobre(e: DragEvent, indice: number) {
    e.preventDefault();
    if (arrastando.current === null || arrastando.current === indice) return;
    setItens(prev => {
      const copia = [...prev];
      const [movido] = copia.splice(arrastando.current as number, 1);
      copia.splice(indice, 0, movido);
      arrastando.current = indice;
      return copia;
    });
  }

  function aoSoltar() {
    arrastando.current = null;
    // Mantém a guarda por um pouco mais: o click pós-drag chega depois do dragend.
    window.setTimeout(() => {
      houveArrasto.current = false;
    }, 100);
  }

  // --- Grade, edição e pop-ups ---
  return (
    <main className="page-shell max-w-[1400px] mx-auto px-4 sm:px-8 py-8">
      <div className="welcome-row flex flex-wrap justify-between items-end gap-6 mb-8">
        <div>
          <div className="eyebrow flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
            <span className="eyebrow-dot w-2 h-2 rounded-full bg-[#ee4d2d]" />
            Centro de controle{" "}
            <span className="eyebrow-separator text-gray-300">/</span> HOME
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#113366] tracking-tight">
            Controle de Turno
            <span className="heading-dot text-[#ee4d2d]">.</span>
          </h1>
        </div>
        <p className="text-[11px] text-gray-400 max-w-xs text-right">
          Arraste os botões para reordenar. Clique no lápis para editar.
          <span
            className={`mt-1 block text-[10px] font-semibold ${
              sincronismo === "erro"
                ? "text-[#ee4d2d]"
                : sincronismo === "sincronizado"
                  ? "text-[#10b981]"
                  : "text-gray-400"
            }`}
          >
            {sincronismo === "carregando" && "Carregando do banco…"}
            {sincronismo === "salvando" && "Salvando alteração no banco…"}
            {sincronismo === "sincronizado" && "✓ Salvo no banco (automático)"}
            {sincronismo === "erro" && "Falha ao salvar no banco — salvo neste navegador"}
            {sincronismo === "local" && "Sem banco — salvo neste navegador"}
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-2 justify-end">
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={MAX_BOTOES - itens.length}
              value={qtdCriar}
              onChange={e => setQtdCriar(Number(e.target.value) || 1)}
              className="w-16 text-xs font-bold text-[#113366] border border-[#e2e7ee] rounded-md px-2 py-1.5 focus:border-[#ee4d2d] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => criarVarios(qtdCriar)}
              className="px-3 py-1.5 text-xs font-bold text-white bg-[#113366] rounded-md hover:bg-[#0d2a52]"
            >
              Criar botões
            </button>
          </div>
          <button
            type="button"
            onClick={exportarModelo}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#113366] bg-white border border-[#dce4ed] rounded-md hover:border-[#ee4d2d] hover:text-[#ee4d2d]"
            title="Salvar todos os botões, links e informações em .txt"
          >
            <Download size={13} /> Salvar modelo (.txt)
          </button>
          <button
            type="button"
            onClick={() => inputArquivoRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#ee4d2d] rounded-md hover:bg-[#d94226]"
            title="Importar modelo de controle (.txt/.json)"
          >
            <Upload size={13} /> Importar modelo
          </button>
          <input
            ref={inputArquivoRef}
            type="file"
            accept=".txt,.json,text/plain,application/json"
            className="hidden"
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) void importarModelo(f);
            }}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
        {itens.map((item, indice) => {
          const fundo = item.cor || "#ffffff";
          const texto = item.cor ? corTexto(item.cor) : "#113366";
          return (
            <div
              key={indice}
              draggable
              onDragStart={() => aoArrastarInicio(indice)}
              onDragOver={e => aoArrastarSobre(e, indice)}
              onDrop={aoSoltar}
              onDragEnd={aoSoltar}
              className={`relative bg-white border border-[#edf0f4] rounded-xl shadow-sm overflow-hidden transition ${
                arrastando.current === indice ? "opacity-50" : ""
              } cursor-move`}
            >
              <button
                type="button"
                onClick={() => clicarBotao(indice)}
                className="w-full h-24 flex flex-col items-center justify-center gap-1.5 px-2 text-center transition-colors"
                style={{ background: fundo, color: texto }}
              >
                {item.alarme && (
                  <span className="text-[9px] font-bold opacity-80">
                    🔔 {item.alarmeHorario || "agora"}
                  </span>
                )}
                {item.checklist && (
                  <span className="text-[9px] font-bold opacity-80">
                    ☑ Check List
                  </span>
                )}
                {item.trilha && (
                  <span className="text-[9px] font-bold opacity-80">
                    📚 Trilha
                  </span>
                )}
                <span className="text-xs font-bold leading-tight">
                  {item.nome}
                </span>
                {item.link ? (
                  <span className="text-[9px] truncate max-w-full opacity-70">
                    {item.link}
                  </span>
                ) : (
                  <span className="text-[9px] italic opacity-50">sem link</span>
                )}
              </button>
              <span className="absolute top-1.5 left-1.5 text-gray-300 pointer-events-none">
                <GripVertical size={12} />
              </span>
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  excluir(indice);
                }}
                aria-label={`Excluir ${item.nome}`}
                className="absolute bottom-1.5 right-1.5 w-6 h-6 inline-flex items-center justify-center rounded-md text-gray-300 hover:text-red-500 hover:bg-red-50"
              >
                <Trash2 size={12} />
              </button>
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  abrirEdicao(indice);
                }}
                aria-label={`Editar ${item.nome}`}
                className="absolute top-1.5 right-1.5 w-6 h-6 inline-flex items-center justify-center rounded-md text-gray-300 hover:text-[#ee4d2d] hover:bg-[#fff2ee]"
              >
                <Edit2 size={12} />
              </button>
            </div>
          );
        })}
        {itens.length < MAX_BOTOES && (
          <button
            type="button"
            onClick={() => {
              setItens(prev => [
                ...prev,
                {
                  nome: `Botão ${prev.length + 1}`,
                  link: "",
                  cor: "",
                  alarme: false,
                  alarmeHorario: "",
                  alarmeDias: [0, 1, 2, 3, 4, 5, 6],
                  alarmeDisparadoEm: "",
                  checklist: false,
                  checklistItens: [],
                  trilha: false,
                  trilhaItens: [],
                },
              ]);
            }}
            className="h-24 flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#edf0f4] text-gray-300 hover:text-[#ee4d2d] hover:border-[#ee4d2d]/40 transition-colors"
          >
            <Plus size={20} />
            <span className="text-[10px] font-bold">Adicionar</span>
          </button>
        )}
      </div>
      <p className="mt-4 text-[11px] text-gray-400">
        Arraste os botões para reordenar. Clique no lápis para editar em
        pop-up centralizado.
      </p>

      {editando !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#113366]">
                Editar botão
              </h2>
              <button
                type="button"
                onClick={fecharEdicao}
                aria-label="Fechar"
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-3 max-h-[62vh] overflow-y-auto pr-1">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Nome
                </label>
                <input
                  autoFocus
                  value={formNome}
                  onChange={e => setFormNome(e.target.value)}
                  placeholder="Nome do botão"
                  className="w-full text-xs font-bold text-[#113366] border border-[#e2e7ee] rounded-md px-3 py-2 focus:border-[#ee4d2d] focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Link
                </label>
                <input
                  value={formLink}
                  onChange={e => setFormLink(e.target.value)}
                  placeholder="Link (interno ou https://)"
                  className="w-full text-[11px] text-gray-600 border border-[#e2e7ee] rounded-md px-3 py-2 focus:border-[#ee4d2d] focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Cor
                </label>
                <div className="flex items-center gap-2 flex-wrap">
                  <input
                    type="color"
                    value={formCor || "#ffffff"}
                    onChange={e => setFormCor(e.target.value)}
                    className="w-8 h-8 rounded border border-[#e2e7ee] cursor-pointer"
                  />
                  <div className="flex flex-wrap gap-1">
                    {PALETA.map(cor => (
                      <button
                        key={cor || "padrao"}
                        type="button"
                        onClick={() => setFormCor(cor)}
                        aria-label={cor ? `Cor ${cor}` : "Cor padrão"}
                        className={`w-6 h-6 rounded border ${
                          formCor === cor
                            ? "border-[#ee4d2d] ring-1 ring-[#ee4d2d]"
                            : "border-[#e2e7ee]"
                        }`}
                        style={{ background: cor || "#ffffff" }}
                      />
                    ))}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="alarme-modal"
                  checked={formAlarme}
                  onChange={e => setFormAlarme(e.target.checked)}
                  className="w-4 h-4 accent-red-600"
                />
                <label
                  htmlFor="alarme-modal"
                  className="text-[10px] font-bold text-gray-500"
                >
                  Alarme (abre pop-up vermelho central)
                </label>
              </div>
              {formAlarme && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-gray-500">
                      Horário:
                    </span>
                    <input
                      type="time"
                      value={formAlarmeHorario}
                      onChange={e => setFormAlarmeHorario(e.target.value)}
                      className="text-xs font-bold text-[#113366] border border-[#e2e7ee] rounded-md px-3 py-2 focus:border-[#ee4d2d] focus:outline-none"
                    />
                    <span className="text-[9px] text-gray-400">
                      (vazio = imediato)
                    </span>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-gray-500">
                      Dias:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { v: 0, l: "Dom" },
                        { v: 1, l: "Seg" },
                        { v: 2, l: "Ter" },
                        { v: 3, l: "Qua" },
                        { v: 4, l: "Qui" },
                        { v: 5, l: "Sex" },
                        { v: 6, l: "Sáb" },
                      ].map(dia => {
                        const ativo = formAlarmeDias.includes(dia.v);
                        return (
                          <button
                            key={dia.v}
                            type="button"
                            onClick={() => {
                              setFormAlarmeDias(prev =>
                                prev.includes(dia.v)
                                  ? prev.filter(d => d !== dia.v)
                                  : [...prev, dia.v]
                              );
                            }}
                            className={`px-2 py-1 text-[10px] font-bold rounded-md border transition-colors ${
                              ativo
                                ? "bg-red-500 text-white border-red-500"
                                : "bg-gray-100 text-gray-500 border-[#e2e7ee] hover:bg-gray-200"
                            }`}
                          >
                            {dia.l}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[9px] text-gray-400">
                      Nenhum dia selecionado = todos os dias.
                    </p>
                  </div>
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="checklist-modal"
                  checked={formChecklist}
                  onChange={e => setFormChecklist(e.target.checked)}
                  className="w-4 h-4 accent-[#113366]"
                />
                <label
                  htmlFor="checklist-modal"
                  className="text-[10px] font-bold text-gray-500"
                >
                  Check List (abre pop-up com lista de tarefas)
                </label>
              </div>
              {formChecklist && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      value={novoItemChecklist}
                      onChange={e => setNovoItemChecklist(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          adicionarItemChecklistForm(novoItemChecklist);
                        }
                      }}
                      placeholder="Novo item da lista"
                      className="flex-1 text-[11px] text-gray-600 border border-[#e2e7ee] rounded-md px-3 py-2 focus:border-[#ee4d2d] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => adicionarItemChecklistForm(novoItemChecklist)}
                      className="px-3 py-2 text-[10px] font-bold text-white bg-[#113366] rounded-md hover:bg-[#0d2a52]"
                    >
                      Adicionar
                    </button>
                  </div>
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {formChecklistItens.map((item, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-2 bg-gray-50 rounded-md px-2 py-1.5"
                      >
                        <input
                          type="checkbox"
                          checked={item.feito}
                          onChange={e => {
                            const copia = [...formChecklistItens];
                            copia[i] = { ...copia[i], feito: e.target.checked };
                            setFormChecklistItens(copia);
                          }}
                          className="w-4 h-4 accent-[#113366]"
                        />
                        <span
                          className={`flex-1 text-[11px] ${
                            item.feito
                              ? "line-through text-gray-400"
                              : "text-gray-700"
                          }`}
                        >
                          {item.texto}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setFormChecklistItens(prev =>
                              prev.filter((_, idx) => idx !== i)
                            );
                          }}
                          className="text-gray-300 hover:text-red-500"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                    {formChecklistItens.length === 0 && (
                      <p className="text-[10px] text-gray-400 italic">
                        Nenhum item. Adicione acima.
                      </p>
                    )}
                  </div>
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="trilha-modal"
                  checked={formTrilha}
                  onChange={e => setFormTrilha(e.target.checked)}
                  className="w-4 h-4 accent-[#7c3aed]"
                />
                <label
                  htmlFor="trilha-modal"
                  className="text-[10px] font-bold text-gray-500"
                >
                  Trilha de conhecimento (links e PDFs)
                </label>
              </div>
              {formTrilha && (
                <div className="space-y-2 rounded-md border border-purple-100 bg-purple-50/40 p-2">
                  <div className="grid grid-cols-1 gap-2">
                    <input
                      value={novoTrilhaTitulo}
                      onChange={e => setNovoTrilhaTitulo(e.target.value)}
                      placeholder="Título do item"
                      className="w-full text-[11px] text-gray-600 border border-[#e2e7ee] rounded-md px-3 py-2 focus:border-[#7c3aed] focus:outline-none bg-white"
                    />
                    <div className="flex items-center gap-2">
                      <select
                        value={novoTrilhaTipo}
                        onChange={e => setNovoTrilhaTipo(e.target.value as "texto" | "link" | "pdf")}
                        className="text-[11px] text-gray-600 border border-[#e2e7ee] rounded-md px-2 py-2 bg-white focus:border-[#7c3aed] focus:outline-none"
                      >
                        <option value="texto">Texto</option>
                        <option value="link">Link</option>
                        <option value="pdf">PDF</option>
                      </select>
                      {(novoTrilhaTipo === "link" || novoTrilhaTipo === "pdf") && (
                        <input
                          value={novoTrilhaUrl}
                          onChange={e => setNovoTrilhaUrl(e.target.value)}
                          placeholder={novoTrilhaTipo === "pdf" ? "URL do PDF (https://...)" : "URL do link (https://...)"}
                          className="flex-1 text-[11px] text-gray-600 border border-[#e2e7ee] rounded-md px-3 py-2 focus:border-[#7c3aed] focus:outline-none bg-white"
                        />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={adicionarItemTrilhaForm}
                      className="w-full px-3 py-2 text-[10px] font-bold text-white bg-[#7c3aed] rounded-md hover:bg-[#6d28d9]"
                    >
                      Adicionar item à trilha
                    </button>
                  </div>
                  <div className="space-y-1 max-h-44 overflow-y-auto">
                    {formTrilhaItens.map((item, i) => (
                      <div
                        key={i}
                        className="flex items-start gap-2 bg-white rounded-md px-2 py-1.5 border border-purple-100"
                      >
                        <input
                          type="checkbox"
                          checked={item.feito}
                          onChange={e => {
                            const copia = [...formTrilhaItens];
                            copia[i] = { ...copia[i], feito: e.target.checked };
                            setFormTrilhaItens(copia);
                          }}
                          className="w-4 h-4 mt-0.5 accent-[#7c3aed]"
                        />
                        <div className="flex-1 min-w-0">
                          <div className={`text-[11px] ${item.feito ? "line-through text-gray-400" : "text-gray-700"}`}>
                            <span className="font-bold mr-1">{item.tipo === "pdf" ? "📄" : item.tipo === "link" ? "🔗" : "•"}</span>
                            {item.titulo || item.url || "Item"}
                          </div>
                          {item.url && (
                            <a href={item.url} target="_blank" rel="noreferrer" className="text-[10px] text-purple-600 hover:underline break-all">
                              {item.url}
                            </a>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setFormTrilhaItens(prev => prev.filter((_, idx) => idx !== i))}
                          className="text-gray-300 hover:text-red-500 mt-0.5"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                    {formTrilhaItens.length === 0 && (
                      <p className="text-[10px] text-gray-400 italic">
                        Nenhum item. Adicione título e, se for link/PDF, informe a URL.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className="mt-4 border-t border-gray-100 pt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  if (editando !== null) excluir(editando);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-red-500 rounded-md hover:bg-red-600"
              >
                <Trash2 size={13} /> Excluir
              </button>
              <button
                type="button"
                onClick={fecharEdicao}
                className="w-full px-3 py-2 text-xs font-bold text-gray-600 bg-gray-100 rounded-md hover:bg-gray-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarEdicao}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-[#ee4d2d] rounded-md hover:bg-[#d94226]"
              >
                <Save size={13} /> Salvar
              </button>
            </div>
          </div>
        </div>
      )}

      {popupChecklist !== null && itens[popupChecklist] && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#113366]">
                Check List — {itens[popupChecklist].nome}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setPopupChecklist(null);
                  setNovoItemPopup("");
                }}
                aria-label="Fechar"
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {itens[popupChecklist].checklistItens.map((item, i) => (
                <div
                  key={i}
                  className="flex items-center gap-2 bg-gray-50 rounded-md px-3 py-2"
                >
                  <input
                    type="checkbox"
                    checked={item.feito}
                    onChange={() => alternarItemChecklist(popupChecklist, i)}
                    className="w-4 h-4 accent-[#113366]"
                  />
                  <span
                    className={`flex-1 text-sm ${
                      item.feito
                        ? "line-through text-gray-400"
                        : "text-gray-700"
                    }`}
                  >
                    {item.texto}
                  </span>
                  <button
                    type="button"
                    onClick={() => removerItemChecklist(popupChecklist, i)}
                    className="text-gray-300 hover:text-red-500"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              {itens[popupChecklist].checklistItens.length === 0 && (
                <p className="text-sm text-gray-400 italic text-center py-4">
                  Nenhum item. Adicione abaixo.
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 mt-4">
              <input
                value={novoItemPopup}
                onChange={e => setNovoItemPopup(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    adicionarItemChecklist(popupChecklist, novoItemPopup);
                    setNovoItemPopup("");
                  }
                }}
                placeholder="Novo item"
                className="flex-1 text-sm text-gray-600 border border-[#e2e7ee] rounded-md px-3 py-2 focus:border-[#ee4d2d] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  adicionarItemChecklist(popupChecklist, novoItemPopup);
                  setNovoItemPopup("");
                }}
                className="px-3 py-2 text-xs font-bold text-white bg-[#113366] rounded-md hover:bg-[#0d2a52]"
              >
                Adicionar
              </button>
            </div>
            <div className="flex justify-end mt-4">
              <button
                type="button"
                onClick={() => {
                  setPopupChecklist(null);
                  setNovoItemPopup("");
                }}
                className="px-4 py-2 text-xs font-bold text-gray-500 bg-gray-100 rounded-md hover:bg-gray-200"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {popupTrilha !== null && itens[popupTrilha] && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#113366]">
                Trilha de conhecimento — {itens[popupTrilha].nome}
              </h2>
              <button
                type="button"
                onClick={fecharPopupTrilha}
                aria-label="Fechar"
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {itens[popupTrilha].trilhaItens.map((item, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 bg-gray-50 rounded-md px-3 py-2"
                >
                  <input
                    type="checkbox"
                    checked={item.feito}
                    onChange={() => alternarItemTrilha(popupTrilha, i)}
                    className="w-4 h-4 mt-0.5 accent-[#7c3aed]"
                  />
                  <div className="flex-1 min-w-0">
                    <div className={`text-sm ${item.feito ? "line-through text-gray-400" : "text-gray-700"}`}>
                      <span className="mr-1">{item.tipo === "pdf" ? "📄" : item.tipo === "link" ? "🔗" : "•"}</span>
                      {item.titulo || item.url || "Item"}
                      {item.tipo !== "texto" && (
                        <span className="ml-1 text-[10px] font-bold uppercase text-purple-500">[{item.tipo}]</span>
                      )}
                    </div>
                    {item.url && (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-purple-600 hover:underline break-all"
                      >
                        {item.tipo === "pdf" ? "Abrir PDF" : "Abrir link"}: {item.url}
                      </a>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removerItemTrilha(popupTrilha, i)}
                    className="text-gray-300 hover:text-red-500 mt-0.5"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              {itens[popupTrilha].trilhaItens.length === 0 && (
                <p className="text-sm text-gray-400 italic text-center py-4">
                  Nenhum item. Adicione abaixo.
                </p>
              )}
            </div>
            <div className="mt-4 space-y-2 rounded-md border border-purple-100 bg-purple-50/40 p-2">
              <input
                value={novoPopupTrilhaTitulo}
                onChange={e => setNovoPopupTrilhaTitulo(e.target.value)}
                placeholder="Título do item"
                className="w-full text-sm text-gray-600 border border-[#e2e7ee] rounded-md px-3 py-2 focus:border-[#7c3aed] focus:outline-none bg-white"
              />
              <div className="flex items-center gap-2">
                <select
                  value={novoPopupTrilhaTipo}
                  onChange={e => setNovoPopupTrilhaTipo(e.target.value as "texto" | "link" | "pdf")}
                  className="text-sm text-gray-600 border border-[#e2e7ee] rounded-md px-2 py-2 bg-white focus:border-[#7c3aed] focus:outline-none"
                >
                  <option value="texto">Texto</option>
                  <option value="link">Link</option>
                  <option value="pdf">PDF</option>
                </select>
                {(novoPopupTrilhaTipo === "link" || novoPopupTrilhaTipo === "pdf") && (
                  <input
                    value={novoPopupTrilhaUrl}
                    onChange={e => setNovoPopupTrilhaUrl(e.target.value)}
                    placeholder={novoPopupTrilhaTipo === "pdf" ? "URL do PDF (https://...)" : "URL do link (https://...)"}
                    className="flex-1 text-sm text-gray-600 border border-[#e2e7ee] rounded-md px-3 py-2 focus:border-[#7c3aed] focus:outline-none bg-white"
                  />
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (popupTrilha !== null) {
                    adicionarItemTrilha(popupTrilha, novoPopupTrilhaTitulo, novoPopupTrilhaTipo, novoPopupTrilhaUrl);
                    setNovoPopupTrilhaTitulo("");
                    setNovoPopupTrilhaTipo("texto");
                    setNovoPopupTrilhaUrl("");
                  }
                }}
                className="w-full px-3 py-2 text-xs font-bold text-white bg-[#7c3aed] rounded-md hover:bg-[#6d28d9]"
              >
                Adicionar
              </button>
            </div>
            <div className="flex justify-end mt-4">
              <button
                type="button"
                onClick={fecharPopupTrilha}
                className="px-4 py-2 text-xs font-bold text-gray-500 bg-gray-100 rounded-md hover:bg-gray-200"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {popupAlarme !== null && itens[popupAlarme] && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-red-600 text-white shadow-2xl p-6 animate-pulse">
            <div className="text-center">
              <div className="text-4xl mb-2">⚠</div>
              <h2 className="text-xl font-extrabold mb-1">ALERTA</h2>
              <p className="text-sm opacity-90 mb-4">
                {itens[popupAlarme].nome}
              </p>
              {itens[popupAlarme].link && (
                <p className="text-xs opacity-75 mb-4 break-all">
                  {itens[popupAlarme].link}
                </p>
              )}
            </div>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {itens[popupAlarme].link && (
                <button
                  type="button"
                  onClick={() => {
                    const link = itens[popupAlarme!].link;
                    fecharPopup();
                    if (/^https?:\/\//i.test(link)) {
                      window.open(link, "_blank", "noopener,noreferrer");
                    } else {
                      navigate(link);
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-bold bg-white text-red-600 rounded-md hover:bg-red-50"
                >
                  Ir para o botão
                </button>
              )}
              <button
                type="button"
                onClick={() => desativarAlarme(popupAlarme)}
                className="px-3 py-1.5 text-xs font-bold bg-red-800 text-white rounded-md hover:bg-red-900"
              >
                Desativar alarme
              </button>
              <button
                type="button"
                onClick={fecharPopup}
                className="px-3 py-1.5 text-xs font-bold bg-transparent border border-white/40 text-white rounded-md hover:bg-white/10"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
