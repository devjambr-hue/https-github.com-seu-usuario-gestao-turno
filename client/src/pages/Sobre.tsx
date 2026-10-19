import { ExternalLink, MapPin } from "lucide-react";
import { useState } from "react";

/**
 * Página SOBRE.
 *
 * O item do menu chegou aqui por toast enquanto a rota não existia. Agora ela
 * existe, e o botão navega — nos dois lados, barra superior e lateral, como
 * manda o contrato de navegação escrito no AppLayout.
 *
 * O conteúdo mora em `perfil`, e não no JSX.
 *
 * Veio do perfil público `linkedin.com/in/jamerson-andrade-ba54b7195`,
 * transcrito a partir do índice de busca: o próprio LinkedIn recusa leitura
 * automática — responde 999 para qualquer cliente que não seja um navegador
 * de verdade —, então nada é consultado em tempo real. Se o perfil mudar,
 * quem atualizar é quem copiar de novo aqui.
 *
 * Enquanto um campo estiver vazio, a seção inteira não é renderizada.
 * Informação faltando não vira "RESUMO:" apontando para o vazio — a mesma
 * regra do resumo da Passagem de Turno, que só mostra linha com conteúdo.
 */
const perfil = {
  /** Nome do perfil, em maiúsculas no LinkedIn. */
  nome: "Jamerson Andrade",
  /**
   * Foto de perfil, servida de `client/public/foto-perfil.jpg` — o
   * `publicDir` do Vite (vite.config.ts) é `client/public`, então o caminho
   * na tela é só `/foto-perfil.jpg`.
   *
   * Se o arquivo não existir, o `onError` abaixo troca a imagem pelas
   * iniciais: avatar sem foto é normal, ícone de imagem quebrada não é.
   */
  foto: "/foto-perfil.jpg",
  /**
   * Texto exibido sob o nome no cartão de identificação. A pedido do
   * usuário, o cargo do LinkedIn saiu e entrou "Execução de projetos" —
   * com a grafia corrigida ("Execulção" → "Execução").
   */
  cargo: "Execução de projetos",
  /** A localidade não veio no dado indexado; fica vazio até aparecer. */
  local: "",
  /** Seção "Sobre" — não constava no dado indexado. */
  resumo: "",
  /** Da mais recente para a mais antiga, como o LinkedIn ordena. */
  experiencia: [
    {
      empresa: "Casa dos Frios",
      cargo: "Supervisor de logística",
      periodo: "dez/2023 – jun/2024",
      detalhe:
        "Supervisão, liderança, conferência e implementação de programas. Criação e desenvolvimento do programa de avarias, com gestão de avarias com meta de 2% em todas as 9 lojas. Suporte ao gerente operacional, análise de dados e relatórios avançados.",
    },
    {
      // O índice devolveu a URL da empresa no lugar do nome
      // (`/company/gestorisp/`); o nome em si não apareceu.
      empresa: "Gestor ISP",
      cargo: "Sócio consultor — administrativo e logística",
      periodo: "jun/2022 – mai/2023",
      detalhe:
        "Também assistente administrativo e financeiro, suporte financeiro a clientes PJ e trainee de programação. Jaboatão dos Guararapes, PE.",
    },
    {
      // A descrição vem cortada no índice, sempre depois de
      // "comunicação e tratativas com…"; só o trecho inteiro entra aqui.
      empresa: "Grupo Big - Brasil",
      cargo: "Auxiliar de operações e de tráfego",
      periodo: "jan/2020 – set/2021",
      detalhe:
        "MAXXI ATACADOS — auxiliar de operações (otimização e separação). BIG BOMPREÇO — auxiliar administrativo do tráfego: guichê de atendimento, agendamento, entrada de NFs, romaneios, faturamento e conhecimento, devolução, recebimento e liberação de Back Hall.",
    },
  ] as {
    empresa: string;
    cargo: string;
    periodo: string;
    detalhe?: string;
  }[],
  /**
   * Formação acadêmica. Continua vazia DE PROPÓSITO: o campo "Education"
   * vem vazio em toda fonte consultada e o LinkedIn responde 999. Enquanto
   * não houver conteúdo colado à mão, o cartão não renderiza — formação
   * inventada é pior que formação ausente.
   */
  formacao: [] as { escola: string; curso: string; periodo: string }[],
  /**
   * Habilidades DERIVADAS das atribuições que já estão em `experiencia`
   * logo acima — gestão de avarias, conferência, análise de dados, tráfego.
   *
   * Isto NÃO é lista lida no LinkedIn: o índice não expõe o campo "Skills"
   * deste perfil. Por isso elas saem de um trabalho que está documentado
   * aqui, palavra por palavra, e não de palavras-chave soltas.
   */
  habilidades: [
    "Gestão de avarias",
    "Supervisão de equipe",
    "Conferência de estoque",
    "Análise de dados e relatórios",
    "Gestão logística",
    "Tráfego administrativo",
    "Otimização de operações",
    "Atendimento a clientes PJ",
    "Programação",
  ] as string[],
  /** Veio do link enviado; abre em aba nova. */
  linkedin: "https://www.linkedin.com/in/jamerson-andrade-ba54b7195",
};

