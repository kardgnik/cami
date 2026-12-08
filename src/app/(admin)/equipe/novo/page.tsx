import { Cabecalho } from "@/components/ui";
import { exigirGerente } from "@/lib/dal";
import { criarMembro } from "../actions";
import { MembroForm } from "../form";

export const metadata = { title: "Nova pessoa na equipe · Gestão de Mesas" };

export default async function Page() {
  await exigirGerente();
  return (
    <>
      <Cabecalho titulo="Nova pessoa na equipe" voltar={{ href: "/equipe", rotulo: "Equipe" }} />
      <MembroForm acao={criarMembro} inicial={{ nome: "", funcao: "", salarioCentavos: "", chavePix: "", observacoes: "" }} />
    </>
  );
}
