import { sair } from "@/app/actions/auth";
import { AlternarTema } from "@/components/alternar-tema";
import { lerSessao } from "@/lib/session";
import { Suspense } from "react";
import { ListaLinks, NavLinks } from "./nav-links";

/** Título e menu conforme o perfil: o financeiro só vê as páginas de pagamento. */
async function Menu() {
  const financeiro = (await lerSessao())?.perfil === "financeiro";
  return (
    <>
      <div className="px-2 pt-1">
        <p className="text-base font-semibold text-slate-900">Gestão de Mesas</p>
        <p className="text-xs text-slate-500">{financeiro ? "Painel do financeiro" : "Painel do gerente"}</p>
      </div>
      <Suspense fallback={<ListaLinks financeiro={financeiro} />}>
        <NavLinks financeiro={financeiro} />
      </Suspense>
    </>
  );
}

/** Enquanto a sessão é lida: só o título, sem links (o financeiro não vê os do gerente). */
function MenuCarregando() {
  return (
    <div className="px-2 pt-1">
      <p className="text-base font-semibold text-slate-900">Gestão de Mesas</p>
      <p className="text-xs text-slate-500">&nbsp;</p>
    </div>
  );
}

export default function AdminLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="border-b border-slate-200 bg-white md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-r md:border-b-0">
        <div className="flex h-full flex-col gap-4 p-4">
          <Suspense fallback={<MenuCarregando />}>
            <Menu />
          </Suspense>
          <div className="flex gap-2 md:mt-auto md:flex-col">
            <AlternarTema className="w-full" />
            <form action={sair} className="w-full">
              <button type="submit" className="btn-secundario w-full">
                Sair
              </button>
            </form>
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
