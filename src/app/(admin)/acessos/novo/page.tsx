import { Cabecalho } from "@/components/ui";
import { exigirGerente } from "@/lib/dal";
import { criarFinanceiro } from "../actions";
import { FinanceiroForm } from "../form";

export const metadata = { title: "Novo acesso · Gestão de Mesas" };

export default async function Page() {
  await exigirGerente();
  return (
    <>
      <Cabecalho titulo="Novo acesso do financeiro" voltar={{ href: "/acessos", rotulo: "Acessos" }} />
      <FinanceiroForm acao={criarFinanceiro} novo inicial={{ nome: "", usuario: "" }} />
    </>
  );
}
