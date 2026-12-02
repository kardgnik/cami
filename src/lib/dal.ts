import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { prisma } from "./db";
import { impressaoDaSenha, inicioDoPerfil, lerSessao, type Sessao } from "./session";

/**
 * Confere a sessão no banco: a conta ainda existe, está ativa e a senha é a mesma de
 * quando a pessoa entrou. Senão, manda para o login (o proxy apaga o cookie):
 * - conta desativada ou apagada: /login?inativo=1
 * - senha trocada (por ela ou pelo gerente): /login?expirada=1
 */
async function conferirConta(sessao: Sessao) {
  const select = { senhaHash: true } as const;
  const conta =
    sessao.perfil === "gerente"
      ? await prisma.gerente.findUnique({ where: { id: sessao.id }, select })
      : sessao.perfil === "financeiro"
        ? await prisma.financeiro.findUnique({ where: { id: sessao.id }, select: { ...select, ativo: true } })
        : await prisma.mestre.findUnique({ where: { id: sessao.id }, select: { ...select, ativo: true } });
  if (!conta || ("ativo" in conta && !conta.ativo)) redirect("/login?inativo=1");
  if ((await impressaoDaSenha(conta.senhaHash)) !== sessao.v) redirect("/login?expirada=1");
}

/** Sessão válida e conferida no banco (ou redireciona para o login). Uma vez por requisição. */
const sessaoConferida = cache(async () => {
  const sessao = await lerSessao();
  if (!sessao) redirect("/login");
  await conferirConta(sessao);
  return sessao;
});

/**
 * Garante que há um gerente logado. Deve ser chamada em toda página e em toda
 * server action do painel administrativo: o proxy faz só uma checagem otimista.
 */
export const exigirGerente = cache(async () => {
  const sessao = await sessaoConferida();
  if (sessao.perfil !== "gerente") redirect(inicioDoPerfil(sessao.perfil));
  return sessao;
});

/**
 * Garante que há alguém do painel logado: o gerente ou um financeiro ativo. Para as
 * páginas e ações de pagamento que os dois usam (visão geral, sessões, mestres).
 * Devolve `ehGerente` para a página esconder o que só o gerente pode fazer.
 */
export const exigirPainel = cache(async () => {
  const sessao = await sessaoConferida();
  if (sessao.perfil === "mestre") redirect(inicioDoPerfil(sessao.perfil));
  return { ...sessao, ehGerente: (sessao.perfil === "gerente") as boolean };
});

/** Garante que há um financeiro ativo logado (página de troca de senha dele). */
export const exigirFinanceiro = cache(async () => {
  const painel = await exigirPainel();
  if (painel.ehGerente) redirect("/");
  return painel;
});

/**
 * Garante que há um mestre ativo logado e devolve seus dados. Deve ser chamada em
 * toda página e server action do painel do mestre. Consulta o banco para que um
 * mestre desativado perca o acesso imediatamente.
 */
export const exigirMestre = cache(async () => {
  const sessao = await sessaoConferida();
  if (sessao.perfil !== "mestre") redirect(inicioDoPerfil(sessao.perfil));
  return prisma.mestre.findUniqueOrThrow({
    where: { id: sessao.id },
    select: { id: true, nome: true, usuario: true, ativo: true },
  });
});
