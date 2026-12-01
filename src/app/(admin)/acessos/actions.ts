"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirGerente } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { usuarioJaUsado } from "@/lib/usuarios";
import {
  erroDeUnicidade,
  financeiroCriarSchema,
  financeiroEditarSchema,
  lerFormulario,
  validar,
  type EstadoForm,
} from "@/lib/validations";

const ERRO_USUARIO_DUPLICADO = "Já existe um acesso com este usuário.";

function valoresSemSenha(formData: FormData) {
  const valores = lerFormulario(formData);
  delete valores.senha;
  return valores;
}

export async function criarFinanceiro(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  await exigirGerente();
  const r = validar(financeiroCriarSchema, formData);
  if (!r.ok) return r.estado;
  const valores = valoresSemSenha(formData);
  const emUso = await usuarioJaUsado(r.dados.usuario);
  if (emUso) return { erros: { usuario: [emUso] }, valores };

  const { senha, ...dados } = r.dados;
  try {
    await prisma.financeiro.create({ data: { ...dados, senhaHash: await bcrypt.hash(senha, 12) } });
  } catch (e) {
    const erro = erroDeUnicidade(e, valores, "usuario", ERRO_USUARIO_DUPLICADO);
    if (erro) return erro;
    throw e;
  }
  revalidatePath("/acessos");
  redirect("/acessos");
}

export async function atualizarFinanceiro(id: number, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  await exigirGerente();
  const r = validar(financeiroEditarSchema, formData);
  if (!r.ok) return r.estado;
  const valores = valoresSemSenha(formData);
  const emUso = await usuarioJaUsado(r.dados.usuario, { perfil: "financeiro", id });
  if (emUso) return { erros: { usuario: [emUso] }, valores };

  const { senha, ...dados } = r.dados;
  try {
    await prisma.financeiro.update({
      where: { id },
      data: { ...dados, ...(senha ? { senhaHash: await bcrypt.hash(senha, 12) } : {}) },
    });
  } catch (e) {
    const erro = erroDeUnicidade(e, valores, "usuario", ERRO_USUARIO_DUPLICADO);
    if (erro) return erro;
    throw e;
  }
  revalidatePath("/acessos");
  redirect("/acessos");
}

export async function alternarFinanceiro(id: number) {
  await exigirGerente();
  const atual = await prisma.financeiro.findUniqueOrThrow({ where: { id }, select: { ativo: true } });
  await prisma.financeiro.update({ where: { id }, data: { ativo: !atual.ativo } });
  revalidatePath("/acessos");
}

/** Apaga só o acesso: os pagamentos que essa pessoa marcou continuam registrados. */
export async function excluirFinanceiro(id: number): Promise<EstadoForm> {
  await exigirGerente();
  await prisma.financeiro.deleteMany({ where: { id } });
  revalidatePath("/acessos");
  redirect("/acessos");
}
