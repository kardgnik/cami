import Link from "next/link";
import { notFound } from "next/navigation";
import { BotaoExcluir } from "@/components/botao-excluir";
import { Cabecalho, DescricaoSessao, Faltas, Selo, SeloSessao, SeloStatus, Vazio } from "@/components/ui";
import { faltasDasSessoes } from "@/lib/mesas";
import { exigirGerente } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { formatarMoeda, paraInput } from "@/lib/format";
import { dataDoLancamento } from "@/lib/labels";
import { atualizarMesa, excluirMesa } from "../actions";
import { MesaForm } from "../form";
import { carregarOpcoesMesa } from "../opcoes";

export default async function Page(props: PageProps<"/mesas/[id]">) {
  await exigirGerente();
  const id = Number((await props.params).id);
  if (!Number.isSafeInteger(id)) notFound();
  const mesa = await prisma.mesa.findUnique({
    where: { id },
    include: {
      assinaturas: {
        include: {
          assinatura: {
            include: {
              jogador: { select: { id: true, nome: true } },
              plano: { select: { nome: true, grupoFechado: true } },
            },
          },
        },
      },
      sessoes: {
        orderBy: { data: "desc" },
        take: 10,
        include: { mestre: { select: { nome: true } } },
      },
    },
  });
  if (!mesa) notFound();
  const opcoes = await carregarOpcoesMesa([mesa.mestreId, mesa.mestre2Id]);
  const vinculos = [...mesa.assinaturas].sort((a, b) =>
    a.assinatura.jogador.nome.localeCompare(b.assinatura.jogador.nome, "pt-BR"),
  );
  const ocupantes = vinculos.filter((v) => v.assinatura.status !== "CANCELADO");
  const ocupados = ocupantes.length;
  const fechada = ocupantes.some((v) => v.assinatura.plano.grupoFechado);
  const totalSessoes = await prisma.sessao.count({ where: { mesaId: mesa.id } });
  const faltas = await faltasDasSessoes(mesa.sessoes);
  const avisoExclusao = [
    `Excluir a mesa ${mesa.nome}?`,
    totalSessoes > 0 ? `Também serão apagados ${totalSessoes} lançamento(s) da mesa (sessões e mensalidades), inclusive os já pagos.` : "",
    vinculos.length > 0 ? `${vinculos.length} assinatura(s) deixarão de incluir esta mesa (jogadores e assinaturas continuam).` : "",
    "Esta ação não pode ser desfeita. Para só parar de usar a mesa, prefira desativá-la.",
  ]
    .filter(Boolean)
    .join("\n\n");

  return (
    <>
      <Cabecalho
        titulo={`Editar mesa: ${mesa.nome}`}
        voltar={{ href: "/mesas", rotulo: "Mesas" }}
        acoes={<BotaoExcluir acao={excluirMesa.bind(null, mesa.id)} confirmacao={avisoExclusao} />}
      />
      <MesaForm
        acao={atualizarMesa.bind(null, mesa.id)}
        {...opcoes}
        inicial={{
          nome: mesa.nome,
          descricao: mesa.descricao ?? "",
          tipoMesaId: String(mesa.tipoMesaId),
          mestreId: mesa.mestreId ? String(mesa.mestreId) : "",
          mestre2Id: mesa.mestre2Id ? String(mesa.mestre2Id) : "",
          valorSessaoCentavos: mesa.valorSessaoCentavos === null ? "" : paraInput(mesa.valorSessaoCentavos),
          valorAlunoCentavos: mesa.valorAlunoCentavos === null ? "" : paraInput(mesa.valorAlunoCentavos),
          diaSemana: mesa.diaSemana ?? "",
          sessoesPorMes: String(mesa.sessoesPorMes),
          capacidade: String(mesa.capacidade),
        }}
      />

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <section className="cartao overflow-x-auto">
          <h2 className="px-4 pt-4 pb-3 text-sm font-semibold text-slate-900">
            Jogadores ({ocupados}/{mesa.capacidade}) {fechada && <Selo cor="cinza">Grupo fechado · sem vagas</Selo>}
            {ocupados > mesa.capacidade && (
              <Selo cor="amarelo">
                {ocupados - mesa.capacidade} acima do limite
              </Selo>
            )}
          </h2>
          {vinculos.length === 0 ? (
            <Vazio>Nenhum jogador nesta mesa. Vincule pela assinatura do jogador.</Vazio>
          ) : (
            <table className="tabela">
              <thead>
                <tr>
                  <th>Jogador</th>
                  <th>Plano</th>
                  <th>Assinatura</th>
                </tr>
              </thead>
              <tbody>
                {vinculos.map((v) => (
                  <tr key={v.assinaturaId} className={v.assinatura.status === "CANCELADO" ? "text-slate-400" : ""}>
                    <td>
                      <Link href={`/jogadores/${v.assinatura.jogador.id}`} className="link">
                        {v.assinatura.jogador.nome}
                      </Link>
                    </td>
                    <td>
                      {v.assinatura.plano.nome}
                      {v.assinatura.plano.grupoFechado && <span className="text-xs text-slate-500"> · grupo fechado</span>}
                    </td>
                    <td>
                      <SeloStatus status={v.assinatura.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="cartao overflow-x-auto">
          <div className="flex items-center justify-between px-4 pt-4 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">Últimos lançamentos</h2>
            <Link href="/sessoes" className="text-xs link">
              Ver todas
            </Link>
          </div>
          {mesa.sessoes.length === 0 ? (
            <Vazio>Nenhuma sessão registrada.</Vazio>
          ) : (
            <table className="tabela">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Mestre</th>
                  <th className="num">Valor</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {mesa.sessoes.map((s) => (
                  <tr key={s.id}>
                    <td>
                      {dataDoLancamento(s)} <DescricaoSessao sessao={{ ...s, mesa: null }} semNome />
                      <Faltas nomes={faltas.de({ ...s, mesaId: mesa.id })} />
                    </td>
                    <td>{s.mestre.nome}</td>
                    <td className="num">{formatarMoeda(s.valorCentavos)}</td>
                    <td>
                      <SeloSessao pagoEm={s.pagoEm} valorCentavos={s.valorCentavos} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </>
  );
}
