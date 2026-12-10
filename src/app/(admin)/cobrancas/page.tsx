import { BotaoConfirmar } from "@/components/botao-confirmar";
import { LinkDoPerfil as Link } from "@/components/link-do-perfil";
import { Cabecalho, Indicador, Selo, Vazio } from "@/components/ui";
import {
  agruparPorJogadorEVencimento,
  descreverPlanos,
  linkWhatsApp,
  montarMensagem,
  proximosEmAberto,
  situacaoDaCobranca,
  type EstadoCobranca,
} from "@/lib/cobrancas";
import { exigirPainel } from "@/lib/dal";
import { hojeISO, mesAtual, nomeDoMes } from "@/lib/datas";
import { prisma } from "@/lib/db";
import { MESES_POR_PERIODO, valorVigente } from "@/lib/finance";
import { formatarData, formatarMoeda } from "@/lib/format";
import { normalizarChavePix, pixCopiaECola } from "@/lib/pix";
import { descreverRecorrencia, ehPix } from "@/lib/vencimento";
import { alterarInadimplencia, desfazerCobrancaPaga, marcarCobrancasPagas, registrarCobranca } from "./actions";
import { BotaoPagarMeses } from "./botao-pagar-meses";
import type { OpcaoPagamento } from "./tipos";
import { BotaoCobrar } from "./botao-cobrar";

export const metadata = { title: "Cobranças Pix · Gestão de Mesas" };

const ESTADOS: Record<EstadoCobranca, { rotulo: string; cor: "vermelho" | "amarelo" | "verde" }> = {
  atrasado: { rotulo: "Atrasado", cor: "vermelho" },
  hoje: { rotulo: "Vence hoje", cor: "amarelo" },
  "a-cobrar": { rotulo: "A cobrar", cor: "amarelo" },
  "em-dia": { rotulo: "Em dia", cor: "verde" },
};

const FILTROS = {
  "": "Todas",
  inadimplente: "Inadimplentes",
  atrasado: "Inadimplentes e atrasadas",
  cobrar: "Vencem nos próximos dias (e hoje)",
  "em-dia": "Em dia",
} as const;

const iso = (d: Date) => d.toISOString().slice(0, 10);
const dataBR = (s: string) => formatarData(new Date(`${s}T00:00:00Z`));
function quando(dias: number) {
  if (dias === 0) return "hoje";
  const n = Math.abs(dias);
  return `${dias < 0 ? "há" : "em"} ${n} dia${n === 1 ? "" : "s"}`;
}
const dataHora = (d: Date) =>
  d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Até quantos vencimentos dá para marcar como pagos de uma vez. */
const MESES_PAGAVEIS = 12;

/**
 * Opções do "Pagou até": 1, 2, 3... vencimentos de cada assinatura da linha, com o total.
 * Ex.: "Só 05/12/2026", "2 meses, até 05/01/2027".
 */
function opcoesDePagamento(
  itens: { a: { id: number }; meses: number; proximos: { vencimento: string; valor: number }[] }[],
): OpcaoPagamento[] {
  const n = Math.min(...itens.map((i) => i.proximos.length));
  const mensal = itens.every((i) => i.meses === 1);
  return Array.from({ length: n }, (_, k) => {
    const cobertos = itens.flatMap((i) => i.proximos.slice(0, k + 1).map((p) => ({ ...p, assinaturaId: i.a.id })));
    const ate = itens[0].proximos[k].vencimento;
    const quantos = mensal ? `${k + 1} meses` : `${k + 1} vencimentos`;
    return {
      ate,
      rotulo: k === 0 ? `Só ${dataBR(ate)}` : `${quantos}, até ${dataBR(ate)}`,
      total: cobertos.reduce((t, p) => t + p.valor, 0),
      itens: cobertos.map((p) => ({ assinaturaId: p.assinaturaId, vencimento: p.vencimento })),
    };
  });
}

function texto(v: string | string[] | undefined) {
  return typeof v === "string" ? v.trim() : "";
}