/** Dados mínimos de um membro mostrado na página SOBRE. */
type Membro = {
  nome: string;
  cargo: string;
  foto: string;
  local: string;
  linkedin: string;
  experiencia?: Array<{
    empresa: string;
    cargo: string;
    periodo: string;
    detalhe?: string;
  }>;
  formacao?: Array<{
    escola: string;
    curso: string;
    periodo: string;
  }>;
  habilidades?: string[];
};

/**
 * Colega de equipe. Só nome e cargo existem de verdade; foto, local e link
 * ficam vazios até aparecerem — o card não renderiza o que está vazio
 * (regra de SOBRE: nada de dado inventado).
 */
const membroEquipe: Membro = {
  nome: "João Correia",
  cargo: "Supervisão",
  foto: "",
  local: "",
  linkedin: "",
  experiencia: [],
  formacao: [],
  habilidades: [],
};

/** Cartão branco padrão: cabeçalho em maiúscula, corpo com `p-5`. */
const classeCartao =
  "bg-white border border-[#e2e7ee] rounded-xl shadow-sm mb-6";
const classeTitulo =
  "text-sm font-extrabold text-[#113366] uppercase tracking-wider";

/**
 * Mesmo espaço nos dois ramos — foto e iniciais, para o cartão não pular
 * quando um vira o outro. 44px quase sumia dentro do cartão branco; 80px
 * com anel e sombra é o que dá presença ao avatar.
 */
const classeAvatar = "w-20 h-20 shrink-0 rounded-full ring-4 ring-[#eef3fb]";

/**
 * Card de identidade de um membro (perfil principal ou colega de equipe).
 * Campos vazios não renderizam — a mesma regra do perfil: sem foto o avatar
 * mostra as iniciais, sem local e sem link as linhas correspondentes somem.
 */
