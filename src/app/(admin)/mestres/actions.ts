"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirGerente } from "@/lib/dal";
import { prisma } from "@/lib/db";
import {
  erroDeUnicidade,
  lerFormulario,
  mestreCriarSchema,
  mestreEditarSchema,
  validar,
  type EstadoForm,
} from "@/lib/validations";
import { limparFaltasSemSessao } from "@/lib/sessoes";
import { usuarioJaUsado } from "@/lib/usuarios";

const ERRO_USUARIO_DUPLICADO = "Já existe um mestre com este usuário.";

/** Campos sem senha, para devolver ao formulário em caso de erro. */
function valoresSemSenha(formData: FormData) {
  const valores = lerFormulario(formData);
  delete valores.senha;
  return valores;
}

export async function criarMestre(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  await exigirGerente();
  const r = validar(mestreCriarSchema, formData);
  if (!r.ok) return r.estado;
  const valores = valoresSemSenha(formData);
  const emUso = await usuarioJaUsado(r.dados.usuario);
  if (emUso) return { erros: { usuario: [emUso] }, valores };

  const { senha, ...dados } = r.dados;
  try {
    await prisma.mestre.create({ data: { ...dados, senhaHash: await bcrypt.hash(senha, 12) } });
  } catch (e) {
    const erro = erroDeUnicidade(e, valores, "usuario", ERRO_USUARIO_DUPLICADO);
    if (erro) return erro;
    throw e;
  }
  revalidatePath("/", "layout");
  redirect("/mestres");
}

export async function atualizarMestre(id: number, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  await exigirGerente();
  const r = validar(mestreEditarSchema, formData);
  if (!r.ok) return r.estado;
  const valores = valoresSemSenha(formData);
  const emUso = await usuarioJaUsado(r.dados.usuario, { perfil: "mestre", id });
  if (emUso) return { erros: { usuario: [emUso] }, valores };

  const { senha, ...dados } = r.dados;
  try {
    await prisma.mestre.update({
      where: { id },
      data: { ...dados, ...(senha ? { senhaHash: await bcrypt.hash(senha, 12) } : {}) },
    });
  } catch (e) {
    const erro = erroDeUnicidade(e, valores, "usuario", ERRO_USUARIO_DUPLICADO);
    if (erro) return erro;
    throw e;
  }
  revalidatePath("/", "layout");
  redirect("/mestres");
}

export async function alternarMestre(id: number) {
  await exigirGerente();
  const atual = await prisma.mestre.findUniqueOrThrow({ where: { id }, select: { ativo: true } });
  await prisma.mestre.update({ where: { id }, data: { ativo: !atual.ativo } });
  revalidatePath("/", "layout");
}

/**
 * Exclui o mestre e as sessões dele (inclusive as pagas). As mesas que ele
 * conduzia ficam sem mestre (não são apagadas).
 */
export async function excluirMestre(id: number): Promise<EstadoForm> {
  await exigirGerente();
  await prisma.$transaction([
    prisma.sessao.deleteMany({ where: { mestreId: id } }),
    prisma.mestre.delete({ where: { id } }),
  ]);
  await limparFaltasSemSessao();
  revalidatePath("/", "layout");
  redirect("/mestres");
}
