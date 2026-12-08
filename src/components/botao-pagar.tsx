"use client";

import { useRef, useState } from "react";
import { BotaoEnviar } from "@/components/botao-confirmar";
import type { DadosPix } from "@/lib/pix-qr";

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/**
 * "Pagar" um mestre ou um salário da equipe: abre uma janela com o QR code do Pix (se houver chave
 * reconhecida), o copia e cola e o botão que marca o valor como pago. O pagamento em
 * si é feito no app do banco; aqui só fica registrado.
 */
export function BotaoPagar({
  nome,
  valorCentavos,
  referencia,
  pix,
  acao,
  className = "btn-primario whitespace-nowrap",
}: {
  nome: string;
  valorCentavos: number;
  /** Do que é o pagamento, ex.: "novembro de 2026" ou "tudo o que está pendente". */
  referencia: string;
  pix: DadosPix;
  acao: () => Promise<void>;
  className?: string;
}) {
  const janela = useRef<HTMLDialogElement>(null);
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    if (!pix.codigo) return;
    try {
      await navigator.clipboard.writeText(pix.codigo);
    } catch {
      // sem acesso à área de transferência (ex.: http na rede local): seleciona o texto
      const campo = janela.current?.querySelector("textarea");
      campo?.select();
      document.execCommand?.("copy");
    }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }

  return (
    <>
      <button type="button" className={className} onClick={() => janela.current?.showModal()}>
        Pagar
      </button>
      <dialog
        ref={janela}
        aria-label={`Pagar ${nome}`}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-900/50"
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <div className="space-y-4 p-6 text-left">
          <div>
            <p className="text-sm text-slate-500">Pagar {nome}</p>
            <p className="text-2xl font-semibold">{moeda.format(valorCentavos / 100)}</p>
            <p className="text-xs text-slate-500">{referencia}</p>
          </div>

          {pix.qr && pix.codigo ? (
            <>
              {/* QR sempre em fundo branco, para os apps de banco lerem também no modo escuro */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={pix.qr} alt={`QR code Pix para pagar ${nome}`} className="mx-auto w-56 rounded-lg bg-white" />
              <p className="text-center text-xs text-slate-500">
                Chave Pix: <span className="font-medium text-slate-700">{pix.chave}</span>
                <br />
                Confira o nome do recebedor no app do banco antes de confirmar.
              </p>
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-600">
                  Pix copia e cola
                  <textarea readOnly value={pix.codigo} rows={3} className="input mt-1 font-mono text-xs break-all" />
                </label>
                <button type="button" className="btn-secundario w-full" onClick={copiar}>
                  {copiado ? "Copiado!" : "Copiar código"}
                </button>
              </div>
            </>
          ) : (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {pix.chave
                ? `Não deu para gerar o QR code com a chave "${pix.chave}". Pague pelo app do banco usando essa chave.`
                : `${nome} não tem chave Pix cadastrada. Pague como combinado e depois confirme aqui.`}
            </p>
          )}

          <form
            action={async () => {
              await acao();
              janela.current?.close();
            }}
            className="flex flex-col gap-2 border-t border-slate-200 pt-4"
          >
            <BotaoEnviar className="btn-primario w-full" pendente="Salvando...">
              Já paguei · marcar como pago
            </BotaoEnviar>
            <button type="button" className="btn-secundario w-full" onClick={() => janela.current?.close()}>
              Fechar
            </button>
          </form>
        </div>
      </dialog>
    </>
  );
}
