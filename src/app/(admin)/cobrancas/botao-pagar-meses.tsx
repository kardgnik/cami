"use client";

import { useRef, useState, useTransition } from "react";
import type { OpcaoPagamento, VencimentoAPagar } from "./tipos";

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dataBR = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/**
 * "Pago": escolhe até qual vencimento a pessoa pagou (1 mês ou vários de uma vez) e marca
 * todos como pagos. A primeira opção é só o vencimento atual.
 */
export function BotaoPagarMeses({
  nome,
  opcoes,
  marcar,
}: {
  nome: string;
  opcoes: OpcaoPagamento[];
  marcar: (lista: VencimentoAPagar[]) => Promise<void>;
}) {
  const janela = useRef<HTMLDialogElement>(null);
  const [escolha, setEscolha] = useState(0);
  const [salvando, iniciar] = useTransition();
  const opcao = opcoes[Math.min(escolha, opcoes.length - 1)];
  if (!opcao) return null;
  const datas = [...new Set(opcao.itens.map((i) => i.vencimento))].sort();

  return (
    <>
      <button
        type="button"
        className="btn-secundario whitespace-nowrap"
        onClick={() => {
          setEscolha(0);
          janela.current?.showModal();
        }}
      >
        Pago
      </button>
      <dialog
        ref={janela}
        aria-label={`Marcar pagamento de ${nome}`}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-900/50"
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <div className="space-y-4 p-6 text-left">
          <div>
            <p className="text-sm text-slate-500">Marcar como pago</p>
            <p className="text-lg font-semibold">{nome}</p>
          </div>
          <label className="block text-sm font-medium text-slate-700">
            Pagou até
            <select
              value={escolha}
              onChange={(e) => setEscolha(Number(e.target.value))}
              className="input mt-1"
              aria-label="Pagou até"
            >
              {opcoes.map((o, i) => (
                <option key={o.ate} value={i}>
                  {o.rotulo} · {moeda.format(o.total / 100)}
                </option>
              ))}
            </select>
          </label>
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
            <p className="font-medium">
              {datas.length === 1 ? "Vencimento" : `${datas.length} vencimentos`}: {datas.map(dataBR).join(", ")}
            </p>
            <p className="mt-1 text-slate-600">Total: {moeda.format(opcao.total / 100)}</p>
          </div>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={salvando}
              className="btn-primario w-full"
              onClick={() =>
                iniciar(async () => {
                  await marcar(opcao.itens);
                  janela.current?.close();
                })
              }
            >
              {salvando ? "Salvando..." : datas.length === 1 ? "Marcar como pago" : `Marcar ${datas.length} vencimentos como pagos`}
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