export default async function Page(props: PageProps<"/cobrancas">) {
  const { perfil, ehGerente } = await exigirPainel();
  const sp = await props.searchParams;
  const filtro = (texto(sp.situacao) in FILTROS ? texto(sp.situacao) : "") as keyof typeof FILTROS;
  const busca = texto(sp.q);
  const hoje = hojeISO();

  const [assinaturas, config] = await Promise.all([
    prisma.assinatura.findMany({
      where: { status: { not: "CANCELADO" } },
      select: {
        id: true,
        status: true,
        vencimento: true,
        valorPromocionalCentavos: true,
        promocaoAte: true,
        observacoes: true,
        jogador: { select: { id: true, nome: true, telefone: true, email: true, observacoes: true } },
        plano: { select: { nome: true, valorCentavos: true, periodicidade: true } },
        metodoPagamento: { select: { nome: true } },
        cobrancas: { select: { vencimento: true, cobradoEm: true, pagoEm: true, valorCentavos: true } },
      },
    }),
    prisma.configuracao.findUnique({ where: { id: 1 } }),
  ]);
  const doPix = assinaturas.filter((a) => ehPix(a.metodoPagamento.nome));
  const semVencimento = doPix.filter((a) => !a.vencimento).sort((a, b) => a.jogador.nome.localeCompare(b.jogador.nome, "pt-BR"));
  const chave = normalizarChavePix(config?.pixChave ?? null);

  // situação de cada assinatura
  const porAssinatura = doPix
    .filter((a) => a.vencimento)
    .map((a) => {
      const meses = MESES_POR_PERIODO[a.plano.periodicidade];
      const base = iso(a.vencimento!);
      const pagas = a.cobrancas.filter((c) => c.pagoEm).sort((x, y) => y.vencimento.getTime() - x.vencimento.getTime());
      const pagosISO = pagas.map((c) => iso(c.vencimento));
      const sit = situacaoDaCobranca(base, meses, pagosISO, hoje);
      return {
        a,
        jogadorId: a.jogador.id,
        vencimento: sit.vencimento,
        sit,
        valor: valorVigente(a.plano.valorCentavos, a, sit.vencimento),
        recorrencia: descreverRecorrencia(base, meses),
        cobradoEm: a.cobrancas.find((c) => iso(c.vencimento) === sit.vencimento)?.cobradoEm ?? null,
        ultimaPaga: pagas[0] ? iso(pagas[0].vencimento) : null,
        meses,
        // para pagar vários meses de uma vez: os próximos vencimentos em aberto e o valor de cada um
        proximos: proximosEmAberto(base, meses, pagosISO, hoje, MESES_PAGAVEIS).map((vencimento) => ({
          vencimento,
          valor: valorVigente(a.plano.valorCentavos, a, vencimento),
        })),
      };
    });

  // uma linha por jogador e vencimento: duas assinaturas vencendo no mesmo dia viram uma
  // cobrança só, com o valor somado e um Pix só
  const linhas = agruparPorJogadorEVencimento(porAssinatura)
    .map((itens) => {
      const { a, sit } = itens[0];
      const valor = itens.reduce((t, i) => t + i.valor, 0);
      const planos = descreverPlanos(itens.map((i) => i.a.plano.nome));
      const pix = chave
        ? pixCopiaECola({
            chave,
            valorCentavos: valor,
            nome: config?.pixNome || "Recebedor",
            cidade: config?.pixCidade || undefined,
            descricao: "Mensalidade",
          })
        : "";
      const mensagem = montarMensagem(config?.mensagemCobranca, {
        nome: a.jogador.nome,
        plano: planos,
        valor: formatarMoeda(valor),
        vencimento: dataBR(sit.vencimento),
        pix,
      });
      // "pago até" e desfazer: o último vencimento pago entre as assinaturas da linha
      const ultimaPaga = itens.map((i) => i.ultimaPaga).filter((d): d is string => !!d).sort().at(-1) ?? null;
      const cobrados = itens.map((i) => i.cobradoEm).filter((d): d is Date => !!d);
      return {
        chave: `${a.jogador.id}|${sit.vencimento}`,
        jogador: a.jogador,
        inadimplente: itens.some((i) => i.a.status === "INADIMPLENTE"),
        idsInadimplentes: itens.filter((i) => i.a.status === "INADIMPLENTE").map((i) => i.a.id),
        itens,
        ids: itens.map((i) => i.a.id),
        sit: { ...sit, pagoAte: ultimaPaga },
        opcoesPagamento: opcoesDePagamento(itens),
        // observações do cadastro do jogador e da assinatura, embaixo do nome
        notas: [...new Set([a.jogador.observacoes, ...itens.map((i) => i.a.observacoes)].filter((n): n is string => !!n?.trim()))],
        valor,
        planos,
        recorrencia: [...new Set(itens.map((i) => i.recorrencia))].join(" / "),
        cobradoEm: cobrados.length ? new Date(Math.max(...cobrados.map((d) => d.getTime()))) : null,
        desfazer: ultimaPaga
          ? { ids: itens.filter((i) => i.ultimaPaga === ultimaPaga).map((i) => i.a.id), vencimento: ultimaPaga }
          : null,
        mensagem,
        whatsapp: linkWhatsApp(a.jogador.telefone, mensagem),
      };
    })
    // inadimplentes no topo; depois pela data de vencimento (atrasadas primeiro)
    .sort(
      (x, y) =>
        Number(y.inadimplente) - Number(x.inadimplente) ||
        x.sit.vencimento.localeCompare(y.sit.vencimento) ||
        x.jogador.nome.localeCompare(y.jogador.nome, "pt-BR"),
    );

  // indicadores sobre todas as linhas; a tabela aplica filtro e busca
  const soma = (l: typeof linhas) => l.reduce((t, x) => t + x.valor, 0);
  const assinaturasEm = (l: typeof linhas) => l.reduce((t, x) => t + x.itens.length, 0);
  // devendo: inadimplentes (status da assinatura) ou com o vencimento atual passado
  const devendo = linhas.filter((l) => l.inadimplente || l.sit.estado === "atrasado");
  const inadimplentes = linhas.filter((l) => l.inadimplente);
  const atrasadas = linhas.filter((l) => !l.inadimplente && l.sit.estado === "atrasado");
  const aCobrar = linhas.filter((l) => !l.inadimplente && (l.sit.estado === "hoje" || l.sit.estado === "a-cobrar"));
  const emDia = linhas.filter((l) => !l.inadimplente && l.sit.estado === "em-dia");
  const mes = mesAtual();
  const recebidas = doPix.flatMap((a) => a.cobrancas).filter((c) => c.pagoEm && hojeISO(c.pagoEm).slice(0, 7) === mes);
  const recebido = recebidas.reduce((t, c) => t + c.valorCentavos, 0);

  const termo = busca.toLowerCase();
  const digitos = busca.replace(/\D/g, "");
  const visiveis = linhas.filter(
    (l) =>
      (filtro === "" ||
        (filtro === "inadimplente" && l.inadimplente) ||
        (filtro === "atrasado" && (l.inadimplente || l.sit.estado === "atrasado")) ||
        (filtro === "cobrar" && !l.inadimplente && (l.sit.estado === "hoje" || l.sit.estado === "a-cobrar")) ||
        (filtro === "em-dia" && !l.inadimplente && l.sit.estado === "em-dia")) &&
      (!termo ||
        l.jogador.nome.toLowerCase().includes(termo) ||
        (digitos.length >= 4 && l.jogador.telefone.replace(/\D/g, "").includes(digitos))),
  );

  return (
    <>
      <Cabecalho
        titulo="Cobranças Pix"
        descricao="Assinaturas pagas por Pix, pela data de vencimento. Cobrar abre a mensagem com o Pix copia e cola para mandar pelo WhatsApp; Pago marca o vencimento como recebido."
        acoes={
          ehGerente && (
            <Link perfil={perfil} href="/cobrancas/configuracao" className="btn-secundario">
              Pix e mensagem
            </Link>
          )
        }
      />

      {!chave && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          A chave Pix que recebe as mensalidades ainda não foi configurada, então a mensagem de cobrança vai sem o Pix copia e
          cola.{" "}
          {ehGerente ? (
            <Link perfil={perfil} href="/cobrancas/configuracao" className="link">
              Configurar agora
            </Link>
          ) : (
            "Peça ao gerente para configurar."
          )}
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Indicador
          rotulo="Inadimplentes e atrasadas"
          valor={formatarMoeda(soma(devendo))}
          destaque={devendo.length ? "vermelho" : undefined}
        >
          {assinaturasEm(inadimplentes)} inadimplente{assinaturasEm(inadimplentes) === 1 ? "" : "s"} ·{" "}
          {assinaturasEm(atrasadas)} atrasada{assinaturasEm(atrasadas) === 1 ? "" : "s"}
        </Indicador>
        <Indicador
          rotulo="Vencem hoje e nos próximos dias"
          valor={formatarMoeda(soma(aCobrar))}
          destaque={aCobrar.length ? "ambar" : undefined}
        >
          {assinaturasEm(aCobrar)} assinatura{assinaturasEm(aCobrar) === 1 ? "" : "s"}
        </Indicador>
        <Indicador rotulo={`Recebido em ${nomeDoMes(mes)}`} valor={formatarMoeda(recebido)} destaque={recebido ? "verde" : undefined}>
          {recebidas.length} pagamento{recebidas.length === 1 ? "" : "s"} marcado{recebidas.length === 1 ? "" : "s"}
        </Indicador>
        <Indicador rotulo="Em dia" valor={String(assinaturasEm(emDia))}>
          de {porAssinatura.length} assinatura{porAssinatura.length === 1 ? "" : "s"} por Pix
        </Indicador>
      </div>

      <form method="get" className="cartao mb-4 grid gap-3 p-4 sm:grid-cols-[1fr_18rem_auto]">
        <input name="q" defaultValue={busca} placeholder="Buscar por nome ou telefone" className="input" aria-label="Buscar" />
        <select name="situacao" defaultValue={filtro} className="input" aria-label="Situação">
          {Object.entries(FILTROS).map(([v, r]) => (
            <option key={v} value={v}>
              {r}
            </option>
          ))}
        </select>
        <button type="submit" className="btn-secundario">
          Filtrar
        </button>
      </form>

      <div className="cartao overflow-x-auto">
        {linhas.length === 0 ? (
          <Vazio>Nenhuma assinatura por Pix com data de vencimento ainda.</Vazio>
        ) : visiveis.length === 0 ? (
          <Vazio>Nada com esse filtro.</Vazio>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Jogador</th>
                <th className="hidden lg:table-cell">Plano</th>
                <th>Vencimento</th>
                <th>Situação</th>
                <th className="text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((l) => {
                const est = ESTADOS[l.sit.estado];
                const urgente = l.inadimplente || l.sit.estado !== "em-dia";
                const varias = l.itens.length > 1;
                return (
                  <tr key={l.chave} className={`align-top ${l.inadimplente ? "bg-red-50" : ""}`}>
                    <td className="min-w-44">
                      <Link perfil={perfil} href={`/jogadores/${l.jogador.id}`} className="link font-medium">
                        {l.jogador.nome}
                      </Link>
                      <span className="block text-xs text-slate-500">
                        {l.jogador.telefone}
                        {l.jogador.email && ` · ${l.jogador.email}`}
                      </span>
                      {l.notas.map((n) => (
                        <span key={n} title={n} className="mt-0.5 block max-w-xs text-xs text-indigo-700 line-clamp-2">
                          {n}
                        </span>
                      ))}
                    </td>
                    <td className="hidden lg:table-cell">
                      {varias ? (
                        <>
                          {l.itens.map((i) => (
                            <span key={i.a.id} className="block text-sm">
                              {i.a.plano.nome} <span className="text-xs text-slate-500">· {formatarMoeda(i.valor)}</span>
                            </span>
                          ))}
                          <span className="block text-xs font-semibold">Total {formatarMoeda(l.valor)}</span>
                        </>
                      ) : (
                        <>
                          {l.planos}
                          <span className="block text-xs text-slate-500">{formatarMoeda(l.valor)}</span>
                        </>
                      )}
                    </td>
                    <td className="min-w-36">
                      <span className="font-medium">{dataBR(l.sit.vencimento)}</span>
                      <span className="block text-xs text-slate-500">
                        {quando(l.sit.dias)} · {l.recorrencia.charAt(0).toLowerCase() + l.recorrencia.slice(1)}
                      </span>
                      {varias && (
                        <span className="block text-xs text-indigo-700 lg:hidden">
                          {l.itens.length} assinaturas · {formatarMoeda(l.valor)}
                        </span>
                      )}
                    </td>
                    <td className="min-w-36">
                      {l.inadimplente ? (
                        <>
                          <Selo cor="vermelho">Inadimplente</Selo>{" "}
                          {/* o vencimento atual só aparece quando também pede atenção */}
                          {l.sit.estado !== "em-dia" && <Selo cor={est.cor}>{est.rotulo}</Selo>}
                        </>
                      ) : (
                        <Selo cor={est.cor}>{est.rotulo}</Selo>
                      )}
                      {l.cobradoEm && <span className="block text-xs text-slate-500">Cobrado em {dataHora(l.cobradoEm)}</span>}
                      {l.sit.pagoAte && <span className="block text-xs text-emerald-700">Pago até {dataBR(l.sit.pagoAte)}</span>}
                      {/* muda o status da assinatura: em dia (ativa) ou inadimplente */}
                      <form
                        action={alterarInadimplencia.bind(null, l.inadimplente ? l.idsInadimplentes : l.ids, !l.inadimplente)}
                        className="mt-1"
                      >
                        <BotaoConfirmar
                          className="link text-xs"
                          confirmacao={
                            l.inadimplente
                              ? `Marcar ${l.jogador.nome} como em dia? A assinatura sai de inadimplente e volta a ficar ativa.`
                              : `Marcar ${l.jogador.nome} como inadimplente? A linha vai para o topo da lista.`
                          }
                        >
                          {l.inadimplente ? "Marcar em dia" : "Marcar inadimplente"}
                        </BotaoConfirmar>
                      </form>
                    </td>
                    <td>
                      <div className="flex flex-wrap justify-end gap-2">
                        <BotaoCobrar
                          nome={l.jogador.nome}
                          mensagem={l.mensagem}
                          whatsapp={l.whatsapp}
                          cobradoEm={l.cobradoEm ? dataHora(l.cobradoEm) : null}
                          registrar={registrarCobranca.bind(null, l.ids, l.sit.vencimento)}
                          destaque={urgente}
                        />
                        <BotaoPagarMeses nome={l.jogador.nome} opcoes={l.opcoesPagamento} marcar={marcarCobrancasPagas} />
                        {l.desfazer && (
                          <form action={desfazerCobrancaPaga.bind(null, l.desfazer.ids, l.desfazer.vencimento)}>
                            <BotaoConfirmar
                              className="btn-secundario whitespace-nowrap"
                              confirmacao={`Desfazer o pagamento do vencimento de ${dataBR(l.desfazer.vencimento)} de ${l.jogador.nome}?`}
                            >
                              Desfazer
                            </BotaoConfirmar>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {semVencimento.length > 0 && (
        <section className="cartao mt-6 p-4">
          <h2 className="text-sm font-semibold text-slate-900">Por Pix, sem data de vencimento ({semVencimento.length})</h2>
          <p className="mt-1 text-xs text-slate-500">
            Não aparecem na lista de cobranças até ter a data.{" "}
            {ehGerente && (
              <Link perfil={perfil} href="/jogadores/importar-vencimentos" className="link">
                Importar de uma planilha
              </Link>
            )}
          </p>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {semVencimento.map((a) => (
              <li key={a.id}>
                <Link perfil={perfil} href={`/jogadores/${a.jogador.id}/assinaturas/${a.id}`} className="link">
                  {a.jogador.nome}
                </Link>{" "}
                <span className="text-xs text-slate-500">· {a.plano.nome}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
