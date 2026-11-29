import { DESENVOLVEDOR, NOME_APP, VERSAO_APP } from "@shared/versao";

/** Fica fora do conteúdo da rota para acompanhar as duas navegações. */
export default function Rodape() {
  return (
    <footer
      role="contentinfo"
      className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border-t border-[#e6ebf1] px-4 py-3 text-center text-[10px] font-medium text-[#8fa7c5]"
    >
      <span className="font-bold text-[#113366]">{NOME_APP}</span>
      <span aria-hidden="true">·</span>
      <span>Gestão de Turno</span>
      <span aria-hidden="true">·</span>
      <span>v{VERSAO_APP}</span>
      <span aria-hidden="true">·</span>
      <span>Desenvolvido por {DESENVOLVEDOR}</span>
    </footer>
  );
}
