"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { AreaTexto, Campo, Erro, ErrosCampo, Selecao } from "@/components/form";
import { FormAcao } from "@/components/form-acao";
import { formatarMoeda } from "@/lib/format";
import { DATA_DE_REFERENCIA, TIPOS_SESSAO, temDataDeReferencia } from "@/lib/labels";
import type { EstadoForm } from "@/lib/validations";

type Tipo = "NORMAL" | "REPOSICAO" | "ADIANTAMENTO" | "EXTRA" | "DUPLA" | "ONESHOT" | "MENSALIDADE";

export type InicialEdicao = {
  tipo: Tipo;
  data: string;
  dataReferencia: string;
  nomeOneshot: string;
  observacoes: string;
  valorCentavos: string;
  faltas: number[];
};

export function EditarSessaoForm({
  acao,
  inicial,
  hoje,
  pago,
  jogadores,
  valoresPadrao,
  voltar,
}: {
  acao: (estado: EstadoForm, formData: FormData) => Promise<EstadoForm>;
  inicial: InicialEdicao;
  hoje: string;
  pago: boolean;
  /** Jogadores da mesa (para faltas); vazio em oneshot e mensalidade. */
  jogadores: { id: number; nome: string }[];
  /** Valor padrão de cada tipo nesta mesa, em centavos (para o atalho "usar valor padrão"). */
  valoresPadrao: Partial<Record<Tipo, number>>;
  voltar: string;
}) {
  const [estado, enviar, pendente] = useActionState(acao, {} as EstadoForm);
  const v = (k: string) => (typeof estado.valores?.[k] === "string" ? (estado.valores[k] as string) : undefined);
  const [tipo, setTipo] = useState<Tipo>((v("tipo") as Tipo) ?? inicial.tipo);
  const valorRef = useRef<HTMLInputElement>(null);
  const faltas = Array.isArray(estado.valores?.faltas) ? estado.valores.faltas.map(Number) : estado.valores ? [] : inicial.faltas;
  const mensalidade = inicial.tipo === "MENSALIDADE";
  const oneshot = inicial.tipo === "ONESHOT";
  const daMesa = !mensalidade && !oneshot;
  const padrao = valoresPadrao[tipo];

  return (
    <FormAcao acao={enviar} className="cartao max-w-2xl space-y-5 p-6">
      {daMesa && (
        <Selecao
          rotulo="Tipo de sessão"
          name="tipo"
          value={tipo}
          onChange={(e) => setTipo(e.target.value as Tipo)}
          erros={estado.erros?.tipo}
        >
          {TIPOS_SESSAO.filter((t) => t.valor !== "ONESHOT").map((t) => (
            <option key={t.valor} value={t.valor}>
              {t.rotulo}
            </option>
          ))}
        </Selecao>
      )}
      {oneshot && (
        <Campo
          rotulo="Nome da oneshot"
          name="nomeOneshot"
          required
          defaultValue={v("nomeOneshot") ?? inicial.nomeOneshot}
          erros={estado.erros?.nomeOneshot}
        />
      )}
      {!mensalidade && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            rotulo={temDataDeReferencia(tipo) ? DATA_DE_REFERENCIA[tipo].rotuloData : "Data da sessão"}
            name="data"
            type="date"
            required
            max={hoje}
            defaultValue={v("data") ?? inicial.data}
            erros={estado.erros?.data}
          />
          {temDataDeReferencia(tipo) && (
            <Campo
              rotulo={DATA_DE_REFERENCIA[tipo].rotuloReferencia}
              name="dataReferencia"
              type="date"
              required
              max={tipo === "REPOSICAO" ? hoje : undefined}
              defaultValue={v("dataReferencia") ?? inicial.dataReferencia}
              erros={estado.erros?.dataReferencia}
            />
          )}
        </div>
      )}

      <div>
        <Campo
          ref={valorRef}
          rotulo="Valor a pagar ao mestre"
          name="valorCentavos"
          inputMode="decimal"
          prefixo="R$"
          required
          readOnly={pago}
          defaultValue={v("valorCentavos") ?? inicial.valorCentavos}
          erros={estado.erros?.valorCentavos}
          ajuda={pago ? "Já pago: para mudar o valor, desfaça o pagamento em Sessões e pagamentos." : undefined}
        />
        {!pago && padrao !== undefined && (
          <p className="mt-1 text-xs text-slate-500">
            Valor padrão deste tipo nesta mesa: {formatarMoeda(padrao)}.{" "}
            <button
              type="button"
              className="link"
              onClick={() => {
                if (valorRef.current) valorRef.current.value = (padrao / 100).toFixed(2).replace(".", ",");
              }}
            >
              Usar este valor
            </button>
          </p>
        )}
      </div>

      {daMesa && jogadores.length > 0 && (
        <fieldset>
          <legend className="mb-2 block text-sm font-medium text-slate-700">Quem faltou?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {jogadores.map((j) => (
              <label key={j.id} className="flex items-center gap-2.5 rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  name="faltas[]"
                  value={j.id}
                  defaultChecked={faltas.includes(j.id)}
                  className="size-4 shrink-0 accent-indigo-600"
                />
                {j.nome}
              </label>
            ))}
          </div>
          <ErrosCampo erros={estado.erros?.faltas} />
        </fieldset>
      )}

      <AreaTexto
        rotulo="Observações (opcional)"
        name="observacoes"
        rows={2}
        defaultValue={v("observacoes") ?? inicial.observacoes}
        erros={estado.erros?.observacoes}
      />
      <Erro mensagem={estado.mensagem} />
      <div className="flex gap-2">
        <button type="submit" disabled={pendente} className="btn-primario">
          {pendente ? "Salvando..." : "Salvar"}
        </button>
        <Link href={voltar} className="btn-secundario">
          Cancelar
        </Link>
      </div>
    </FormAcao>
  );
}
