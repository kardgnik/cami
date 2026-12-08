import { BotaoConfirmar, BotaoEnviar } from "@/components/botao-confirmar";
import { BotaoPagar } from "@/components/botao-pagar";
import { LinkDoPerfil as Link } from "@/components/link-do-perfil";
import { SeletorMes } from "@/components/seletor-mes";
import { Cabecalho, Indicador, Selo, SeloAtivo, Vazio } from "@/components/ui";
import { exigirPainel } from "@/lib/dal";
import { intervaloDoMes, lerMes, mesDeReferencia, nomeDoMes, rotuloMes } from "@/lib/datas";
import { prisma } from "@/lib/db";
import { formatarMoeda } from "@/lib/format";
import { dadosPix } from "@/lib/pix-qr";
import { alternarMembro, desfazerPagamentoSalario, pagarSalario } from "./actions";

export const metadata = { title: "Equipe · Gestão de Mesas" };

export default async function Page(props: PageProps<"/equipe">) {
  const { perfil, ehGerente } = await exigirPainel();
  const sp = await props.searchParams;
  // até o dia 5 abre no mês anterior, como as outras telas de pagamento
  const mes = lerMes(typeof sp.mes === "string" ? sp.mes : "") ?? mesDeReferencia();
  const [membros, pagamentos] = await Promise.all([
    prisma.membroEquipe.findMany({ orderBy: [{ ativo: "desc" }, { nome: "asc" }] }),
    prisma.pagamentoSalario.findMany({ where: { mes: intervaloDoMes(mes).inicio } }),
  ]);
  const pagoPor = new Map(pagamentos.map((p) => [p.membroId, p]));
  const ativos = membros.filter((m) => m.ativo);
  const totalMensal = ativos.reduce((t, m) => t + m.salarioCentavos, 0);
  const pago = pagamentos.reduce((t, p) => t + p.valorCentavos, 0);
  // a pagar: quem está ativo e ainda não recebeu o salário deste mês
  const aPagar = ativos.filter((m) => !pagoPor.has(m.id));
  const totalAPagar = aPagar.reduce((t, m) => t + m.salarioCentavos, 0);
  const pix = new Map(
    await Promise.all(
      aPagar.map(
        async (m) =>
          [
            m.id,
            await dadosPix({ chavePix: m.chavePix, valorCentavos: m.salarioCentavos, nome: m.nome, descricao: "Salario" }),
          ] as const,
      ),
    ),
  );

  return (
    <>
      <Cabecalho
        titulo="Equipe"
        descricao="Salários mensais fixos da equipe. Quem está ativo entra como custo na visão geral. Os mestres não entram aqui: recebem por sessão."
        acoes={
          ehGerente && (
            <Link perfil={perfil} href="/equipe/novo" className="btn-primario">
              + Nova pessoa
            </Link>
          )
        }
      />

      <div className="mb-4">
        <SeletorMes caminho="/equipe" mes={mes} />
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Indicador rotulo="Salários / mês" valor={formatarMoeda(totalMensal)}>
          {ativos.length} pessoa{ativos.length === 1 ? "" : "s"} ativa{ativos.length === 1 ? "" : "s"}
        </Indicador>
        <Indicador rotulo={`Pago em ${nomeDoMes(mes)}`} valor={formatarMoeda(pago)} destaque={pago > 0 ? "verde" : undefined}>
          {pagamentos.length} salário{pagamentos.length === 1 ? "" : "s"}
        </Indicador>
        <Indicador
          rotulo={`A pagar em ${nomeDoMes(mes)}`}
          valor={formatarMoeda(totalAPagar)}
          destaque={totalAPagar > 0 ? "ambar" : undefined}
        >
          {aPagar.length === 0 ? "Tudo pago" : `${aPagar.length} pessoa${aPagar.length === 1 ? "" : "s"}`}
        </Indicador>
      </div>

      <div className="cartao overflow-x-auto">
        {membros.length === 0 ? (
          <Vazio>
            {ehGerente ? (
              <>
                Ninguém cadastrado na equipe ainda.{" "}
                <Link perfil={perfil} href="/equipe/novo" className="link">
                  Cadastre o primeiro salário
                </Link>
                .
              </>
            ) : (
              "Ninguém cadastrado na equipe ainda."
            )}
          </Vazio>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Nome</th>
                <th className="hidden md:table-cell">Função</th>
                <th className="num">Salário/mês</th>
                <th>
                  <span className="first-letter:uppercase">{nomeDoMes(mes)}</span>
                </th>
                <th className="text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {membros.map((m) => {
                const pagamento = pagoPor.get(m.id);
                const dadosDoPix = pix.get(m.id);
                return (
                  <tr key={m.id} className={m.ativo ? "" : "text-slate-400"}>
                    <td className="font-medium">
                      <Link perfil={perfil} href={`/equipe/${m.id}`} className="link">
                        {m.nome}
                      </Link>
                      {!m.ativo && (
                        <span className="ml-2">
                          <SeloAtivo ativo={false} />
                        </span>
                      )}
                      {m.observacoes && <span className="block text-xs font-normal text-slate-500">{m.observacoes}</span>}
                    </td>
                    <td className="hidden md:table-cell">{m.funcao ?? "—"}</td>
                    <td className="num">{formatarMoeda(m.salarioCentavos)}</td>
                    <td>
                      {pagamento ? (
                        <>
                          <Selo cor="verde">
                            Pago em {pagamento.pagoEm.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                          </Selo>
                          {pagamento.valorCentavos !== m.salarioCentavos && (
                            <span className="block text-xs text-slate-500">{formatarMoeda(pagamento.valorCentavos)} pagos</span>
                          )}
                        </>
                      ) : m.ativo ? (
                        <Selo cor="amarelo">A pagar</Selo>
                      ) : (
                        <span className="text-xs">—</span>
                      )}
                    </td>
                    <td>
                      <div className="flex justify-end gap-2">
                        {dadosDoPix && (
                          <BotaoPagar
                            nome={m.nome}
                            valorCentavos={m.salarioCentavos}
                            referencia={`Salário de ${rotuloMes(mes)}`}
                            pix={dadosDoPix}
                            acao={pagarSalario.bind(null, m.id, mes, m.salarioCentavos)}
                          />
                        )}
                        {pagamento && (
                          <form action={desfazerPagamentoSalario.bind(null, m.id, mes)}>
                            <BotaoConfirmar
                              className="btn-secundario whitespace-nowrap"
                              confirmacao={`Desfazer o pagamento do salário de ${m.nome} em ${rotuloMes(mes)}? Ele volta a aparecer como a pagar.`}
                            >
                              Desfazer
                            </BotaoConfirmar>
                          </form>
                        )}
                        {ehGerente && (
                          <>
                            <Link perfil={perfil} href={`/equipe/${m.id}`} className="btn-secundario">
                              Editar
                            </Link>
                            <form action={alternarMembro.bind(null, m.id)}>
                              {m.ativo ? (
                                <BotaoConfirmar
                                  className="btn-secundario"
                                  confirmacao={`Desativar ${m.nome}? O salário deixa de contar no custo mensal e de aparecer como a pagar.`}
                                >
                                  Desativar
                                </BotaoConfirmar>
                              ) : (
                                <BotaoEnviar className="btn-secundario" pendente="...">
                                  Ativar
                                </BotaoEnviar>
                              )}
                            </form>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 font-semibold">
                <td>Total por mês</td>
                <td className="hidden md:table-cell"></td>
                <td className="num text-red-700">{formatarMoeda(totalMensal)}</td>
                <td colSpan={2} className="text-sm">
                  <span className="text-emerald-700">{formatarMoeda(pago)} pago</span>
                  {totalAPagar > 0 && <span className="text-amber-700"> · {formatarMoeda(totalAPagar)} a pagar</span>}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </>
  );
}
