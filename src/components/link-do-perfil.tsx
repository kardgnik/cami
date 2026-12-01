import Link from "next/link";
import type { ComponentProps } from "react";
import { caminhoPermitido, type Perfil } from "@/lib/session";

/**
 * Link que só vira link se o perfil puder abrir a página. Nas páginas que o gerente e o
 * financeiro compartilham, o financeiro vê o mesmo texto, mas sem levar a telas de cadastro.
 */
export function LinkDoPerfil({ perfil, ...props }: ComponentProps<typeof Link> & { href: string; perfil: Perfil }) {
  if (caminhoPermitido(perfil, props.href.split(/[?#]/)[0])) return <Link {...props} />;
  // a classe "link" só faz sentido em links; cores de destaque (ex.: âmbar) ficam
  const classe = props.className?.split(" ").filter((c) => c !== "link" && !c.startsWith("hover:")).join(" ");
  return <span className={classe || undefined}>{props.children}</span>;
}
