import { NextResponse, type NextRequest } from "next/server";
import { caminhoPermitido, inicioDoPerfil, lerToken, NOME_COOKIE_SESSAO } from "@/lib/session";

/**
 * Checagem otimista: só lê o cookie, sem consultar o banco. A verificação
 * definitiva acontece em cada página e server action (lib/dal.ts).
 *
 * - /login: quem já tem sessão vai para o início do seu perfil.
 * - /mestre/*: só mestres.
 * - financeiro: visão geral, sessões/pagamentos e lista de mestres.
 * - demais rotas: só o gerente.
 */
export default async function proxy(req: NextRequest) {
  const caminho = req.nextUrl.pathname;
  const sessao = await lerToken(req.cookies.get(NOME_COOKIE_SESSAO)?.value);

  if (caminho === "/login") {
    // conta desativada ou senha trocada: a página avisa e o cookie velho é apagado
    if (req.nextUrl.searchParams.has("inativo") || req.nextUrl.searchParams.has("expirada")) {
      const res = NextResponse.next();
      res.cookies.delete(NOME_COOKIE_SESSAO);
      return res;
    }
    return sessao ? NextResponse.redirect(new URL(inicioDoPerfil(sessao.perfil), req.nextUrl)) : NextResponse.next();
  }
  if (!sessao) {
    const url = new URL("/login", req.nextUrl);
    if (caminho !== "/") url.searchParams.set("de", caminho);
    return NextResponse.redirect(url);
  }
  if (!caminhoPermitido(sessao.perfil, caminho)) {
    return NextResponse.redirect(new URL(inicioDoPerfil(sessao.perfil), req.nextUrl));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|jpg|ico)$).*)"],
};
