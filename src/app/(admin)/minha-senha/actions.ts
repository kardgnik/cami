"use server";

import { exigirFinanceiro } from "@/lib/dal";
import { trocarPropriaSenha } from "@/lib/senha";
import type { EstadoForm } from "@/lib/validations";

/** O financeiro troca a própria senha. */
export async function trocarSenhaFinanceiro(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const conta = await exigirFinanceiro();
  return trocarPropriaSenha("financeiro", conta.id, formData);
}
