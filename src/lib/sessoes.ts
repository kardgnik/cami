import "server-only";
import { hojeISO, intervaloDoMes, mesAtual } from "./datas";
import { prisma } from "./db";
import { mensalidadeDaMesa, valorAlunoDaMesa, valorDaSessao, valorSessaoDaMesa, type TipoSessao } from "./finance";
import { jogadoresDasMesas, mesasDoMestre, mestresDaMesa, situacaoDasMesas } from "./mesas";
import { formatarData, formatarMoeda } from "./format";
import { nomeDaSessao, rotuloTipoSessao } from "./labels";
import { erroDaDataDeReferencia, erroDeUnicidade, type EstadoForm, type sessaoEdicaoSchema } from "./validations";
import type { z } from "zod";

export type DadosNovaSessao = {
  tipo: TipoSessao;
  mesaId: number | null;
  nomeOneshot: string | null;
  data: Date;
  dataReferencia: Date | null;
  observacoes: string | null;
  /** Jogadores da mesa que faltaram. */
  faltas: number[];
};

const SESSAO_DUPLICADA = "Esta mesa já tem sessão registrada nesta data.";

/** Valor padrão da oneshot (Configuracao id=1; R$ 35,00 se ainda não existir). */
export async function valorOneshot(): Promise<number> {
  const c = await prisma.configuracao.findUnique({ where: { id: 1 } });
  return c?.valorOneshotCentavos ?? 3_500;
}

/**
 * Registra uma sessão aplicando as regras comuns ao mestre e ao gerente:
 * datas não podem ser futuras, a mesa (se houver) precisa estar ativa e, quando
 * `mesaDoMestre` for verdadeiro, pertencer ao mestre; o valor é calculado pelo tipo
 * e gravado na sessão.
 *
 * Mesa com dois mestres: os dois mestram juntos, então a sessão é registrada uma vez
 * e gera um lançamento para cada mestre ativo da mesa, cada um com o valor cheio.
 * Se quem registra não é mestre da mesa (ex.: substituto lançado pelo gerente), o
 * lançamento é só dele.
 */
