import "server-only";
import { prisma } from "./db";
import type { Perfil } from "./session";

const NOMES: Record<Perfil, string> = { gerente: "pelo gerente", financeiro: "por um acesso financeiro", mestre: "por um mestre" };

/**
 * O nome de usuário do login é um só para todos os perfis. Devolve a mensagem de erro
 * se outra conta (de qualquer perfil) já usa esse usuário; `propria` é a conta que
 * está sendo editada, que pode manter o próprio usuário.
 */
export async function usuarioJaUsado(usuario: string, propria?: { perfil: Perfil; id: number }) {
  const [gerente, financeiro, mestre] = await Promise.all([
    prisma.gerente.findUnique({ where: { usuario }, select: { id: true } }),
    prisma.financeiro.findUnique({ where: { usuario }, select: { id: true } }),
    prisma.mestre.findUnique({ where: { usuario }, select: { id: true } }),
  ]);
  const contas = { gerente, financeiro, mestre };
  for (const perfil of ["gerente", "financeiro", "mestre"] as const) {
    const conta = contas[perfil];
    if (conta && !(propria?.perfil === perfil && propria.id === conta.id)) return `Este usuário já é usado ${NOMES[perfil]}.`;
  }
  return null;
}
