import { SenhaForm } from "@/components/senha-form";
import { Cabecalho } from "@/components/ui";
import { exigirFinanceiro } from "@/lib/dal";
import { trocarSenhaFinanceiro } from "./actions";

export const metadata = { title: "Trocar senha · Gestão de Mesas" };

export default async function Page() {
  await exigirFinanceiro();
  return (
    <>
      <Cabecalho titulo="Trocar senha" />
      <SenhaForm acao={trocarSenhaFinanceiro} />
    </>
  );
}
