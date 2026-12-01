import { notFound } from "next/navigation";
import { Cabecalho } from "@/components/ui";
import { exigirGerente } from "@/lib/dal";
import { hojeISO } from "@/lib/datas";
import { prisma } from "@/lib/db";
import { valorDaSessao, valorSessaoDaMesa } from "@/lib/finance";
import { formatarMoeda, paraInput, paraInputData } from "@/lib/format";
import { dataDoLancamento, nomeDaSessao, rotuloTipoSessao } from "@/lib/labels";
import { jogadoresParaFaltas, parDaSessao, valorOneshot } from "@/lib/sessoes";
import { editarSessao } from "../actions";
import { EditarSessaoForm } from "./editar-form";

export const metadata = { title: "Editar lançamento · Gestão de Mesas" };

export default async function Page(props: PageProps<"/sessoes/[id]">) {
  await exigirGerente();
  const id = Number((await props.params).id);
  if (!Number.isSafeInteger(id)) notFound();
  const s = await prisma.sessao.findUnique({
    where: { id },
    include: {
      mestre: { select: { nome: true } },
      mesa: { select: { id: true, nome: true, valorSessaoCentavos: true, tipoMesa: true } },
    },
  });
  if (!s) notFound();

  const voltar = `/sessoes?mes=${s.data.toISOString().slice(0, 7)}`;
  const daMesa = s.mesa && s.tipo !== "MENSALIDADE";
  const [par, faltas] = await Promise.all([
    parDaSessao(s),
    daMesa ? jogadoresParaFaltas(s.mesa!.id, s.data) : Promise.resolve({ jogadores: [], marcados: [] }),
  ]);
  // valor padrão de cada tipo nesta mesa, para o atalho no formulário
  const valoresPadrao: Record<string, number> = {};
  if (daMesa && s.mesa!.tipoMesa.pagamentoMestre !== "POR_ALUNO") {
    const valorMesa = valorSessaoDaMesa(s.mesa!, s.mesa!.tipoMesa);
    for (const t of ["NORMAL", "REPOSICAO", "ADIANTAMENTO", "EXTRA", "DUPLA"] as const) valoresPadrao[t] = valorDaSessao(t, valorMesa, 0);
  } else if (s.tipo === "ONESHOT") {
    valoresPadrao.ONESHOT = await valorOneshot();
  }

  return (
    <>
      <Cabecalho
        titulo="Editar lançamento"
        descricao={`${rotuloTipoSessao(s.tipo)} · ${nomeDaSessao(s)} · ${dataDoLancamento(s)} · ${s.mestre.nome}`}
        voltar={{ href: voltar, rotulo: "Sessões e pagamentos" }}
      />
      {par.length > 0 && (
        <p className="mb-4 max-w-2xl rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          Mesa com dois mestres: tipo, datas, faltas e observações mudam também no lançamento de{" "}
          {par.map((p) => p.mestre.nome).join(" e ")}. O valor dele muda junto se for igual a este (
          {formatarMoeda(s.valorCentavos)}) e ainda não estiver pago.
        </p>
      )}
      {s.tipo === "MENSALIDADE" && (
        <p className="mb-4 max-w-2xl text-sm text-slate-600">
          Mensalidade de {s.alunos ?? "?"} aluno(s). Para recalcular com os alunos atuais, exclua e lance de novo.
        </p>
      )}
      <EditarSessaoForm
        acao={editarSessao.bind(null, s.id)}
        hoje={hojeISO()}
        pago={!!s.pagoEm}
        jogadores={faltas.jogadores}
        valoresPadrao={valoresPadrao}
        voltar={voltar}
        inicial={{
          tipo: s.tipo,
          data: paraInputData(s.data),
          dataReferencia: s.dataReferencia ? paraInputData(s.dataReferencia) : "",
          nomeOneshot: s.nomeOneshot ?? "",
          observacoes: s.observacoes ?? "",
          valorCentavos: paraInput(s.valorCentavos),
          faltas: faltas.marcados,
        }}
      />
      <p className="mt-3 max-w-2xl text-xs text-slate-500">
        Mesa e mestre não mudam por aqui: para trocar, exclua o lançamento e registre de novo.
      </p>
    </>
  );
}
