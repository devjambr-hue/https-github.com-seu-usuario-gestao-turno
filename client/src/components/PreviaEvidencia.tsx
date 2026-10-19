import { useEffect, useState } from "react";
import type { ImagemEvidencia } from "@shared/planoAcao";
import { imagemDaEvidencia } from "@shared/planoAcao";

/**
 * Exibe a foto de uma evidência colada por link.
 *
 * O Google Drive não entrega imagem no link que o usuário copia do "Compartilhar":
 * esse endereço abre a página de visualização, e apontar um `<img>` para ele
 * renderiza um ícone de imagem quebrada. Por isso o texto passa por
 * `imagemDaEvidencia`, que troca o link pela URL que entrega o arquivo.
 *
 * Duas coisas que só aparecem aqui porque dependem de comportamento de rede, e
 * por isso não são testáveis fora do browser:
 *
 *  - O `onError` que avança para o próximo candidato. O Drive tem dois endpoints
 *    e cada um cobre um caso em que o outro falha; sem o segundo, uma foto
 *    válida apareceria quebrada.
 *  - O aviso de "não foi possível carregar". A causa quase sempre é o arquivo
 *    estar privado, e a mensagem precisa dizer isso — senão o usuário acha que a
 *    aplicação quebrou e tenta outra coisa.
 */

type Tamanho = "mini" | "grande";

/**
 * Lembrete de compartilhamento, mostrado junto da foto do Drive.
 *
 * O padrão do Google é "restrito", e é exatamente ele que faz a imagem não
 * carregar. Colocar o aviso antes de a foto aparecer evita o ciclo de colar o
 * link, ver o ícone quebrado e achar que a aplicação falhou — o ajuste é uma
 * configuração de compartilhamento, e só quem compartilhou o arquivo pode fazê-lo.
 */
const AVISO_DRIVE =
  "Para a foto aparecer, compartilhe o arquivo no Drive como “Qualquer pessoa com o link”.";

export function PreviaEvidencia({ evidencia, tamanho = "grande" }: { evidencia: string; tamanho?: Tamanho }) {
  const [falhou, setFalhou] = useState(false);
  const imagem: ImagemEvidencia | null = imagemDaEvidencia(evidencia);

  // Trocar de link precisa zerar a tentativa anterior: o `indice` que sobra de
  // "todas falharam" faria o novo link nascer já em erro.
  const [indice, setIndice] = useState(0);
  useEffect(() => {
    setIndice(0);
    setFalhou(false);
  }, [evidencia]);

  if (!imagem) return null;

  const mini = tamanho === "mini";
  const url = imagem.urls[Math.min(indice, imagem.urls.length - 1)];
  const acabou = falhou && indice >= imagem.urls.length - 1;

  if (acabou) {
    return (
      <p className={mini ? "text-[10px] leading-snug text-amber-700" : "text-xs leading-relaxed text-amber-700"}>
        Não foi possível carregar a foto. Se o arquivo está no Drive, ele precisa estar compartilhado como{" "}
        <strong>“Qualquer pessoa com o link”</strong> — arquivo privado não aparece para o navegador.
      </p>
    );
  }

  return (
    <div className={mini ? "" : "space-y-1.5"}>
      <a
        href={imagem.original}
        target="_blank"
        rel="noreferrer"
        title={`Abrir a evidência original${imagem.origem === "drive" ? " no Google Drive" : ""}`}
        className={mini ? "block" : "block overflow-hidden rounded border border-slate-200"}
      >
        <img
          src={url}
          alt="Evidência da execução"
          loading="lazy"
          onLoad={() => setFalhou(false)}
          onError={() => {
            setFalhou(true);
            setIndice((i) => i + 1);
          }}
          className={
            mini
              ? "h-10 w-10 rounded border border-slate-200 object-cover"
              : "max-h-72 w-full bg-slate-50 object-contain"
          }
        />
      </a>
      {!mini && (
        <>
          <p className="text-[10px] text-slate-400">
            {imagem.origem === "drive" ? "Foto do Google Drive" : "Foto"} · clique para abrir o original
          </p>
          {imagem.origem === "drive" && <p className="text-[10px] leading-snug text-slate-400">{AVISO_DRIVE}</p>}
        </>
      )}
    </div>
  );
}

export default PreviaEvidencia;
