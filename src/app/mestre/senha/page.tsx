import { Cabecalho } from "@/components/ui";
import { exigirMestre } from "@/lib/dal";
import { SenhaForm } from "@/components/senha-form";
import { trocarSenha } from "../actions";

export const metadata = { title: "Trocar senha · Painel do mestre" };

export default async function Page() {
  await exigirMestre();
  return (
    <>
      <Cabecalho titulo="Trocar senha" voltar={{ href: "/mestre", rotulo: "Início" }} />
      <SenhaForm acao={trocarSenha} />
    </>
  );
}
