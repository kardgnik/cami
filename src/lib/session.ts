import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";

const COOKIE = "sessao";
const DURACAO_MS = 7 * 24 * 60 * 60 * 1000;

export type Perfil = "gerente" | "financeiro" | "mestre";
const PERFIS: readonly Perfil[] = ["gerente", "financeiro", "mestre"];
export type Sessao = { perfil: Perfil; id: number; expiraEm: string };

function chave() {
  const segredo = process.env.SESSION_SECRET;
  if (!segredo || segredo.length < 32) {
    throw new Error("SESSION_SECRET ausente ou curto demais (mínimo 32 caracteres).");
  }
  return new TextEncoder().encode(segredo);
}

export async function assinar(sessao: Sessao) {
  return new SignJWT(sessao)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(chave());
}

export async function lerToken(token: string | undefined): Promise<Sessao | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, chave(), { algorithms: ["HS256"] });
    if (typeof payload.id !== "number") return null;
    if (!PERFIS.includes(payload.perfil as Perfil)) return null;
    return { perfil: payload.perfil as Perfil, id: payload.id, expiraEm: String(payload.expiraEm) };
  } catch {
    return null;
  }
}

export async function criarSessao(perfil: Perfil, id: number) {
  const expiraEm = new Date(Date.now() + DURACAO_MS);
  const token = await assinar({ perfil, id, expiraEm: expiraEm.toISOString() });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: await cookieSeguro(),
    sameSite: "lax",
    expires: expiraEm,
    path: "/",
  });
}

/**
 * Cookie só trafega em HTTPS?
 * - Acesso por HTTPS (ex.: pelo túnel/domínio): sempre, é mais seguro e não atrapalha.
 * - Acesso por http:// (rede local): só se COOKIE_SECURE="true"; em produção sem a
 *   variável o padrão também é exigir HTTPS. A instalação local usa COOKIE_SECURE="false"
 *   para o login funcionar pelo endereço http://192.168... dos outros aparelhos.
 */
async function cookieSeguro() {
  const proto = (await headers()).get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto === "https") return true;
  const v = process.env.COOKIE_SECURE?.trim().toLowerCase();
  if (v === "false" || v === "0") return false;
  if (v === "true" || v === "1") return true;
  return process.env.NODE_ENV === "production";
}

export async function lerSessao() {
  return lerToken((await cookies()).get(COOKIE)?.value);
}

export async function encerrarSessao() {
  (await cookies()).delete(COOKIE);
}

export const NOME_COOKIE_SESSAO = COOKIE;

/** Página inicial de cada perfil. */
export function inicioDoPerfil(perfil: Perfil) {
  return perfil === "mestre" ? "/mestre" : "/";
}

/** Páginas que o financeiro (acesso de pagamentos, sem poder de cadastro) pode abrir. */
const PAGINAS_DO_FINANCEIRO = ["/", "/sessoes", "/mestres", "/minha-senha"];

/**
 * O perfil pode abrir esse caminho? Usado no proxy (checagem otimista) e para validar
 * o destino depois do login. A verificação definitiva fica em cada página (lib/dal.ts).
 * - mestre: só /mestre e subpáginas;
 * - financeiro: só as páginas da lista acima (sem subpáginas de cadastro);
 * - gerente: tudo, menos a área do mestre e a senha do financeiro.
 */
export function caminhoPermitido(perfil: Perfil, caminho: string) {
  const areaDoMestre = caminho === "/mestre" || caminho.startsWith("/mestre/");
  if (perfil === "mestre") return areaDoMestre;
  if (perfil === "financeiro") return PAGINAS_DO_FINANCEIRO.includes(caminho);
  return !areaDoMestre && caminho !== "/minha-senha";
}
