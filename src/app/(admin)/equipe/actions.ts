"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirGerente, exigirPainel } from "@/lib/dal";
import { intervaloDoMes, lerMes } from "@/lib/datas";
import { prisma } from "@/lib/db";
import { membroEquipeSchema, validar, type EstadoForm } from "@/lib/validations";

export async function criarMembro(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  await exigirGerente();
  const r = validar(membroEquipeSchema, formData);
  if (!r.ok) return r.estado;
  await prisma.membroEquipe.create({ data: r.dados });
  revalidatePath("/", "layout");
  redirect("/equipe");
}

export async function atualizarMembro(id: number, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  await exigirGerente();
  const r = validar(membroEquipeSchema, formData);
  if (!r.ok) return r.estado;
  const { count } = await prisma.membroEquipe.updateMany({ where: { id }, data: r.dados });
  if (count === 0) return { mensagem: "Pessoa não encontrada." };
  revalidatePath("/", "layout");
  redirect("/equipe");
}

/** Inativa deixa de contar no custo mensal, mas continua na lista. */
export async function alternarMembro(id: number) {
  await exigirGerente();
  const atual = await prisma.membroEquipe.findUniqueOrThrow({ where: { id }, select: { ativo: true } });
  await prisma.membroEquipe.update({ where: { id }, data: { ativo: !atual.ativo } });
  revalidatePath("/", "layout");
}

/** Só sem pagamentos registrados: o histórico de salários pagos não se apaga. */
export async function excluirMembro(id: number): Promise<EstadoForm> {
  await exigirGerente();
  const pagos = await prisma.pagamentoSalario.count({ where: { membroId: id } });
  if (pagos > 0) {
    return {
      mensagem: `Esta pessoa tem ${pagos} salário${pagos === 1 ? " pago registrado" : "s pagos registrados"}. Para manter o histórico, desative em vez de excluir.`,
    };
  }
  await prisma.membroEquipe.deleteMany({ where: { id } });
  revalidatePath("/", "layout");
  redirect("/equipe");
}

/**
 * Marca o salário do mês como pago (gerente ou financeiro), gravando o valor pago.
 * Só marca se o salário ainda é o valor que estava na janela do Pix: se mudou enquanto
 * ela estava aberta, nada é gravado e a tela volta com o valor novo.
 */
export async function pagarSalario(membroId: number, mes: string, valorCentavos: number) {
  await exigirPainel();
  const mesValido = lerMes(mes);
  if (!mesValido || !Number.isSafeInteger(membroId)) return;
  const membro = await prisma.membroEquipe.findUnique({
    where: { id: membroId },
    select: { ativo: true, salarioCentavos: true },
  });
  if (membro?.ativo && membro.salarioCentavos === valorCentavos) {
    // um segundo clique (ou outra pessoa pagando ao mesmo tempo) não duplica
    await prisma.pagamentoSalario.createMany({
      data: [{ membroId, mes: intervaloDoMes(mesValido).inicio, valorCentavos }],
      skipDuplicates: true,
    });
  }
  revalidatePath("/", "layout");
}

export async function desfazerPagamentoSalario(membroId: number, mes: string) {
  await exigirPainel();
  const mesValido = lerMes(mes);
  if (!mesValido || !Number.isSafeInteger(membroId)) return;
  await prisma.pagamentoSalario.deleteMany({ where: { membroId, mes: intervaloDoMes(mesValido).inicio } });
  revalidatePath("/", "layout");
}
