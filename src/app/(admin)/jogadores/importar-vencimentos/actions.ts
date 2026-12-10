"use server";

import { revalidatePath } from "next/cache";
import { exigirGerente } from "@/lib/dal";
import { hojeISO } from "@/lib/datas";
import { prisma } from "@/lib/db";
import { MESES_POR_PERIODO } from "@/lib/finance";
import { formatarData } from "@/lib/format";
import { dataDoDiaDeCobranca, encontrarJogador, interpretarPlanilha } from "@/lib/importar-vencimentos";
import { ehPix, proximoVencimento } from "@/lib/vencimento";
import type { EstadoAplicar, EstadoPrevia, LinhaPrevia, OpcaoAssinatura, Situacao } from "./tipos";

const TAMANHO_MAXIMO = 1024 * 1024;
const dataBR = (iso: string) => formatarData(new Date(`${iso}T00:00:00Z`));

/** Planilhas exportadas do Excel às vezes vêm em Windows-1252 em vez de UTF-8. */
function decodificar(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Lê a planilha e monta a prévia. Não grava nada. */
export async function analisarPlanilha(_: EstadoPrevia, formData: FormData): Promise<EstadoPrevia> {
  await exigirGerente();
  const arquivo = formData.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) return { erro: "Escolha o arquivo da planilha (.csv)." };
  if (arquivo.size > TAMANHO_MAXIMO) return { erro: "Arquivo grande demais (máximo de 1 MB)." };
  const { linhas, erro } = interpretarPlanilha(decodificar(await arquivo.arrayBuffer()));
  if (erro) return { erro };
  if (!linhas.length) return { erro: "Nenhuma linha com nome e dia da cobrança na planilha." };

  const jogadores = await prisma.jogador.findMany({
    select: {
      id: true,
      nome: true,
      telefone: true,
      email: true,
      assinaturas: {
        where: { status: { not: "CANCELADO" } },
        orderBy: { id: "asc" },
        select: {
          id: true,
          vencimento: true,
          dataInicio: true,
          mesas: { select: { mesa: { select: { nome: true } } } },
          plano: { select: { nome: true, periodicidade: true } },
          metodoPagamento: { select: { nome: true } },
        },
      },
    },
  });
  const porId = new Map(jogadores.map((j) => [j.id, j]));
  const hoje = hojeISO();
  // por linha: a planilha só tinha o dia (sem mês)? o jogador foi achado com certeza?
  const extras = new Map<number, { soDia: boolean; certeza: boolean }>();

  const previa: LinhaPrevia[] = linhas.map((l, i) => {
    const calculo = dataDoDiaDeCobranca(l.dia, hoje);
    const base = {
      i,
      linha: l.linha,
      codigo: l.codigo,
      nome: l.nome,
      telefone: l.telefone,
      dia: l.dia,
      notas: l.notas,
      data: calculo?.data ?? null,
      jogador: null as LinhaPrevia["jogador"],
      assinaturas: [] as OpcaoAssinatura[],
      escolha: "",
      marcada: false,
    };
    // linha que não dá para aplicar: só mostra o motivo
    const problema = (situacao: Situacao, motivo: string): LinhaPrevia => ({ ...base, situacao, motivos: [motivo] });

    const achado = encontrarJogador(l, jogadores);
    if (!achado) return problema("nao-encontrado", "Não encontrei esse cliente entre os jogadores (telefone, e-mail ou nome).");
    if ("ambiguo" in achado) {
      const nomes = achado.ambiguo.map((id) => porId.get(id)!.nome).join(", ");
      return problema("ambiguo", `Mais de um jogador parecido: ${nomes}. Preencha pela assinatura.`);
    }
    const j = porId.get(achado.jogadorId)!;
    base.jogador = { id: j.id, nome: j.nome, por: achado.por };
    if (!calculo) return problema("data-invalida", `Não entendi o dia da cobrança "${l.dia}".`);
    const pix = j.assinaturas.filter((a) => ehPix(a.metodoPagamento.nome));
    if (!pix.length) {
      const outros = [...new Set(j.assinaturas.map((a) => a.metodoPagamento.nome))];
      return problema(
        "sem-pix",
        outros.length ? `No sistema a assinatura é paga por ${outros.join(" e ")}, não por Pix.` : "Não tem assinatura ativa no sistema.",
      );
    }
    extras.set(i, { soDia: calculo.soDia, certeza: achado.certeza });
    return {
      ...base,
      situacao: "pronta",
      motivos: [],
      marcada: true,
      assinaturas: pix.map((a) => ({
        id: a.id,
        // com duas assinaturas do mesmo plano, as mesas (ou o início) mostram qual é qual
        rotulo: `${a.plano.nome} · ${a.mesas.length ? a.mesas.map((m) => m.mesa.nome).join(", ") : `desde ${formatarData(a.dataInicio)}`}`,
        meses: MESES_POR_PERIODO[a.plano.periodicidade],
        vencimentoAtual: a.vencimento ? a.vencimento.toISOString().slice(0, 10) : null,
      })),
    };
  });

  // escolha da assinatura: com várias assinaturas Pix e o mesmo número de linhas, uma para cada
  const linhasPorJogador = new Map<number, LinhaPrevia[]>();
  for (const p of previa) {
    if (p.assinaturas.length) linhasPorJogador.set(p.jogador!.id, [...(linhasPorJogador.get(p.jogador!.id) ?? []), p]);
  }
  for (const lista of linhasPorJogador.values()) {
    const n = lista[0].assinaturas.length;
    lista.forEach((p, k) => {
      p.escolha =
        n === 1 ? String(p.assinaturas[0].id) : lista.length === n ? String(p.assinaturas[k].id) : `todas:${p.jogador!.id}`;
      if (lista.length > 1 && (n === 1 || lista.length !== n)) {
        p.motivos.push(`O jogador aparece em ${lista.length} linhas da planilha e tem ${n} assinatura${n === 1 ? "" : "s"} por Pix.`);
      }
    });
  }

  for (const p of previa) {
    if (p.situacao !== "pronta") continue;
    const { soDia, certeza } = extras.get(p.i)!;
    const escolhidas = p.escolha.startsWith("todas:") ? p.assinaturas : p.assinaturas.filter((a) => String(a.id) === p.escolha);
    // já certo: o próximo vencimento atual é o mesmo que o da planilha
    const jaCerto = escolhidas.every(
      (a) => a.vencimentoAtual && proximoVencimento(a.vencimentoAtual, a.meses, hoje) === proximoVencimento(p.data!, a.meses, hoje),
    );
    if (jaCerto) {
      p.situacao = "ja-certo";
      p.marcada = false;
      p.motivos.push("O vencimento cadastrado já bate com a planilha.");
    } else {
      if (!certeza) p.motivos.push(`Encontrado só pelo nome parecido: confira se ${p.jogador!.nome} é a mesma pessoa.`);
      for (const a of escolhidas) {
        if (a.vencimentoAtual) p.motivos.push(`${a.rotulo} já tem vencimento ${dataBR(a.vencimentoAtual)}, que será trocado.`);
        if (soDia && a.meses > 1) p.motivos.push(`${a.rotulo} não é mensal e a planilha só tem o dia: confira o mês.`);
      }
      if (p.motivos.length) {
        p.situacao = "confira";
        p.marcada = false;
      }
    }
  }

  return { arquivo: arquivo.name, linhas: previa };
}

