import type { ReactNode } from "react";
import { LinkDoPerfil as Link } from "@/components/link-do-perfil";
import { Cabecalho, Indicador, Vazio } from "@/components/ui";
import { financeiroDaAssinatura, somar } from "@/lib/assinaturas";
import { exigirPainel } from "@/lib/dal";
import { hojeISO, intervaloDoMes, mesDeReferencia, nomeDoMes, rotuloMes } from "@/lib/datas";
import { prisma } from "@/lib/db";
import { type ResultadoLiquido, custoMensalPrevistoDaMesa, custoPrevistoComMestres } from "@/lib/finance";
import { descreverTaxa, formatarData, formatarMoeda, formatarPercentual } from "@/lib/format";
import { mestresDaMesa, situacaoDasMesas } from "@/lib/mesas";
import { mensalidadesDoMes } from "@/lib/sessoes";
import { ehPix } from "@/lib/vencimento";

export const metadata = { title: "Visão geral · Gestão de Mesas" };

type Grupo = { nome: string; detalhe?: string; quantidade: number; total: ResultadoLiquido };

function agrupar<T>(itens: T[], chave: (t: T) => string, mensal: (t: T) => ResultadoLiquido, detalhe?: (t: T) => string) {
  const mapa = new Map<string, T[]>();
  for (const i of itens) {
    const k = chave(i);
    mapa.set(k, [...(mapa.get(k) ?? []), i]);
  }
  return [...mapa.entries()]
    .map(([nome, grupo]): Grupo => ({
      nome,
      detalhe: detalhe?.(grupo[0]),
      quantidade: grupo.length,
      total: somar(grupo.map(mensal)),
    }))
    .sort((a, b) => b.total.bruto - a.total.bruto);
}