export async function registrarSessaoComRegras(
  dados: DadosNovaSessao,
  mestreId: number,
  valores: Record<string, string | string[]>,
  { mesaDoMestre }: { mesaDoMestre: boolean },
): Promise<{ ok: true; mensagem: string; valorCentavos: number } | { ok: false; estado: EstadoForm }> {
  const hoje = hojeISO();
  const erros: Record<string, string[]> = {};
  if (dados.data.toISOString().slice(0, 10) > hoje) erros.data = ["A data não pode ser no futuro."];
  // a data reposta não pode ser futura; a data prevista do adiantamento, sim
  if (dados.tipo === "REPOSICAO" && dados.dataReferencia && dados.dataReferencia.toISOString().slice(0, 10) > hoje) {
    erros.dataReferencia = ["A data reposta não pode ser no futuro."];
  }

  const mesa = dados.mesaId
    ? await prisma.mesa.findFirst({
        where: { id: dados.mesaId, ativo: true, ...(mesaDoMestre ? mesasDoMestre(mestreId) : {}) },
        select: {
          id: true,
          nome: true,
          mestreId: true,
          mestre2Id: true,
          valorSessaoCentavos: true,
          tipoMesa: { select: { pagamentoMestre: true, valorSessaoCentavos: true, valorAlunoCentavos: true } },
        },
      })
    : null;
  if (dados.mesaId && !mesa) erros.mesaId = ["Mesa indisponível."];
  // faltas: só jogadores da mesa (assinatura não cancelada)
  const jogadoresDaMesa = mesa ? (await jogadoresDasMesas([mesa.id])).de(mesa.id) : [];
  const faltosos = jogadoresDaMesa.filter((j) => dados.faltas.includes(j.id));
  if (faltosos.length !== dados.faltas.length) erros.faltas = ["Marque só jogadores desta mesa."];
  // Uma sessão por mesa por dia, de qualquer tipo. (A chave única do banco inclui o
  // tipo só para a mensalidade, datada no dia 1º, conviver com uma sessão nesse dia.)
  if (mesa && !erros.data) {
    const jaTem = await prisma.sessao.findFirst({
      where: { mesaId: mesa.id, data: dados.data, tipo: { not: "MENSALIDADE" } },
      select: { id: true },
    });
    if (jaTem) erros.data = [SESSAO_DUPLICADA];
  }
  if (Object.keys(erros).length) return { ok: false, estado: { erros, valores } };

  const valorCentavos = valorDaSessao(
    dados.tipo,
    mesa ? valorSessaoDaMesa(mesa, mesa.tipoMesa) : null,
    dados.tipo === "ONESHOT" ? await valorOneshot() : 0,
  );

  // quem recebe: os mestres (ativos) da mesa, se quem registra é um deles; senão, só quem registra
  const daMesa = mesa ? mestresDaMesa(mesa) : [];
  const candidatos = daMesa.includes(mestreId) ? daMesa : [mestreId];
  const mestres = await prisma.mestre.findMany({
    where: { id: { in: candidatos }, OR: [{ ativo: true }, { id: mestreId }] },
    select: { id: true, nome: true },
  });
  mestres.sort((a, b) => candidatos.indexOf(a.id) - candidatos.indexOf(b.id));

  try {
    await prisma.$transaction([
      ...mestres.map((m) =>
        prisma.sessao.create({
          data: {
            tipo: dados.tipo,
            mesaId: mesa?.id ?? null,
            nomeOneshot: dados.nomeOneshot,
            mestreId: m.id,
            data: dados.data,
            dataReferencia: dados.dataReferencia,
            observacoes: dados.observacoes,
            valorCentavos,
          },
        }),
      ),
      // uma falta por jogador e sessão, mesmo em mesa com dois mestres
      ...(mesa && faltosos.length
        ? [
            prisma.falta.createMany({
              data: faltosos.map((j) => ({ mesaId: mesa.id, jogadorId: j.id, data: dados.data })),
              skipDuplicates: true,
            }),
          ]
        : []),
    ]);
  } catch (e) {
    const erro = erroDeUnicidade(e, valores, "data", SESSAO_DUPLICADA);
    if (erro) return { ok: false, estado: erro };
    throw e;
  }

  const nome = nomeDaSessao({ mesa, nomeOneshot: dados.nomeOneshot });
  const extra = dados.dataReferencia
    ? ` (${dados.tipo === "ADIANTAMENTO" ? "adianta" : "repõe"} ${formatarData(dados.dataReferencia)})`
    : "";
  const porAluno = mesa?.tipoMesa.pagamentoMestre === "POR_ALUNO";
  const valor = porAluno ? "sem valor (mesa paga por aluno, na mensalidade)" : formatarMoeda(valorCentavos);
  const dupla = mestres.length > 1 ? ` para ${mestres.map((m) => m.nome).join(" e ")}${porAluno ? "" : ", cada um"}` : "";
  return {
    ok: true,
    valorCentavos,
    mensagem: `${rotuloTipoSessao(dados.tipo)} ${dados.tipo === "ADIANTAMENTO" ? "registrado" : "registrada"}: ${nome} em ${formatarData(dados.data)}${extra} — ${valor}${dupla}.${
      faltosos.length ? ` ${faltosos.length === 1 ? "Faltou" : "Faltaram"}: ${faltosos.map((j) => j.nome).join(", ")}.` : ""
    }`,
  };
}

// ---------- Edição de lançamentos (gerente) ----------

/**
 * Lançamentos que são "a mesma sessão" de outro: mesa com dois mestres gera um por
 * mestre, com mesma mesa, data e tipo. Mensalidades e oneshots não têm par.
 */
export async function parDaSessao(s: { id: number; mesaId: number | null; data: Date; tipo: TipoSessao | "MENSALIDADE" }) {
  if (!s.mesaId || s.tipo === "MENSALIDADE") return [];
  return prisma.sessao.findMany({
    where: { mesaId: s.mesaId, data: s.data, tipo: s.tipo, id: { not: s.id } },
    select: { id: true, pagoEm: true, valorCentavos: true, mestre: { select: { nome: true } } },
  });
}