/** Grava os vencimentos das linhas marcadas na prévia. */
export async function aplicarVencimentos(_: EstadoAplicar, formData: FormData): Promise<EstadoAplicar> {
  await exigirGerente();
  const marcadas = formData.getAll("aplicar[]").map(String);
  if (!marcadas.length) return { erro: "Marque ao menos uma linha para aplicar." };
  const detalhes: string[] = [];
  let atualizadas = 0;
  for (const i of marcadas) {
    if (!/^\d+$/.test(i)) continue;
    const nome = String(formData.get(`nome_${i}`) ?? `linha ${i}`);
    const data = String(formData.get(`data_${i}`) ?? "");
    const escolha = String(formData.get(`assinatura_${i}`) ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || Number.isNaN(Date.parse(`${data}T00:00:00Z`))) {
      detalhes.push(`${nome}: data inválida, não foi alterado.`);
      continue;
    }
    // "todas:<jogador>" ou o id de uma assinatura; só assinaturas por Pix e não canceladas
    const m = escolha.match(/^todas:(\d+)$/);
    const where = m ? { jogadorId: Number(m[1]) } : /^\d+$/.test(escolha) ? { id: Number(escolha) } : null;
    if (!where) {
      detalhes.push(`${nome}: assinatura não escolhida.`);
      continue;
    }
    const alvo = (
      await prisma.assinatura.findMany({
        where: { ...where, status: { not: "CANCELADO" } },
        select: { id: true, metodoPagamento: { select: { nome: true } } },
      })
    ).filter((a) => ehPix(a.metodoPagamento.nome));
    if (!alvo.length) {
      detalhes.push(`${nome}: a assinatura não é mais por Pix (ou foi cancelada), não foi alterada.`);
      continue;
    }
    const r = await prisma.assinatura.updateMany({
      where: { id: { in: alvo.map((a) => a.id) } },
      data: { vencimento: new Date(`${data}T00:00:00Z`) },
    });
    atualizadas += r.count;
  }
  revalidatePath("/", "layout");
  return {
    sucesso: `${atualizadas} assinatura${atualizadas === 1 ? " atualizada" : "s atualizadas"} com a data de vencimento.`,
    detalhes,
  };
}