function CardMembro({ membro }: { membro: Membro }) {
  // Foto opcional: enquanto não existir o arquivo (ou se ele falhar ao
  // carregar) o avatar mostra as iniciais. Avatar sem foto é normal,
  // ícone de imagem quebrada na tela não é.
  const [fotoFalhou, setFotoFalhou] = useState(false);
  const mostraFoto = membro.foto !== "" && !fotoFalhou;

  return (
    <section
      className={`${classeCartao} p-5 flex flex-wrap items-center gap-4`}
    >
      {mostraFoto ? (
        <img
          src={membro.foto}
          alt={`Foto de perfil de ${membro.nome}`}
          onError={() => setFotoFalhou(true)}
          className={`${classeAvatar} object-cover bg-[#eef3fb] shadow-md`}
        />
      ) : (
        <span
          aria-hidden="true"
          className={`${classeAvatar} bg-[#113366] text-white text-2xl font-extrabold flex items-center justify-center shadow-md`}
        >
          {membro.nome
            .split(" ")
            .map(parte => parte[0])
            .slice(0, 2)
            .join("")}
        </span>
      )}

      <div className="flex-1 min-w-[200px]">
        <p className="text-sm font-extrabold text-[#113366]">{membro.nome}</p>
        {membro.cargo && (
          <p className="text-xs text-gray-500 mt-0.5">{membro.cargo}</p>
        )}
        {membro.local && (
          <p className="text-xs text-gray-500 mt-1 flex items-center gap-1.5">
            <MapPin size={13} aria-hidden="true" /> {membro.local}
          </p>
        )}
      </div>

      {membro.linkedin && (
        <a
          href={membro.linkedin}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#0a66c2] text-white text-xs font-bold rounded-lg hover:bg-[#004182] transition-colors shadow-sm"
        >
          <ExternalLink size={15} aria-hidden="true" /> Ver no LinkedIn
        </a>
      )}
    </section>
  );
}

export default function Sobre() {
  return (
    <main className="page-shell max-w-[1400px] mx-auto px-4 sm:px-8 py-8">
      <div className="welcome-row flex flex-wrap justify-between items-end gap-6 mb-8">
        <div>
          <div className="eyebrow flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
            <span className="eyebrow-dot w-2 h-2 rounded-full bg-[#ee4d2d]" />
            Centro de controle{" "}
            <span className="eyebrow-separator text-gray-300">/</span> SOBRE
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#113366] tracking-tight">
            Sobre<span className="heading-dot text-[#ee4d2d]">.</span>
          </h1>
        </div>
      </div>

      <div className="max-w-3xl">
        {/* Identidade + o link externo. É o único bloco que existe sempre:
            nome e URL são reais; a foto aparece só se o arquivo existir.
            O card do perfil principal vem primeiro; ao lado, o da equipe. */}
        <CardMembro membro={perfil} />
        <CardMembro membro={membroEquipe} />

        {perfil.resumo && (
          <section className={`${classeCartao} p-5`}>
            <h2 className={classeTitulo}>Sobre</h2>
            <p className="text-sm text-gray-600 leading-relaxed mt-3 whitespace-pre-line">
              {perfil.resumo}
            </p>
          </section>
        )}

        {perfil.experiencia.length > 0 && (
          <section className={classeCartao}>
            <header className="px-5 py-4 border-b border-[#e2e7ee]">
              <h2 className={classeTitulo}>Experiência</h2>
            </header>
            <div className="p-5 grid gap-5">
              {perfil.experiencia.map(item => (
                <div key={`${item.empresa}-${item.cargo}-${item.periodo}`}>
                  <p className="text-sm font-extrabold text-[#113366]">
                    {item.cargo}
                  </p>
                  <p className="text-xs font-bold text-[#ee4d2d] mt-0.5">
                    {item.empresa} · {item.periodo}
                  </p>
                  {item.detalhe && (
                    <p className="text-xs text-gray-600 leading-relaxed mt-1.5">
                      {item.detalhe}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {perfil.formacao.length > 0 && (
          <section className={classeCartao}>
            <header className="px-5 py-4 border-b border-[#e2e7ee]">
              <h2 className={classeTitulo}>Formação</h2>
            </header>
            <div className="p-5 grid gap-5">
              {perfil.formacao.map(item => (
                <div key={`${item.escola}-${item.curso}`}>
                  <p className="text-sm font-extrabold text-[#113366]">
                    {item.curso}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {item.escola} · {item.periodo}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {perfil.habilidades.length > 0 && (
          <section className={`${classeCartao} p-5`}>
            <h2 className={classeTitulo}>Habilidades</h2>
            <div className="flex flex-wrap gap-2 mt-3">
              {perfil.habilidades.map(habilidade => (
                <span
                  key={habilidade}
                  className="rounded-full bg-[#eef3fb] text-[#113366] text-xs font-bold px-3 py-1"
                >
                  {habilidade}
                </span>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
