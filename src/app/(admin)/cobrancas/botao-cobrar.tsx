"use client";

import { startTransition, useRef, useState } from "react";

/**
 * "Cobrar": abre a mensagem pronta (com o Pix copia e cola) para mandar pelo WhatsApp ou
 * copiar. Abrir no WhatsApp ou copiar anota a cobrança (aparece "cobrado em" na lista).
 */
export function BotaoCobrar({
  nome,
  mensagem,
  whatsapp,
  cobradoEm,
  registrar,
  destaque,
}: {
  nome: string;
  mensagem: string;
  whatsapp: string | null;
  cobradoEm: string | null;
  registrar: () => Promise<void>;
  destaque: boolean;
}) {
  const janela = useRef<HTMLDialogElement>(null);
  const [texto, setTexto] = useState(mensagem);
  // a mensagem muda quando a página atualiza (pagamento marcado, Pix configurado...):
  // aí o texto volta a ser o novo, em vez de ficar o da primeira vez
  const [original, setOriginal] = useState(mensagem);
  if (original !== mensagem) {
    setOriginal(mensagem);
    setTexto(mensagem);
  }
  const [copiado, setCopiado] = useState(false);
  const anotar = () => startTransition(() => registrar());

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      // sem acesso à área de transferência (ex.: http na rede local): seleciona o texto
      const campo = janela.current?.querySelector("textarea");
      campo?.select();
      document.execCommand?.("copy");
    }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
    anotar();
  }

  // a pessoa pode ajustar o texto antes de mandar
  const link = whatsapp ? whatsapp.replace(/\?text=.*$/, `?text=${encodeURIComponent(texto)}`) : null;

  return (
    <>
      <button
        type="button"
        className={`${destaque ? "btn-primario" : "btn-secundario"} whitespace-nowrap`}
        onClick={() => janela.current?.showModal()}
      >
        Cobrar
      </button>
      <dialog
        ref={janela}
        aria-label={`Cobrar ${nome}`}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-900/50"
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <div className="space-y-4 p-6 text-left">
          <div>
            <p className="text-sm text-slate-500">Cobrar</p>
            <p className="text-lg font-semibold">{nome}</p>
            {cobradoEm && <p className="text-xs text-slate-500">Última cobrança deste vencimento: {cobradoEm}</p>}
          </div>
          <label className="block text-xs font-medium text-slate-600">
            Mensagem
            <textarea
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              rows={10}
              // só o código Pix (uma "palavra" enorme) quebra no meio; o resto quebra entre palavras
              style={{ overflowWrap: "anywhere" }}
              className="input mt-1 text-sm"
            />
          </label>
          <div className="flex flex-col gap-2">
            {link ? (
              <a
                href={link}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primario w-full text-center"
                onClick={anotar}
              >
                Abrir no WhatsApp
              </a>
            ) : (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                O telefone cadastrado não serve para o WhatsApp. Copie a mensagem e mande por onde preferir.
              </p>
            )}
            <button type="button" className="btn-secundario w-full" onClick={copiar}>
              {copiado ? "Copiado!" : "Copiar mensagem"}
            </button>
            <button type="button" className="btn-secundario w-full" onClick={() => janela.current?.close()}>
              Fechar
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
