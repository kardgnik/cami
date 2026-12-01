"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { lerMes, rotuloMes } from "@/lib/datas";
import { exigirGerente, exigirPainel } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { editarSessaoComRegras, lancarMensalidades, limparFaltasSemSessao, registrarSessaoComRegras } from "@/lib/sessoes";
import { lerFormulario, sessaoAdminSchema, sessaoEdicaoSchema, validar, type EstadoForm } from "@/lib/validations";

/** Registro feito pelo gerente em nome de um mestre. Não redireciona: devolve mensagem de sucesso. */
export async function registrarSessao(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  await exigirGerente();
  const r = validar(sessaoAdminSchema, formData);
  if (!r.ok) return r.estado;
  const valores = lerFormulario(formData);
  const mestre = await prisma.mestre.findUnique({ where: { id: r.dados.mestreId }, select: { id: true, nome: true, ativo: true } });
  if (!mestre || !mestre.ativo) return { erros: { mestreId: ["Mestre indisponível."] }, valores };

  const res = await registrarSessaoComRegras(r.dados, mestre.id, valores, { mesaDoMestre: false });
  if (!res.ok) return res.estado;
  revalidatePath("/", "layout");
  // mesa com dois mestres: a mensagem já diz para quem foi; senão, diz o mestre escolhido
  return { sucesso: res.mensagem.includes(" para ") ? res.mensagem : `${res.mensagem} Mestre: ${mestre.nome}.` };
}

// Pagamentos: o gerente e o financeiro. Registrar e excluir sessões: só o gerente.

export async function marcarPaga(id: number) {
  await exigirPainel();
  await prisma.sessao.updateMany({ where: { id, pagoEm: null, valorCentavos: { gt: 0 } }, data: { pagoEm: new Date() } });
  revalidatePath("/", "layout");
}

export async function desfazerPagamento(id: number) {
  await exigirPainel();
  // updateMany/deleteMany: um segundo clique num item que já mudou não vira erro
  await prisma.sessao.updateMany({ where: { id }, data: { pagoEm: null } });
  revalidatePath("/", "layout");
}

export async function excluirSessao(id: number) {
  await exigirGerente();
  await prisma.sessao.deleteMany({ where: { id } });
  // as faltas saem se não sobrou sessão da mesa nessa data (ex.: o outro mestre ainda tem a dele)
  await limparFaltasSemSessao();
  revalidatePath("/", "layout");
}

/** Lança as mensalidades do mês das mesas pagas por aluno que ainda não têm lançamento. */
export async function lancarMensalidadesDoMes(mes: string): Promise<EstadoForm> {
  await exigirPainel();
  const mesValido = lerMes(mes);
  if (!mesValido) return { mensagem: "Mês inválido." };
  const criadas = await lancarMensalidades(mesValido);
  revalidatePath("/", "layout");
  if (criadas === 0) return { mensagem: `Nenhuma mensalidade a lançar em ${rotuloMes(mesValido)}.` };
  return {
    sucesso: `${criadas} mensalidade${criadas === 1 ? " lançada" : "s lançadas"} em ${rotuloMes(mesValido)}. Agora ${criadas === 1 ? "ela aparece" : "elas aparecem"} como "a receber" para o mestre.`,
  };
}

/**
 * Marca como pagos os lançamentos que formaram o valor mostrado no botão "Pagar".
 * Recebe os ids (e não "tudo do mestre") para que uma sessão registrada enquanto a
 * janela estava aberta não seja dada como paga sem ter entrado no valor do Pix.
 */
export async function pagarSessoes(mestreId: number, ids: number[]) {
  await exigirPainel();
  const lista = Array.isArray(ids) ? ids.filter((id) => Number.isSafeInteger(id)) : [];
  if (lista.length === 0) return;
  await prisma.sessao.updateMany({
    where: { id: { in: lista }, mestreId, pagoEm: null, valorCentavos: { gt: 0 } },
    data: { pagoEm: new Date() },
  });
  revalidatePath("/", "layout");
}

/** O gerente corrige um lançamento já registrado (data, tipo, valor, faltas...). */
export async function editarSessao(id: number, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  await exigirGerente();
  const r = validar(sessaoEdicaoSchema, formData);
  if (!r.ok) return r.estado;
  const res = await editarSessaoComRegras(id, r.dados, lerFormulario(formData));
  if (!res.ok) return res.estado;
  revalidatePath("/", "layout");
  redirect(`/sessoes?mes=${res.mes}`);
}
