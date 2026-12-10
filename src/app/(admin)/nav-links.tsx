"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type ItemMenu = { href: string; rotulo: string };

const LINKS_GERENTE: ItemMenu[] = [
  { href: "/", rotulo: "Visão geral" },
  { href: "/jogadores", rotulo: "Jogadores" },
  { href: "/cobrancas", rotulo: "Cobranças Pix" },
  { href: "/mesas", rotulo: "Mesas" },
  { href: "/mestres", rotulo: "Mestres" },
  { href: "/sessoes", rotulo: "Sessões e pagamentos" },
  { href: "/equipe", rotulo: "Equipe" },
  { href: "/planos", rotulo: "Planos" },
  { href: "/tipos-mesa", rotulo: "Tipos de mesa" },
  { href: "/plataformas", rotulo: "Plataformas" },
  { href: "/metodos-pagamento", rotulo: "Métodos de pagamento" },
  { href: "/acessos", rotulo: "Acessos" },
];

const LINKS_FINANCEIRO: ItemMenu[] = [
  { href: "/", rotulo: "Visão geral" },
  { href: "/cobrancas", rotulo: "Cobranças Pix" },
  { href: "/mestres", rotulo: "Mestres" },
  { href: "/sessoes", rotulo: "Sessões e pagamentos" },
  { href: "/equipe", rotulo: "Equipe" },
  { href: "/minha-senha", rotulo: "Trocar senha" },
];

export function NavLinks({ financeiro = false }: { financeiro?: boolean }) {
  return <ListaLinks caminho={usePathname()} financeiro={financeiro} />;
}

/** Sem `caminho` (fallback do Suspense), renderiza os links sem destaque. */
export function ListaLinks({ caminho, financeiro = false }: { caminho?: string; financeiro?: boolean }) {
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col">
      {(financeiro ? LINKS_FINANCEIRO : LINKS_GERENTE).map((l) => {
        const ativo = !!caminho && (l.href === "/" ? caminho === "/" : caminho.startsWith(l.href));
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={ativo ? "page" : undefined}
            className={`rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
              ativo ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            {l.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
