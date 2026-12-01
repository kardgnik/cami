import Link from "next/link";
import { notFound } from "next/navigation";
import { BotaoExcluir } from "@/components/botao-excluir";
import { Cabecalho, Indicador, SeloAtivo, Vazio } from "@/components/ui";
import { intervaloDoMes, mesAtual, mesDeReferencia, nomeDoMes } from "@/lib/datas";
import { exigirGerente } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { valorAlunoDaMesa, valorSessaoDaMesa } from "@/lib/finance";
import { rotuloDia } from "@/lib/labels";
import { formatarMoeda } from "@/lib/format";
import { atualizarMestre, excluirMestre } from "../actions";
import { MestreForm } from "../form";

export default async function Page(props: PageProps<"/mestres/[id]">) {
  await exigirGerente();
  const id = Number((await props.params).id);
  if (!Number.isSafeInteger(id)) notFound();
  const mestre = await prisma.mestre.findUnique({
    where: { id },
    select: {
      id: true,
      nome: true,
      usuario: true,
      email: true,
      telefone: true,
      chavePix: true,
      ativo: true,
      mesas: { include: { tipoMesa: true, mestre2: { select: { nome: true } } } },
      mesasComoSegundo: { include: { tipoMesa: true, mestre: { select: { nome: true } } } },
    },
  });
  if (!mestre) notFound();
  // mesas em que é o principal ou o segundo mestre, com o nome do colega (se houver)
  const mesasDoMestre = [
    ...mestre.mesas.map((m) => ({ ...m, colega: m.mestre2?.nome ?? null })),
    ...mestre.mesasComoSegundo.map((m) => ({ ...m, colega: m.mestre?.nome ?? null })),
  ].sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome, "pt-BR"));

  // pagamentos: mês do calendário; sessões: mês de referência (o anterior até o dia 5)
  const mesDoPagamento = mesAtual();
  const mesDasSessoes = mesDeReferencia();
  const { inicio, fim } = intervaloDoMes(mesDoPagamento);
  const sessoesDoMes = intervaloDoMes(mesDasSessoes);
  // pagoEm é um instante: o mês começa à meia-noite de Brasília (UTC-3, sem horário de verão)
  const tresHoras = 3 * 60 * 60 * 1000;
  const pagoDesde = new Date(inicio.getTime() + tresHoras);
  const pagoAte = new Date(fim.getTime() + tresHoras);
  const [aReceber, pagoNoMes, sessoesNoMes] = await Promise.all([
    prisma.sessao.aggregate({ where: { mestreId: id, pagoEm: null }, _sum: { valorCentavos: true } }),
    prisma.sessao.aggregate({
      where: { mestreId: id, pagoEm: { gte: pagoDesde, lt: pagoAte } },
      _sum: { valorCentavos: true },
    }),
    prisma.sessao.count({
      where: { mestreId: id, data: { gte: sessoesDoMes.inicio, lt: sessoesDoMes.fim }, tipo: { not: "MENSALIDADE" } },
    }),
  ]);
  const totalSessoes = await prisma.sessao.count({ where: { mestreId: id } });
  const avisoExclusao = [
    `Excluir o mestre ${mestre.nome}?`,
    totalSessoes > 0
      ? `Também serão apagados ${totalSessoes} lançamento(s) dele (sessões e mensalidades), inclusive as já pagas${(aReceber._sum.valorCentavos ?? 0) > 0 ? ` e ${formatarMoeda(aReceber._sum.valorCentavos ?? 0)} ainda a receber` : ""}.`
      : "",
    mesasDoMestre.length > 0
      ? `${mesasDoMestre.length} mesa(s) deixarão de ter este mestre (as mesas não são apagadas; se houver um segundo mestre, ele continua).`
      : "",
    "Esta ação não pode ser desfeita. Para só tirar o acesso, prefira desativar o mestre.",
  ]
    .filter(Boolean)
    .join("\n\n");

  return (
    <>
      <Cabecalho
        titulo={mestre.nome}
        descricao={`Usuário: ${mestre.usuario}`}
        voltar={{ href: "/mestres", rotulo: "Mestres" }}
        acoes={
          <>
            <Link href={`/sessoes?mestreId=${mestre.id}`} className="btn-secundario h-fit">
              Ver sessões
            </Link>
            <BotaoExcluir acao={excluirMestre.bind(null, mestre.id)} confirmacao={avisoExclusao} />
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Indicador rotulo="A receber" valor={formatarMoeda(aReceber._sum.valorCentavos ?? 0)} destaque="ambar">
          Sessões ainda não pagas
        </Indicador>
        <Indicador rotulo={`Pago em ${nomeDoMes(mesDoPagamento)}`} valor={formatarMoeda(pagoNoMes._sum.valorCentavos ?? 0)} destaque="verde" />
        <Indicador rotulo={`Sessões em ${nomeDoMes(mesDasSessoes)}`} valor={String(sessoesNoMes)} />
      </div>

      <MestreForm
        acao={atualizarMestre.bind(null, mestre.id)}
        novo={false}
        inicial={{
          nome: mestre.nome,
          usuario: mestre.usuario,
          email: mestre.email ?? "",
          telefone: mestre.telefone ?? "",
          chavePix: mestre.chavePix ?? "",
        }}
      />

      <section className="cartao mt-8 overflow-x-auto">
        <h2 className="px-4 pt-4 pb-3 text-sm font-semibold text-slate-900">Mesas deste mestre</h2>
        {mesasDoMestre.length === 0 ? (
          <Vazio>
            Nenhuma mesa. Atribua o mestre na{" "}
            <Link href="/mesas" className="link">
              edição de uma mesa
            </Link>
            .
          </Vazio>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Mesa</th>
                <th>Tipo</th>
                <th>Dia</th>
                <th className="num">Pagamento</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {mesasDoMestre.map((m) => (
                <tr key={m.id} className={m.ativo ? "" : "text-slate-400"}>
                  <td>
                    <Link href={`/mesas/${m.id}`} className="link">
                      {m.nome}
                    </Link>
                    {m.colega && <p className="text-xs text-slate-500">com {m.colega}</p>}
                  </td>
                  <td>{m.tipoMesa.nome}</td>
                  <td>{rotuloDia(m.diaSemana, true) ?? "—"}</td>
                  <td className="num">
                    {m.tipoMesa.pagamentoMestre === "POR_ALUNO"
                      ? `${formatarMoeda(valorAlunoDaMesa(m, m.tipoMesa))} por aluno/mês`
                      : `${formatarMoeda(valorSessaoDaMesa(m, m.tipoMesa))} por sessão × ${m.sessoesPorMes}/mês`}
                  </td>
                  <td>
                    <SeloAtivo ativo={m.ativo} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
