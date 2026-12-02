import type { NextConfig } from "next";

/**
 * Domínios públicos pelos quais o sistema é acessado através de um proxy/túnel
 * (ex.: DOMINIO_PUBLICO="mdl.luisk.com.br"). Só é necessário se o proxy não repassar
 * o host original; nesse caso o Next recusaria os formulários (proteção contra CSRF).
 * Lido no build: depois de alterar no .env, rode o build de novo (atualizar.bat).
 */
const dominiosPublicos = (process.env.DOMINIO_PUBLICO ?? "")
  .split(",")
  .map((d) => d.trim().toLowerCase())
  .filter(Boolean);

const desenvolvimento = process.env.NODE_ENV !== "production";

/**
 * Política de conteúdo: o navegador só carrega scripts, estilos, imagens e conexões do
 * próprio sistema. Mesmo que um texto malicioso fosse parar numa página, ele não teria
 * como baixar código de fora nem mandar dados para outro site. 'unsafe-inline' é
 * necessário para os scripts que o Next e o tema (claro/escuro) colocam na página.
 */
const politicaDeConteudo = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${desenvolvimento ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${desenvolvimento ? " ws: wss:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  experimental: dominiosPublicos.length ? { serverActions: { allowedOrigins: dominiosPublicos } } : undefined,
  poweredByHeader: false,
  // Cabeçalhos de segurança: sem embutir em outros sites (clickjacking), sem buscadores,
  // só conteúdo do próprio sistema e HTTPS obrigatório quando acessado pelo domínio.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Content-Security-Policy", value: politicaDeConteudo },
          // câmera, microfone etc. nunca são usados: ficam bloqueados para qualquer script
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          // pelo domínio (HTTPS), o navegador passa a recusar http:// por 1 ano.
          // Em http:// na rede local o navegador ignora este cabeçalho, como manda o padrão.
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
