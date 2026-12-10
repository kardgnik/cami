"use server";

import { revalidatePath } from "next/cache";
import { exigirGerente, exigirPainel } from "@/lib/dal";
import { dataDaSerieMaisProxima } from "@/lib/cobrancas";
import { prisma } from "@/lib/db";
import { MESES_POR_PERIODO, valorVigente } from "@/lib/finance";
import { configuracaoPixSchema, validar, type EstadoForm } from "@/lib/validations";
import { ehPix } from "@/lib/vencimento";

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

/** Anota que a mensagem de cobrança foi aberta no WhatsApp ou copiada. */
export async function registrarCobranca(assinaturaId: number, vencimento: string) {
  await exigirPainel();
  const c = await cobrancaValida(assinaturaId, vencimento);
  if (!c) return;
  await prisma.cobranca.upsert({
    where: c.chave,
    update: { cobradoEm: new Date() },
    create: { ...c.chave.assinaturaId_vencimento, valorCentavos: c.valorCentavos, cobradoEm: new Date() },
  });
  revalidatePath("/cobrancas");
}

export async function marcarCobrancaPaga(assinaturaId: number, vencimento: string) {
  await exigirPainel();
  const c = await cobrancaValida(assinaturaId, vencimento);
  if (!c) return;
  // um segundo clique não muda a data do pagamento
  const atual = await prisma.cobranca.findUnique({ where: c.chave, select: { pagoEm: true } });
  if (atual?.pagoEm) return;
  await prisma.cobranca.upsert({
    where: c.chave,
    update: { pagoEm: new Date(), valorCentavos: c.valorCentavos },
    create: { ...c.chave.assinaturaId_vencimento, valorCentavos: c.valorCentavos, pagoEm: new Date() },
  });
  revalidatePath("/", "layout");
}

export async function desfazerCobrancaPaga(assinaturaId: number, vencimento: string) {
  await exigirPainel();
  if (!Number.isSafeInteger(assinaturaId) || !/^\d{4}-\d{2}-\d{2}$/.test(vencimento)) return;
  await prisma.cobranca.updateMany({
    where: { assinaturaId, vencimento: new Date(`${vencimento}T00:00:00Z`) },
    data: { pagoEm: null },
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
