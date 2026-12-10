"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Erro } from "@/components/form";
import { FormAcao } from "@/components/form-acao";
import { Selo } from "@/components/ui";
import { formatarData } from "@/lib/format";
import { descreverRecorrencia } from "@/lib/vencimento";
import type { EstadoAplicar, EstadoPrevia, LinhaPrevia, Situacao } from "./tipos";

const SITUACOES: Record<Situacao, { rotulo: string; cor: "verde" | "amarelo" | "cinza" | "vermelho" }> = {
  pronta: { rotulo: "Pronta", cor: "verde" },
  confira: { rotulo: "Confira", cor: "amarelo" },
  "ja-certo": { rotulo: "Já está certo", cor: "cinza" },
  "nao-encontrado": { rotulo: "Não encontrado", cor: "vermelho" },
  ambiguo: { rotulo: "Mais de um jogador", cor: "vermelho" },
  "sem-pix": { rotulo: "Não é Pix no sistema", cor: "vermelho" },
  "data-invalida": { rotulo: "Dia não reconhecido", cor: "vermelho" },
};

const FILTROS = {
  todas: "Todas",
  aplicar: "Para aplicar ou conferir",
  problemas: "Com problema",
} as const;

const dataBR = (iso: string) => formatarData(new Date(`${iso}T00:00:00Z`));