export default async function Page() {
  const { perfil, ehGerente } = await exigirPainel();
  // até o dia 5, a visão geral ainda mostra o mês anterior (fechamento dos pagamentos)
  const mes = mesDeReferencia();
  const { inicio, fim } = intervaloDoMes(mes);

  const [assinaturasAtivas, jogadoresAtivos, jogadoresInadimplentes, mesasDoBanco, situacao, lancamentosMes, aPagar, mestres, mensalidades, equipe, salariosPagos, semVencimento] =
    await Promise.all([
      prisma.assinatura.findMany({
        where: { status: "ATIVO" },
        include: { plano: true, plataforma: true, metodoPagamento: true, jogador: { select: { nome: true } } },
      }),
      prisma.jogador.count({ where: { assinaturas: { some: { status: "ATIVO" } } } }),
      prisma.jogador.count({ where: { assinaturas: { some: { status: "INADIMPLENTE" } } } }),
      prisma.mesa.findMany({ where: { ativo: true }, include: { tipoMesa: true } }),
      situacaoDasMesas(),
      prisma.sessao.groupBy({
        by: ["mestreId", "tipo"],
        where: { data: { gte: inicio, lt: fim } },
        _count: true,
        _sum: { valorCentavos: true },
      }),
      prisma.sessao.groupBy({ by: ["mestreId"], where: { pagoEm: null }, _sum: { valorCentavos: true } }),
      prisma.mestre.findMany({ select: { id: true, nome: true, ativo: true }, orderBy: { nome: "asc" } }),
      mensalidadesDoMes(mes),
      prisma.membroEquipe.findMany({ where: { ativo: true }, select: { id: true, salarioCentavos: true } }),
      prisma.pagamentoSalario.findMany({ where: { mes: inicio }, select: { membroId: true } }),
      // ativas e inadimplentes: as duas são cobradas
      prisma.assinatura.findMany({
        where: { status: { not: "CANCELADO" }, vencimento: null },
        select: { id: true, jogadorId: true, jogador: { select: { nome: true } }, metodoPagamento: { select: { nome: true } } },
        orderBy: { jogador: { nome: "asc" } },
      }),
    ]);
  // custo previsto: por sessão × sessões/mês ou, nas mesas pagas por aluno, alunos × valor por aluno
  const mesasAtivas = mesasDoBanco.map((m) => {
    const { ocupacao, fechada } = situacao.de(m.id);
    // custo de cada mestre da mesa; com dois mestres, cada um recebe o valor cheio
    const custoPorMestre = custoMensalPrevistoDaMesa(m, m.tipoMesa, ocupacao);
    const mestres = mestresDaMesa(m);
    return { ...m, ocupacao, fechada, mestres, custoPorMestre, custo: custoPrevistoComMestres(custoPorMestre, mestres.length) };
  });
  const mensalidadesALancar = mensalidades.filter((m) => !m.lancada && m.alunos > 0);

  // ---------- Entrada ----------
  const linhas = assinaturasAtivas.map((a) => ({ ...a, fin: financeiroDaAssinatura(a) }));
  const entrada = somar(linhas.map((l) => l.fin.mensal));
  const prejuizo = linhas.filter((l) => l.fin.porCobranca.liquido <= 0);
  // cobrança por Pix precisa da data de vencimento
  const pixSemVencimento = semVencimento.filter((a) => ehPix(a.metodoPagamento.nome));

  // Promoções que acabam nos próximos 30 dias: quanto o líquido mensal sobe quando acabarem.
  const hoje = hojeISO();
  const daqui30 = new Date(`${hoje}T00:00:00Z`);
  daqui30.setUTCDate(daqui30.getUTCDate() + 30);
  const promocoesAcabando = linhas
    .filter((l) => l.promocaoAte && l.valorPromocionalCentavos !== null)
    .filter((l) => {
      const fim = l.promocaoAte!.toISOString().slice(0, 10);
      return fim >= hoje && fim <= daqui30.toISOString().slice(0, 10);
    })
    .map((l) => {
      const diaSeguinte = new Date(l.promocaoAte!);
      diaSeguinte.setUTCDate(diaSeguinte.getUTCDate() + 1);
      const depois = financeiroDaAssinatura(l, diaSeguinte.toISOString().slice(0, 10)).mensal.liquido;
      return { id: l.id, jogadorId: l.jogadorId, nome: l.jogador.nome, fim: l.promocaoAte!, aumento: depois - l.fin.mensal.liquido };
    })
    .sort((a, b) => a.fim.getTime() - b.fim.getTime());

  // ---------- Saída ----------
  const mesasComMestre = mesasAtivas.filter((m) => m.mestres.length > 0);
  const mesasSemMestre = mesasAtivas.length - mesasComMestre.length;
  const custoPrevisto = mesasComMestre.reduce((t, m) => t + m.custo, 0);
  // salários fixos da equipe (só quem está ativo)
  const custoEquipe = equipe.reduce((t, m) => t + m.salarioCentavos, 0);
  const pagosNoMes = new Set(salariosPagos.map((p) => p.membroId));
  const salariosAPagar = equipe.filter((m) => !pagosNoMes.has(m.id)).reduce((t, m) => t + m.salarioCentavos, 0);
  const resultado = entrada.liquido - custoPrevisto - custoEquipe;

  // sessões do mês por mestre: a mensalidade entra no valor, mas não na contagem de sessões
  const sessoesPorMestre = new Map<number, { sessoes: number; valor: number }>();
  for (const g of lancamentosMes) {
    const m = sessoesPorMestre.get(g.mestreId) ?? { sessoes: 0, valor: 0 };
    if (g.tipo !== "MENSALIDADE") m.sessoes += g._count;
    m.valor += g._sum.valorCentavos ?? 0;
    sessoesPorMestre.set(g.mestreId, m);
  }
  const aPagarPorMestre = new Map(aPagar.map((s) => [s.mestreId, s._sum.valorCentavos ?? 0]));
  const qtdSessoesMes = [...sessoesPorMestre.values()].reduce((t, s) => t + s.sessoes, 0);
  const valorSessoesMes = [...sessoesPorMestre.values()].reduce((t, s) => t + s.valor, 0);
  const totalAPagar = aPagar.reduce((t, s) => t + (s._sum.valorCentavos ?? 0), 0);

  const porMestre = mestres
    .map((m) => {
      const mesas = mesasComMestre.filter((x) => x.mestres.includes(m.id));
      const s = sessoesPorMestre.get(m.id);
      return {
        id: m.id,
        nome: m.ativo ? m.nome : `${m.nome} (inativo)`,
        mesas: mesas.length,
        custoPrevisto: mesas.reduce((t, x) => t + x.custoPorMestre, 0),
        sessoes: s?.sessoes ?? 0,
        valorMes: s?.valor ?? 0,
        aPagar: aPagarPorMestre.get(m.id) ?? 0,
      };
    })
    .filter((m) => m.mesas || m.sessoes || m.aPagar)
    .sort((a, b) => b.custoPrevisto - a.custoPrevisto || a.nome.localeCompare(b.nome, "pt-BR"));

  const tipos = new Map<string, { nome: string; mesas: number; ocupadas: number; vagas: number; custo: number }>();
  for (const m of mesasAtivas) {
    const t = tipos.get(m.tipoMesa.nome) ?? { nome: m.tipoMesa.nome, mesas: 0, ocupadas: 0, vagas: 0, custo: 0 };
    t.mesas += 1;
    t.ocupadas += m.ocupacao;
    t.vagas += m.capacidade;
    t.custo += m.custo;
    tipos.set(t.nome, t);
  }
  const porTipo = [...tipos.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  const porPlataforma = agrupar(linhas, (l) => l.plataforma.nome, (l) => l.fin.mensal, (l) => descreverTaxa(l.plataforma));
  const porPlano = agrupar(linhas, (l) => l.plano.nome, (l) => l.fin.mensal);
  const porMetodo = agrupar(linhas, (l) => l.metodoPagamento.nome, (l) => l.fin.mensal, (l) => descreverTaxa(l.metodoPagamento));

  const vazio = linhas.length === 0 && mesasAtivas.length === 0 && porMestre.length === 0;

  return (
    <>
      <Cabecalho
        titulo="Visão geral"
        descricao="Entrada (assinaturas ativas, já sem taxas) e saída (pagamento dos mestres e salários da equipe), em valores mensais. Planos trimestrais, semestrais e anuais são divididos por mês."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Indicador rotulo="Receita líquida / mês" valor={formatarMoeda(entrada.liquido)} destaque="verde">
          Bruto {formatarMoeda(entrada.bruto)}{" "}
          <span className="font-semibold text-red-700">− taxas {formatarMoeda(entrada.totalTaxas)}</span>
        </Indicador>
        <Indicador rotulo="Custo previsto com mestres / mês" valor={`− ${formatarMoeda(custoPrevisto)}`}>
          {mesasComMestre.length} mesa{mesasComMestre.length === 1 ? "" : "s"} com mestre
        </Indicador>
        <Indicador rotulo="Salários da equipe / mês" valor={`− ${formatarMoeda(custoEquipe)}`}>
          <Link perfil={perfil} href={`/equipe?mes=${mes}`} className="hover:underline">
            {equipe.length === 0 ? (
              ehGerente ? (
                "Cadastrar salários da equipe"
              ) : (
                "Nenhum salário cadastrado"
              )
            ) : (
              <>
                {equipe.length} pessoa{equipe.length === 1 ? "" : "s"} na equipe
                {salariosAPagar > 0 ? (
                  <span className="text-amber-700">
                    {" "}
                    · {formatarMoeda(salariosAPagar)} a pagar em {nomeDoMes(mes)}
                  </span>
                ) : (
                  <span className="text-emerald-700"> · {nomeDoMes(mes)} pago</span>
                )}
              </>
            )}
          </Link>
        </Indicador>
        <Indicador
          rotulo="Resultado previsto / mês"
          valor={formatarMoeda(resultado)}
          destaque={resultado >= 0 ? "verde" : "vermelho"}
        >
          Receita líquida − mestres − equipe
        </Indicador>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Indicador rotulo={`Lançado em ${rotuloMes(mes)}`} valor={formatarMoeda(valorSessoesMes)}>
          {qtdSessoesMes} sess{qtdSessoesMes === 1 ? "ão registrada" : "ões registradas"}
          {mensalidades.some((m) => m.lancada) && " + mensalidades"}
        </Indicador>
        <Indicador rotulo="A pagar aos mestres" valor={formatarMoeda(totalAPagar)} destaque={totalAPagar > 0 ? "ambar" : undefined}>
          <Link perfil={perfil} href="/sessoes?status=a-receber" className="hover:underline">
            Ver o que falta pagar
          </Link>
        </Indicador>
        <Indicador rotulo="Mesas ativas" valor={String(mesasAtivas.length)}>
          {ehGerente && mesasSemMestre > 0 ? (
            <Link perfil={perfil} href="/mesas" className="text-amber-700 hover:underline">
              {mesasSemMestre} sem mestre
            </Link>
          ) : ehGerente ? (
            <Link perfil={perfil} href="/mesas" className="hover:underline">
              Ver mesas
            </Link>
          ) : null}
        </Indicador>
        <Indicador rotulo="Jogadores ativos" valor={String(jogadoresAtivos)}>
          {ehGerente && jogadoresInadimplentes > 0 ? (
            <Link perfil={perfil} href="/jogadores?status=INADIMPLENTE" className="text-amber-700 hover:underline">
              {jogadoresInadimplentes} com assinatura inadimplente
            </Link>
          ) : (
            `${linhas.length} assinatura${linhas.length === 1 ? "" : "s"} ativa${linhas.length === 1 ? "" : "s"}`
          )}
        </Indicador>
      </div>

      {/* avisos: só no painel do gerente */}
      {ehGerente && mensalidadesALancar.length > 0 && (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {mensalidadesALancar.length === 1
            ? "Há 1 mensalidade por aluno"
            : `Há ${mensalidadesALancar.length} mensalidades por aluno`}{" "}
          de {rotuloMes(mes)} ainda não lançada{mensalidadesALancar.length === 1 ? "" : "s"} (
          {formatarMoeda(mensalidadesALancar.reduce((t, m) => t + m.valorCentavos, 0))}).{" "}
          <Link perfil={perfil} href="/sessoes" className="link">
            Lançar em Sessões e pagamentos
          </Link>
          .
        </div>
      )}

      {ehGerente && promocoesAcabando.length > 0 && (
        <div className="mt-4 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
          <p>
            {promocoesAcabando.length === 1
              ? "1 promoção termina nos próximos 30 dias"
              : `${promocoesAcabando.length} promoções terminam nos próximos 30 dias`}
            : a receita líquida sobe{" "}
            <strong>{formatarMoeda(promocoesAcabando.reduce((t, p) => t + p.aumento, 0))}/mês</strong> quando acabarem. O
            valor muda sozinho, não é preciso editar nada.
          </p>
          <ul className="mt-1 text-xs">
            {promocoesAcabando.slice(0, 8).map((p) => (
              <li key={p.id}>
                <Link perfil={perfil} href={`/jogadores/${p.jogadorId}`} className="link">
                  {p.nome}
                </Link>{" "}
                · até {formatarData(p.fim)} · +{formatarMoeda(p.aumento)}/mês
              </li>
            ))}
          </ul>
        </div>
      )}

      {ehGerente && pixSemVencimento.length > 0 && (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {pixSemVencimento.length === 1
            ? "1 assinatura por Pix está sem data de vencimento"
            : `${pixSemVencimento.length} assinaturas por Pix estão sem data de vencimento`}
          :{" "}
          {pixSemVencimento.slice(0, 8).map((l, i) => (
            <span key={l.id}>
              {i > 0 && ", "}
              <Link perfil={perfil} href={`/jogadores/${l.jogadorId}/assinaturas/${l.id}`} className="link">
                {l.jogador.nome}
              </Link>
            </span>
          ))}
          {pixSemVencimento.length > 8 ? "..." : "."}{" "}
          <Link perfil={perfil} href="/jogadores/importar-vencimentos" className="link">
            Importar de uma planilha
          </Link>
          .
        </div>
      )}

      {ehGerente && prejuizo.length > 0 && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {prejuizo.length} assinatura{prejuizo.length === 1 ? " tem" : "s têm"} valor líquido zero ou negativo (as taxas
          superam o valor do plano): {prejuizo.slice(0, 5).map((p) => p.jogador.nome).join(", ")}
          {prejuizo.length > 5 ? "..." : ""}.
        </div>
      )}

      {vazio ? (
        <div className="cartao mt-6">
          <Vazio>
            Nada por aqui ainda. Para começar, cadastre{" "}
            <Link perfil={perfil} href="/planos/novo" className="link">
              planos
            </Link>
            ,{" "}
            <Link perfil={perfil} href="/mestres/novo" className="link">
              mestres
            </Link>{" "}
            e{" "}
            <Link perfil={perfil} href="/mesas/novo" className="link">
              mesas
            </Link>
            , depois{" "}
            <Link perfil={perfil} href="/jogadores/novo" className="link">
              jogadores
            </Link>{" "}
            com suas assinaturas.
          </Vazio>
        </div>
      ) : (
        <div className="mt-6 grid gap-6">
          {porMestre.length > 0 && (
            <Secao titulo="Saída · por mestre">
              <table className="tabela">
                <thead>
                  <tr>
                    <th>Mestre</th>
                    <th className="num hidden sm:table-cell">Mesas</th>
                    <th className="num">
                      <span className="sm:hidden">Previsto</span>
                      <span className="hidden sm:inline">Custo previsto/mês</span>
                    </th>
                    <th className="num hidden md:table-cell">Sessões em {nomeDoMes(mes)}</th>
                    <th className="num hidden sm:table-cell">Lançado em {nomeDoMes(mes)}</th>
                    <th className="num">A pagar</th>
                  </tr>
                </thead>
                <tbody>
                  {porMestre.map((m) => (
                    <tr key={m.id}>
                      <td className="font-medium">
                        <Link perfil={perfil} href={`/mestres/${m.id}`} className="link">
                          {m.nome}
                        </Link>
                      </td>
                      <td className="num hidden sm:table-cell">{m.mesas}</td>
                      <td className="num">{formatarMoeda(m.custoPrevisto)}</td>
                      <td className="num hidden md:table-cell">{m.sessoes}</td>
                      <td className="num hidden sm:table-cell">{formatarMoeda(m.valorMes)}</td>
                      <td className={`num font-semibold ${m.aPagar > 0 ? "text-amber-700" : "text-slate-400"}`}>
                        {formatarMoeda(m.aPagar)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Secao>
          )}

          {porTipo.length > 0 && (
            <Secao titulo="Saída · por tipo de mesa">
              <table className="tabela">
                <thead>
                  <tr>
                    <th>Tipo</th>
                    <th className="num">Mesas ativas</th>
                    <th className="num">Vagas ocupadas</th>
                    <th className="num">
                      <span className="sm:hidden">Previsto</span>
                      <span className="hidden sm:inline">Custo previsto/mês</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {porTipo.map((t) => (
                    <tr key={t.nome}>
                      <td className="font-medium">{t.nome}</td>
                      <td className="num">{t.mesas}</td>
                      <td className="num">
                        {t.ocupadas}/{t.vagas}
                      </td>
                      <td className="num">{formatarMoeda(t.custo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Secao>
          )}

          {linhas.length > 0 && (
            <>
              <TabelaGrupo
                titulo="Entrada · por plataforma"
                grupos={porPlataforma}
                comTaxa
                campoTaxa="taxaPlataforma"
                rotuloTaxa="Taxa plataforma/mês"
              />
              <TabelaGrupo titulo="Entrada · por plano" grupos={porPlano} />
              <TabelaGrupo
                titulo="Entrada · por método de pagamento"
                grupos={porMetodo}
                comTaxa
                campoTaxa="taxaMetodo"
                rotuloTaxa="Taxa método/mês"
              />
            </>
          )}
        </div>
      )}
    </>
  );
}

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="cartao overflow-x-auto">
      <h2 className="px-4 pt-4 pb-3 text-sm font-semibold text-slate-900">{titulo}</h2>
      {children}
    </section>
  );
}

function TabelaGrupo({
  titulo,
  grupos,
  comTaxa,
  campoTaxa = "totalTaxas",
  rotuloTaxa = "Taxas/mês",
}: {
  titulo: string;
  grupos: Grupo[];
  comTaxa?: boolean;
  campoTaxa?: "totalTaxas" | "taxaPlataforma" | "taxaMetodo";
  rotuloTaxa?: string;
}) {
  const total = grupos.reduce(
    (t, g) => ({
      quantidade: t.quantidade + g.quantidade,
      bruto: t.bruto + g.total.bruto,
      taxa: t.taxa + g.total[campoTaxa],
      todasAsTaxas: t.todasAsTaxas + g.total.totalTaxas,
      liquido: t.liquido + g.total.liquido,
    }),
    { quantidade: 0, bruto: 0, taxa: 0, todasAsTaxas: 0, liquido: 0 },
  );
  const parteDoBruto = (v: number) => formatarPercentual(total.bruto > 0 ? Math.round((v / total.bruto) * 10_000) : 0);
  // a coluna mostra só a taxa da plataforma (ou só a do método); o líquido desconta as duas
  const colunaParcial = campoTaxa !== "totalTaxas";
  const colunas = comTaxa ? 6 : 5;
  return (
    <Secao titulo={titulo}>
      <table className="tabela">
        <thead>
          <tr>
            <th>Nome</th>
            {comTaxa && <th className="hidden md:table-cell">Taxa</th>}
            <th className="num">Ativas</th>
            <th className="num hidden sm:table-cell">Bruto/mês</th>
            <th className="num">
              <span className="sm:hidden">Taxa/mês</span>
              <span className="hidden sm:inline">{rotuloTaxa}</span>
            </th>
            <th className="num">Líquido/mês</th>
          </tr>
        </thead>
        <tbody>
          {grupos.map((g) => (
            <tr key={g.nome}>
              <td className="font-medium">{g.nome}</td>
              {comTaxa && <td className="hidden text-slate-500 md:table-cell">{g.detalhe}</td>}
              <td className="num">{g.quantidade}</td>
              <td className="num hidden sm:table-cell">{formatarMoeda(g.total.bruto)}</td>
              <td className="num text-slate-500">− {formatarMoeda(g.total[campoTaxa])}</td>
              <td className="num font-semibold text-emerald-700">{formatarMoeda(g.total.liquido)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          {/* soma da tabela; o que se perde em taxas fica em vermelho */}
          <tr className="border-t-2 border-slate-200 font-semibold">
            <td>Total</td>
            {comTaxa && <td className="hidden md:table-cell"></td>}
            <td className="num">{total.quantidade}</td>
            <td className="num hidden sm:table-cell">{formatarMoeda(total.bruto)}</td>
            <td className="num text-red-700" title="Valor perdido em taxas por mês">
              − {formatarMoeda(total.taxa)}
              {!colunaParcial && <span className="block text-xs font-normal">{parteDoBruto(total.taxa)} do bruto</span>}
            </td>
            <td className="num text-emerald-700">{formatarMoeda(total.liquido)}</td>
          </tr>
          {colunaParcial && (
            <tr>
              <td colSpan={colunas} className="text-right text-sm font-semibold text-red-700">
                Perdido em taxas (plataforma + método): − {formatarMoeda(total.todasAsTaxas)}/mês ·{" "}
                {parteDoBruto(total.todasAsTaxas)} do bruto
              </td>
            </tr>
          )}
        </tfoot>
      </table>
    </Secao>
  );
}
