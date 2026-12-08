"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirGerente } from "@/lib/dal";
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

export async function excluirMembro(id: number): Promise<EstadoForm> {
  await exigirGerente();
  await prisma.membroEquipe.deleteMany({ where: { id } });
  revalidatePath("/", "layout");
  redirect("/equipe");
}
