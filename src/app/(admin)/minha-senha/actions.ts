"use server";

import bcrypt from "bcryptjs";
import { exigirFinanceiro } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { trocarSenhaSchema, validar, type EstadoForm } from "@/lib/validations";

/** O financeiro troca a própria senha. */
export async function trocarSenhaFinanceiro(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const conta = await exigirFinanceiro();
  const r = validar(trocarSenhaSchema, formData);
  if (!r.ok) return r.estado;

  const atual = await prisma.financeiro.findUniqueOrThrow({ where: { id: conta.id }, select: { senhaHash: true } });
  if (!(await bcrypt.compare(r.dados.senhaAtual, atual.senhaHash))) {
    return { erros: { senhaAtual: ["Senha atual incorreta."] } };
  }
  await prisma.financeiro.update({
    where: { id: conta.id },
    data: { senhaHash: await bcrypt.hash(r.dados.novaSenha, 12) },
  });
  return { sucesso: "Senha alterada." };
}