/** Jogadores que podem ser marcados como faltosos: os da mesa hoje e quem já tinha falta marcada. */
export async function jogadoresParaFaltas(mesaId: number, data: Date) {
  const [daMesa, faltas] = await Promise.all([
    jogadoresDasMesas([mesaId]),
    prisma.falta.findMany({ where: { mesaId, data }, select: { jogador: { select: { id: true, nome: true } } } }),
  ]);
  const todos = new Map(daMesa.de(mesaId).map((j) => [j.id, j]));
  for (const f of faltas) todos.set(f.jogador.id, f.jogador);
  return {
    jogadores: [...todos.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    marcados: faltas.map((f) => f.jogador.id),
  };
}

/**
 * Edita um lançamento. Tipo, datas, nome da oneshot, observações e faltas valem para a
 * sessão inteira (os lançamentos dos dois mestres, numa mesa com dois). O valor é o
 * deste lançamento; o do outro mestre muda junto se era igual e ainda não foi pago.
 * Lançamento já pago não muda de valor (é preciso desfazer o pagamento antes).
 * Mesa e mestre não mudam aqui: para isso, exclua e registre de novo.
 */
export async function editarSessaoComRegras(
  id: number,
  dados: z.output<typeof sessaoEdicaoSchema>,
  valores: Record<string, string | string[]>,
): Promise<{ ok: true; mes: string } | { ok: false; estado: EstadoForm }> {
  const s = await prisma.sessao.findUnique({ where: { id } });
  if (!s) return { ok: false, estado: { mensagem: "Este lançamento não existe mais.", valores } };
  const erros: Record<string, string[]> = {};
  if (s.pagoEm && dados.valorCentavos !== s.valorCentavos) {
    erros.valorCentavos = ["Este lançamento já foi pago. Desfaça o pagamento antes de mudar o valor."];
  }

  if (s.tipo === "MENSALIDADE") {
    if (Object.keys(erros).length) return { ok: false, estado: { erros, valores } };
    await prisma.sessao.update({ where: { id }, data: { valorCentavos: dados.valorCentavos, observacoes: dados.observacoes } });
    return { ok: true, mes: s.data.toISOString().slice(0, 7) };
  }

  const hoje = hojeISO();
  const tipo: TipoSessao = s.tipo === "ONESHOT" ? "ONESHOT" : (dados.tipo ?? s.tipo);
  const data = dados.data;
  if (!data) erros.data = ["Informe a data da sessão."];
  else if (data.toISOString().slice(0, 10) > hoje) erros.data = ["A data não pode ser no futuro."];
  let dataReferencia: Date | null = null;
  if (tipo === "REPOSICAO" || tipo === "ADIANTAMENTO") {
    dataReferencia = dados.dataReferencia;
    const erro = data ? erroDaDataDeReferencia(tipo, data, dataReferencia) : null;
    if (erro) erros.dataReferencia = [erro];
    else if (tipo === "REPOSICAO" && dataReferencia && dataReferencia.toISOString().slice(0, 10) > hoje) {
      erros.dataReferencia = ["A data reposta não pode ser no futuro."];
    }
  }
  if (tipo === "ONESHOT" && !dados.nomeOneshot) erros.nomeOneshot = ["Informe o nome da oneshot."];

  const par = await parDaSessao(s);
  const ids = [s.id, ...par.map((p) => p.id)];
  let faltosos: number[] = [];
  if (s.mesaId) {
    const { jogadores } = await jogadoresParaFaltas(s.mesaId, s.data);
    faltosos = dados.faltas;
    if (faltosos.some((j) => !jogadores.some((x) => x.id === j))) erros.faltas = ["Marque só jogadores desta mesa."];
    if (data && !erros.data && data.getTime() !== s.data.getTime()) {
      const jaTem = await prisma.sessao.findFirst({
        where: { mesaId: s.mesaId, data, tipo: { not: "MENSALIDADE" }, id: { notIn: ids } },
        select: { id: true },
      });
      if (jaTem) erros.data = [SESSAO_DUPLICADA];
    }
  }
  if (Object.keys(erros).length || !data) return { ok: false, estado: { erros, valores } };

  const comum = { tipo, data, dataReferencia, nomeOneshot: tipo === "ONESHOT" ? dados.nomeOneshot : null, observacoes: dados.observacoes };
  const parComMesmoValor = par.filter((p) => !p.pagoEm && p.valorCentavos === s.valorCentavos).map((p) => p.id);
  try {
    await prisma.$transaction([
      prisma.sessao.update({ where: { id }, data: { ...comum, valorCentavos: dados.valorCentavos } }),
      ...(par.length ? [prisma.sessao.updateMany({ where: { id: { in: par.map((p) => p.id) } }, data: comum })] : []),
      ...(parComMesmoValor.length
        ? [prisma.sessao.updateMany({ where: { id: { in: parComMesmoValor } }, data: { valorCentavos: dados.valorCentavos } })]
        : []),
      // faltas: as da data antiga saem e as marcadas entram na data (nova ou não)
      ...(s.mesaId
        ? [
            prisma.falta.deleteMany({ where: { mesaId: s.mesaId, data: { in: [s.data, data] } } }),
            prisma.falta.createMany({
              data: faltosos.map((jogadorId) => ({ mesaId: s.mesaId!, jogadorId, data })),
              skipDuplicates: true,
            }),
          ]
        : []),
    ]);
  } catch (e) {
    const erro = erroDeUnicidade(e, valores, "data", SESSAO_DUPLICADA);
    if (erro) return { ok: false, estado: erro };
    throw e;
  }
  await limparFaltasSemSessao();
  return { ok: true, mes: data.toISOString().slice(0, 7) };
}

/**
 * Apaga faltas que ficaram sem sessão (depois de excluir sessões ou um mestre).
 * Uma falta vale enquanto houver alguma sessão daquela mesa naquela data.
 */
export async function limparFaltasSemSessao() {
  await prisma.$executeRaw`
    DELETE FROM "faltas" f
    WHERE NOT EXISTS (
      SELECT 1 FROM "sessoes" s
      WHERE s."mesaId" = f."mesaId" AND s."data" = f."data" AND s."tipo" <> 'MENSALIDADE'
    )`;
}

// ---------- Mensalidades (mesas pagas por aluno) ----------

export type MensalidadeDoMes = {
  mesaId: number;
  mesa: string;
  mestreId: number;
  mestre: string;
  /** Alunos e valores atuais da mesa (o que seria lançado agora). */
  alunos: number;
  valorAlunoCentavos: number;
  valorCentavos: number;
  /** Lançamento já feito para o mês, se houver (com os valores gravados na época). */
  lancada: { id: number; alunos: number | null; valorCentavos: number; pagoEm: Date | null } | null;
};

/**
 * Mesas ativas pagas por aluno, com mestre, e a mensalidade de cada uma no mês:
 * a já lançada ou a prévia com os alunos atuais. Aluno = vínculo com assinatura
 * não cancelada (a mesma conta da ocupação da mesa).
 */
export async function mensalidadesDoMes(mes: string, mestreId?: number): Promise<MensalidadeDoMes[]> {
  const { inicio } = intervaloDoMes(mes);
  const mesas = await prisma.mesa.findMany({
    where: { ativo: true, mestreId: mestreId ?? { not: null }, tipoMesa: { pagamentoMestre: "POR_ALUNO" } },
    orderBy: { nome: "asc" },
    include: {
      tipoMesa: true,
      mestre: { select: { id: true, nome: true } },
      sessoes: {
        where: { tipo: "MENSALIDADE", data: inicio },
        select: { id: true, alunos: true, valorCentavos: true, pagoEm: true },
      },
    },
  });
  const situacao = await situacaoDasMesas({ mesaIds: mesas.map((m) => m.id) });
  return mesas.flatMap((m) => {
    if (!m.mestre) return [];
    const alunos = situacao.de(m.id).ocupacao;
    return [
      {
        mesaId: m.id,
        mesa: m.nome,
        mestreId: m.mestre.id,
        mestre: m.mestre.nome,
        alunos,
        valorAlunoCentavos: valorAlunoDaMesa(m, m.tipoMesa),
        valorCentavos: mensalidadeDaMesa(m, m.tipoMesa, alunos),
        lancada: m.sessoes[0] ?? null,
      },
    ];
  });
}

/**
 * Lança as mensalidades do mês que ainda não existem (uma por mesa paga por aluno
 * com pelo menos um aluno). O valor fica gravado no lançamento, como nas sessões.
 * Meses futuros são recusados. Devolve quantas foram criadas.
 */
export async function lancarMensalidades(mes: string): Promise<number> {
  if (mes > mesAtual()) return 0;
  const { inicio } = intervaloDoMes(mes);
  const pendentes = (await mensalidadesDoMes(mes)).filter((m) => !m.lancada && m.alunos > 0);
  if (pendentes.length === 0) return 0;
  const r = await prisma.sessao.createMany({
    data: pendentes.map((m) => ({
      tipo: "MENSALIDADE" as const,
      mesaId: m.mesaId,
      mestreId: m.mestreId,
      data: inicio,
      alunos: m.alunos,
      valorCentavos: m.valorCentavos,
    })),
    skipDuplicates: true,
  });
  return r.count;
}