export function Importador({
  analisar,
  aplicar,
}: {
  analisar: (e: EstadoPrevia, f: FormData) => Promise<EstadoPrevia>;
  aplicar: (e: EstadoAplicar, f: FormData) => Promise<EstadoAplicar>;
}) {
  const [previa, enviarPlanilha, lendo] = useActionState(analisar, {});
  const [resultado, enviarAplicar, aplicando] = useActionState(aplicar, {});

  if (resultado.sucesso) {
    return (
      <div className="cartao max-w-2xl space-y-3 p-6">
        <p className="font-medium text-emerald-700">{resultado.sucesso}</p>
        {!!resultado.detalhes?.length && (
          <ul className="list-inside list-disc text-sm text-amber-800">
            {resultado.detalhes.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <Link href="/jogadores" className="btn-primario">
            Ver jogadores
          </Link>
          <Link href="/" className="btn-secundario">
            Visão geral
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <FormAcao acao={enviarPlanilha} className="cartao flex flex-wrap items-end gap-3 p-5">
        <label className="block min-w-0 flex-1">
          <span className="mb-1 block text-sm font-medium text-slate-700">Planilha (.csv)</span>
          <input type="file" name="arquivo" accept=".csv,text/csv" required className="input" />
          <span className="mt-1 block text-xs text-slate-500">
            No Google Planilhas: Arquivo → Fazer download → Valores separados por vírgula (.csv). Precisa das colunas de
            nome e dia da cobrança; telefone e e-mail ajudam a achar o jogador.
          </span>
        </label>
        <button type="submit" disabled={lendo} className="btn-primario">
          {lendo ? "Lendo..." : previa.linhas ? "Ler de novo" : "Ler planilha"}
        </button>
        <div className="w-full">
          <Erro mensagem={previa.erro} />
        </div>
      </FormAcao>

      {previa.linhas && (
        // nova leitura da planilha: a prévia recomeça com as marcações sugeridas
        <Previa
          key={previa.linhas.map((l) => `${l.i}:${l.nome}:${l.data}`).join("|")}
          linhas={previa.linhas}
          arquivo={previa.arquivo}
          enviar={enviarAplicar}
          aplicando={aplicando}
          erro={resultado.erro}
        />
      )}
    </div>
  );
}

function Previa({
  linhas,
  arquivo,
  enviar,
  aplicando,
  erro,
}: {
  linhas: LinhaPrevia[];
  arquivo?: string;
  enviar: (f: FormData) => void;
  aplicando: boolean;
  erro?: string;
}) {
  const [filtro, setFiltro] = useState<keyof typeof FILTROS>("todas");
  const [marcadas, setMarcadas] = useState(() => new Set(linhas.filter((l) => l.marcada).map((l) => l.i)));
  const conta = (s: Situacao) => linhas.filter((l) => l.situacao === s).length;
  const problema = (l: LinhaPrevia) => !l.assinaturas.length;
  const visiveis = linhas.filter((l) =>
    filtro === "aplicar" ? l.situacao === "pronta" || l.situacao === "confira" : filtro === "problemas" ? problema(l) : true,
  );

  return (
    <FormAcao acao={enviar} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-slate-600">
          {arquivo && <strong className="font-medium text-slate-800">{arquivo}</strong>} · {linhas.length} linha
          {linhas.length === 1 ? "" : "s"}:
        </span>
        {(Object.keys(SITUACOES) as Situacao[])
          .filter((s) => conta(s) > 0)
          .map((s) => (
            <Selo key={s} cor={SITUACOES[s].cor}>
              {conta(s)} {SITUACOES[s].rotulo.toLowerCase()}
            </Selo>
          ))}
        <select
          value={filtro}
          onChange={(e) => setFiltro(e.target.value as keyof typeof FILTROS)}
          className="input ml-auto w-auto"
          aria-label="Mostrar"
        >
          {Object.entries(FILTROS).map(([v, r]) => (
            <option key={v} value={v}>
              {r}
            </option>
          ))}
        </select>
      </div>

      <div className="cartao overflow-x-auto">
        <table className="tabela">
          <thead>
            <tr>
              <th className="w-8">
                <span className="sr-only">Aplicar</span>
              </th>
              <th>Planilha</th>
              <th>Jogador no sistema</th>
              <th>Assinatura</th>
              <th>Vencimento</th>
              <th>Situação</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <Linha
                key={l.i}
                l={l}
                visivel={visiveis.includes(l)}
                marcada={marcadas.has(l.i)}
                alternar={() =>
                  setMarcadas((m) => {
                    const n = new Set(m);
                    if (n.has(l.i)) n.delete(l.i);
                    else n.add(l.i);
                    return n;
                  })
                }
              />
            ))}
          </tbody>
        </table>
      </div>

      <Erro mensagem={erro} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={aplicando || marcadas.size === 0} className="btn-primario">
          {aplicando ? "Gravando..." : `Aplicar ${marcadas.size} vencimento${marcadas.size === 1 ? "" : "s"}`}
        </button>
        <p className="text-xs text-slate-500">
          Só as linhas marcadas são gravadas. As marcadas como &quot;Confira&quot; começam desmarcadas: veja o motivo e
          marque se estiver certo.
        </p>
      </div>
    </FormAcao>
  );
}

function Linha({ l, visivel, marcada, alternar }: { l: LinhaPrevia; visivel: boolean; marcada: boolean; alternar: () => void }) {
  const [escolha, setEscolha] = useState(l.escolha);
  const [data, setData] = useState(l.data ?? "");
  const aplicavel = l.assinaturas.length > 0;
  const meses =
    escolha.startsWith("todas:") ? l.assinaturas[0]?.meses ?? 1 : l.assinaturas.find((a) => String(a.id) === escolha)?.meses ?? 1;
  const sit = SITUACOES[l.situacao];
  return (
    // linhas escondidas pelo filtro continuam no formulário (as marcadas são gravadas)
    <tr className={visivel ? "align-top" : "hidden"}>
      <td>
        {aplicavel && (
          <input
            type="checkbox"
            name="aplicar[]"
            value={l.i}
            checked={marcada}
            onChange={alternar}
            aria-label={`Aplicar ${l.nome}`}
            className="mt-1 size-4 accent-indigo-600"
          />
        )}
        <input type="hidden" name={`nome_${l.i}`} value={l.nome} />
      </td>
      <td className="min-w-48">
        <span className="font-medium">{l.nome}</span>
        <span className="block text-xs text-slate-500">
          Linha {l.linha}
          {l.codigo && ` · ${l.codigo}`}
          {l.telefone && ` · ${l.telefone}`} · dia {l.dia}
        </span>
        {l.notas.map((n) => (
          <span key={n} className="block text-xs text-indigo-700">
            {n}
          </span>
        ))}
      </td>
      <td className="min-w-40">
        {l.jogador ? (
          <>
            <Link href={`/jogadores/${l.jogador.id}`} target="_blank" className="link">
              {l.jogador.nome}
            </Link>
            <span className="block text-xs text-slate-500">pelo {l.jogador.por}</span>
          </>
        ) : (
          <span className="text-slate-400">—</span>
        )}
      </td>
      <td className="min-w-40">
        {aplicavel ? (
          l.assinaturas.length === 1 ? (
            <>
              {l.assinaturas[0].rotulo}
              <input type="hidden" name={`assinatura_${l.i}`} value={l.assinaturas[0].id} />
            </>
          ) : (
            <select
              name={`assinatura_${l.i}`}
              value={escolha}
              onChange={(e) => setEscolha(e.target.value)}
              className="input"
              aria-label={`Assinatura de ${l.nome}`}
            >
              {l.assinaturas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.rotulo}
                </option>
              ))}
              <option value={`todas:${l.jogador!.id}`}>Todas por Pix ({l.assinaturas.length})</option>
            </select>
          )
        ) : (
          <span className="text-slate-400">—</span>
        )}
      </td>
      <td className="min-w-44">
        {aplicavel ? (
          <>
            <input
              type="date"
              name={`data_${l.i}`}
              value={data}
              onChange={(e) => setData(e.target.value)}
              className="input"
              aria-label={`Vencimento de ${l.nome}`}
            />
            {/^\d{4}-\d{2}-\d{2}$/.test(data) && (
              <span className="mt-1 block text-xs text-slate-500">{descreverRecorrencia(data, meses)}</span>
            )}
          </>
        ) : l.data ? (
          <span className="text-slate-500">{dataBR(l.data)}</span>
        ) : (
          <span className="text-slate-400">—</span>
        )}
      </td>
      <td className="min-w-56">
        <Selo cor={sit.cor}>{sit.rotulo}</Selo>
        {l.motivos.map((m) => (
          <span key={m} className="mt-1 block text-xs text-slate-600">
            {m}
          </span>
        ))}
      </td>
    </tr>
  );
}
