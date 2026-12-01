import { BotaoConfirmar, BotaoEnviar } from "@/components/botao-confirmar";
import { BotaoPagar } from "@/components/botao-pagar";
import { LinkDoPerfil as Link } from "@/components/link-do-perfil";
import { Cabecalho, SeloAtivo, Vazio } from "@/components/ui";
import { intervaloDoMes, mesDeReferencia, nomeDoMes } from "@/lib/datas";
import { exigirPainel } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { formatarMoeda } from "@/lib/format";
import { dadosPix } from "@/lib/pix-qr";
import { pagarSessoes } from "../sessoes/actions";
import { alternarMestre } from "./actions";

export const metadata = { title: "Mestres · Gestão de Mesas" };

export default async function Page() {
  const { perfil, ehGerente } = await exigirPainel();
  const mes = mesDeReferencia();
  const { inicio, fim } = intervaloDoMes(mes);
  const [mestres, mesasAtivas, mesasComoSegundo, sessoesMes, aReceber] = await Promise.all([
    prisma.mestre.findMany({
      orderBy: [{ ativo: "desc" }, { nome: "asc" }],
      select: { id: true, nome: true, usuario: true, telefone: true, chavePix: true, ativo: true },
    }),
    prisma.mesa.groupBy({ by: ["mestreId"], where: { ativo: true, mestreId: { not: null } }, _count: true }),
    prisma.mesa.groupBy({ by: ["mestre2Id"], where: { ativo: true, mestre2Id: { not: null } }, _count: true }),
    prisma.sessao.groupBy({
      by: ["mestreId"],
      where: { data: { gte: inicio, lt: fim }, tipo: { not: "MENSALIDADE" } },
      _count: true,
    }),
    prisma.sessao.findMany({
      where: { pagoEm: null, valorCentavos: { gt: 0 } },
      select: { id: true, mestreId: true, valorCentavos: true },
    }),
  ]);
  // mesas em que é o principal + mesas em que é o segundo mestre
  const mesas = new Map(mesasAtivas.map((g) => [g.mestreId, g._count]));
  for (const g of mesasComoSegundo) mesas.set(g.mestre2Id, (mesas.get(g.mestre2Id) ?? 0) + g._count);
  const sessoes = new Map(sessoesMes.map((g) => [g.mestreId, g._count]));
  // tudo o que falta pagar, de qualquer mês, e os lançamentos que formam esse valor
  const pendente = new Map<number, { total: number; ids: number[] }>();
  for (const s of aReceber) {
    const p = pendente.get(s.mestreId) ?? { total: 0, ids: [] };
    p.total += s.valorCentavos;
    p.ids.push(s.id);
    pendente.set(s.mestreId, p);
  }
  // linha de total no fim da tabela: tudo o que falta pagar aos mestres
  const totalAReceber = aReceber.reduce((t, s) => t + s.valorCentavos, 0);
  const pix = new Map(
    await Promise.all(
      mestres
        .filter((m) => pendente.has(m.id))
        .map(async (m) => {
          const valorCentavos = pendente.get(m.id)!.total;
          return [m.id, await dadosPix({ chavePix: m.chavePix, valorCentavos, nome: m.nome, descricao: "Mesas" })] as const;
        }),
    ),
  );

  return (
    <>
      <Cabecalho
        titulo="Mestres"
        descricao="Quem conduz as mesas. Cada mestre acessa o próprio painel para registrar sessões."
        acoes={
          ehGerente && (
            <Link perfil={perfil} href="/mestres/novo" className="btn-primario">
              + Novo mestre
            </Link>
          )
        }
      />
      <div className="cartao overflow-x-auto">
        {mestres.length === 0 ? (
          <Vazio>
            Nenhum mestre ainda.{" "}
            <Link perfil={perfil} href="/mestres/novo" className="link">
              Cadastre o primeiro
            </Link>
            .
          </Vazio>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Mestre</th>
                <th>Telefone</th>
                <th className="num">Mesas ativas</th>
                <th className="num">Sessões em {nomeDoMes(mes)}</th>
                <th className="num">A receber</th>
                <th>Status</th>
                <th className="text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {mestres.map((m) => {
                const valorPendente = pendente.get(m.id)?.total ?? 0;
                const dadosDoPix = pix.get(m.id);
                return (
                  <tr key={m.id} className={m.ativo ? "" : "text-slate-400"}>
                    <td>
                      <Link perfil={perfil} href={`/mestres/${m.id}`} className="link">
                        {m.nome}
                      </Link>
                      <p className="text-xs text-slate-500">usuário: {m.usuario}</p>
                    </td>
                    <td>{m.telefone ?? "—"}</td>
                    <td className="num">
                      <Link perfil={perfil} href={`/mesas?mestreId=${m.id}`} className="link">
                        {mesas.get(m.id) ?? 0}
                      </Link>
                    </td>
                    <td className="num">{sessoes.get(m.id) ?? 0}</td>
                    <td className={`num ${valorPendente > 0 ? "font-semibold text-amber-700" : ""}`}>
                      {valorPendente > 0 ? (
                        <Link perfil={perfil} href={`/sessoes?mestreId=${m.id}&status=a-receber`} className="hover:underline">
                          {formatarMoeda(valorPendente)}
                        </Link>
                      ) : (
                        formatarMoeda(0)
                      )}
                    </td>
                    <td>
                      <SeloAtivo ativo={m.ativo} />
                    </td>
                    <td>
                      <div className="flex justify-end gap-2">
                        {valorPendente > 0 && dadosDoPix && (
                          <BotaoPagar
                            nome={m.nome}
                            valorCentavos={valorPendente}
                            referencia="Tudo o que está a receber, de todos os meses"
                            pix={dadosDoPix}
                            acao={pagarSessoes.bind(null, m.id, pendente.get(m.id)!.ids)}
                          />
                        )}
                        {ehGerente && (
                          <>
                            <Link perfil={perfil} href={`/mestres/${m.id}`} className="btn-secundario">
                              Editar
                            </Link>
                            <form action={alternarMestre.bind(null, m.id)}>
                              {m.ativo ? (
                                <BotaoConfirmar
                                  className="btn-secundario"
                                  confirmacao={`Desativar ${m.nome}? O mestre perde o acesso ao painel imediatamente.`}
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
                <td colSpan={4}>Total a receber</td>
                <td className={`num ${totalAReceber > 0 ? "text-amber-700" : ""}`}>{formatarMoeda(totalAReceber)}</td>
                <td colSpan={2}></td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        &ldquo;A receber&rdquo; soma todas as sessões ainda não pagas, de qualquer mês.
      </p>
    </>
  );
}
