"use client";

import { useState } from "react";
import { AreaTexto, Campo, ErrosCampo, Selecao } from "@/components/form";
import { valorDaSessao, type TipoSessao } from "@/lib/finance";
import { formatarMoeda } from "@/lib/format";
import { DATA_DE_REFERENCIA, TIPOS_SESSAO, temDataDeReferencia } from "@/lib/labels";
import type { EstadoForm } from "@/lib/validations";

export type OpcaoMesaSessao = {
  id: number;
  nome: string;
  detalhe?: string;
  /** Valor por sessão (0 nas mesas pagas por aluno). */
  valorCentavos: number;
  /** Mesa paga por aluno: a sessão é registrada sem valor. */
  porAluno?: boolean;
  /** Jogadores da mesa, para marcar quem faltou. */
  jogadores?: { id: number; nome: string }[];
  mestreId?: number | null;
};

/**
 * Campos do registro de sessão, comuns ao painel do mestre e ao do gerente:
 * tipo (menu com as opções do formulário que os mestres já usavam), mesa ou nome da oneshot,
 * data, segunda data (reposição/adiantamento) e observações, com prévia do valor.
 */
export function CamposSessao({
  estado,
  mesas,
  valorOneshotCentavos,
  hoje,
  onMesa,
  rotuloValor = "Você vai receber",
}: {
  estado: EstadoForm;
  mesas: OpcaoMesaSessao[];
  valorOneshotCentavos: number;
  hoje: string;
  onMesa?: (mesa: OpcaoMesaSessao | undefined) => void;
  rotuloValor?: string;
}) {
  const v = (k: string) => (typeof estado.valores?.[k] === "string" ? (estado.valores[k] as string) : undefined);
  const [tipo, setTipo] = useState<TipoSessao>((v("tipo") as TipoSessao) ?? "NORMAL");
  const [mesaId, setMesaId] = useState(v("mesaId") ?? (mesas.length === 1 ? String(mesas[0].id) : ""));
  const mesa = mesas.find((m) => String(m.id) === mesaId);
  const faltasEnviadas = Array.isArray(estado.valores?.faltas) ? estado.valores.faltas : [];
  const oneshot = tipo === "ONESHOT";
  const segundaData = temDataDeReferencia(tipo) ? DATA_DE_REFERENCIA[tipo] : null;
  const valor = oneshot ? valorOneshotCentavos : mesa ? valorDaSessao(tipo, mesa.valorCentavos, valorOneshotCentavos) : null;

  return (
    <>
      <div>
        <Selecao
          rotulo="Tipo de sessão"
          name="tipo"
          value={tipo}
          onChange={(e) => setTipo(e.target.value as TipoSessao)}
          erros={estado.erros?.tipo}
        >
          {TIPOS_SESSAO.map((t) => (
            <option key={t.valor} value={t.valor}>
              {t.rotulo}
            </option>
          ))}
        </Selecao>
        <p className="mt-1 text-xs text-slate-500">{TIPOS_SESSAO.find((t) => t.valor === tipo)?.ajuda}</p>
      </div>

      {/* @container: lado a lado só quando o próprio formulário tem espaço (no painel lateral, empilha) */}
      <div className="@container">
        <div className="grid gap-4 @md:grid-cols-2">
          {oneshot ? (
            <Campo
              rotulo="Nome da oneshot"
              name="nomeOneshot"
              required
              defaultValue={v("nomeOneshot")}
              erros={estado.erros?.nomeOneshot}
              placeholder="Ex.: O Templo Submerso"
            />
          ) : (
            <Selecao
              rotulo="Mesa"
              name="mesaId"
              required
              value={mesaId}
              onChange={(e) => {
                setMesaId(e.target.value);
                onMesa?.(mesas.find((m) => String(m.id) === e.target.value));
              }}
              erros={estado.erros?.mesaId}
            >
              <option value="">Selecione...</option>
              {mesas.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                  {m.detalhe ? ` (${m.detalhe})` : ""} · {m.porAluno ? "paga por aluno" : formatarMoeda(m.valorCentavos)}
                </option>
              ))}
            </Selecao>
          )}
          <Campo
            rotulo={segundaData?.rotuloData ?? "Data da sessão"}
            name="data"
            type="date"
            required
            max={hoje}
            defaultValue={v("data") ?? hoje}
            erros={estado.erros?.data}
          />
          {segundaData && (
            <Campo
              // key: trocar entre reposição e adiantamento limpa a data (o sentido muda)
              key={tipo}
              rotulo={segundaData.rotuloReferencia}
              name="dataReferencia"
              type="date"
              required
              max={tipo === "REPOSICAO" ? hoje : undefined}
              defaultValue={v("dataReferencia")}
              erros={estado.erros?.dataReferencia}
              className="@md:col-start-2"
            />
          )}
        </div>
      </div>

      {!oneshot && mesa && (mesa.jogadores?.length ?? 0) > 0 && (
        // key: ao trocar de mesa, a lista recomeça sem marcações
        <fieldset key={mesa.id}>
          <legend className="mb-2 block text-sm font-medium text-slate-700">Quem faltou? (opcional)</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {mesa.jogadores!.map((j) => (
              <label key={j.id} className="flex items-center gap-2.5 rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  name="faltas[]"
                  value={j.id}
                  defaultChecked={faltasEnviadas.includes(String(j.id))}
                  className="size-4 shrink-0 accent-indigo-600"
                />
                <span className="min-w-0 truncate">{j.nome}</span>
              </label>
            ))}
          </div>
          <ErrosCampo erros={estado.erros?.faltas} />
          <p className="mt-1 text-xs text-slate-500">A falta não muda o valor da sessão.</p>
        </fieldset>
      )}

      <AreaTexto rotulo="Observações (opcional)" name="observacoes" defaultValue={v("observacoes")} erros={estado.erros?.observacoes} />

      {!oneshot && mesa?.porAluno ? (
        <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600">
          Esta mesa é paga por aluno: a sessão fica registrada sem valor, e o pagamento vem na mensalidade do mês.
        </p>
      ) : valor !== null && (
        <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600">
          {rotuloValor}: <strong className="text-emerald-700">{formatarMoeda(valor)}</strong>
          {tipo === "DUPLA" && " (sessão dupla: o dobro do valor da mesa)"}
          {oneshot && " (valor padrão da oneshot)"}.
        </p>
      )}
    </>
  );
}
