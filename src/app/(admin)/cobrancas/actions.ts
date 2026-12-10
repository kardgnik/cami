"use server";

import { revalidatePath } from "next/cache";
import { exigirGerente, exigirPainel } from "@/lib/dal";
import { dataDaSerieMaisProxima } from "@/lib/cobrancas";
import { prisma } from "@/lib/db";
import { MESES_POR_PERIODO, valorVigente } from "@/lib/finance";
import { configuracaoPixSchema, validar, type EstadoForm } from "@/lib/validations";
import { ehPix } from "@/lib/vencimento";
import type { VencimentoAPagar } from "./tipos";

/**
 * Confere que a assinatura é cobrada por Pix (não cancelada, com vencimento) e que a data
 * é um vencimento da série dela. Devolve o que é preciso para gravar a cobrança.
 */
async function cobrancaValida(assinaturaId: number, vencimento: string) {
  if (!Number.isSafeInteger(assinaturaId) || !/^\d{4}-\d{2}-\d{2}$/.test(vencimento)) return null;
  const a = await prisma.assinatura.findUnique({
    where: { id: assinaturaId },
    select: {
      status: true,
      vencimento: true,
      valorPromocionalCentavos: true,
      promocaoAte: true,
      plano: { select: { valorCentavos: true, periodicidade: true } },
      metodoPagamento: { select: { nome: true } },
    },
  });
  if (!a || a.status === "CANCELADO" || !a.vencimento || !ehPix(a.metodoPagamento.nome)) return null;
  const base = a.vencimento.toISOString().slice(0, 10);
  if (dataDaSerieMaisProxima(base, MESES_POR_PERIODO[a.plano.periodicidade], vencimento) !== vencimento) return null;
  return {
    chave: { assinaturaId_vencimento: { assinaturaId, vencimento: new Date(`${vencimento}T00:00:00Z`) } },
    // o valor do dia do vencimento (com a promoção, se ainda valer)
    valorCentavos: valorVigente(a.plano.valorCentavos, a, vencimento),
  };
}

/** Ids das assinaturas de uma linha (o mesmo jogador pode ter várias vencendo no mesmo dia). */
function lerIds(ids: number[]): number[] {
  return Array.isArray(ids) ? [...new Set(ids.filter((id) => Number.isSafeInteger(id) && id > 0))].slice(0, 20) : [];
}

/** Anota que a mensagem de cobrança foi aberta no WhatsApp ou copiada. */
export async function registrarCobranca(ids: number[], vencimento: string) {
  await exigirPainel();
  for (const assinaturaId of lerIds(ids)) {
    const c = await cobrancaValida(assinaturaId, vencimento);
    if (!c) continue;
    await prisma.cobranca.upsert({
      where: c.chave,
      update: { cobradoEm: new Date() },
      create: { ...c.chave.assinaturaId_vencimento, valorCentavos: c.valorCentavos, cobradoEm: new Date() },
    });
  }
  revalidatePath("/cobrancas");
}

/**
 * Marca vencimentos como pagos: os da linha (várias assinaturas no mesmo dia) e, no
 * pagamento de vários meses, os seguintes também. Cada um é conferido (assinatura por
 * Pix, não cancelada, data da série dela); o valor gravado é o de cada vencimento.
 */
export async function marcarCobrancasPagas(lista: VencimentoAPagar[]) {
  await exigirPainel();
  if (!Array.isArray(lista)) return;
  const vistos = new Set<string>();
  for (const item of lista.slice(0, 60)) {
    const assinaturaId = Number(item?.assinaturaId);
    const vencimento = String(item?.vencimento ?? "");
    if (vistos.has(`${assinaturaId}|${vencimento}`)) continue;
    vistos.add(`${assinaturaId}|${vencimento}`);
    const c = await cobrancaValida(assinaturaId, vencimento);
    if (!c) continue;
    // um segundo clique não muda a data do pagamento
    const atual = await prisma.cobranca.findUnique({ where: c.chave, select: { pagoEm: true } });
    if (atual?.pagoEm) continue;
    await prisma.cobranca.upsert({
      where: c.chave,
      update: { pagoEm: new Date(), valorCentavos: c.valorCentavos },
      create: { ...c.chave.assinaturaId_vencimento, valorCentavos: c.valorCentavos, pagoEm: new Date() },
    });
  }
  revalidatePath("/", "layout");
}

export async function desfazerCobrancaPaga(ids: number[], vencimento: string) {
  await exigirPainel();
  const lista = lerIds(ids);
  if (!lista.length || !/^\d{4}-\d{2}-\d{2}$/.test(vencimento)) return;
  await prisma.cobranca.updateMany({
    where: { assinaturaId: { in: lista }, vencimento: new Date(`${vencimento}T00:00:00Z`) },
    data: { pagoEm: null },
  });
  revalidatePath("/", "layout");
}

/**
 * Muda se a assinatura está em dia ou inadimplente (status da assinatura), direto da tela
 * de cobranças. Só assinaturas por Pix e não canceladas; "em dia" volta a ativa.
 */
export async function alterarInadimplencia(ids: number[], inadimplente: boolean) {
  await exigirPainel();
  const lista = lerIds(ids);
  if (!lista.length) return;
  const de = inadimplente ? "ATIVO" : "INADIMPLENTE";
  const alvo = (
    await prisma.assinatura.findMany({
      where: { id: { in: lista }, status: de },
      select: { id: true, metodoPagamento: { select: { nome: true } } },
    })
  ).filter((a) => ehPix(a.metodoPagamento.nome));
  if (!alvo.length) return;
  await prisma.assinatura.updateMany({
    where: { id: { in: alvo.map((a) => a.id) } },
    data: { status: inadimplente ? "INADIMPLENTE" : "ATIVO" },
  });
  revalidatePath("/", "layout");
}

export async function salvarConfiguracaoPix(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  await exigirGerente();
  const r = validar(configuracaoPixSchema, formData);
  if (!r.ok) return r.estado;
  await prisma.configuracao.upsert({ where: { id: 1 }, update: r.dados, create: { id: 1, ...r.dados } });
  revalidatePath("/cobrancas");
  return { sucesso: "Configuração salva." };
}
