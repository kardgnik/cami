import { Cabecalho } from "@/components/ui";
import { exigirGerente } from "@/lib/dal";
import { aplicarVencimentos, analisarPlanilha } from "./actions";
import { Importador } from "./importador";

export const metadata = { title: "Importar vencimentos · Gestão de Mesas" };

export default async function Page() {
  await exigirGerente();
  return (
    <>
      <Cabecalho
        titulo="Importar vencimentos do Pix"
        descricao={
          "Envie a planilha de cobranças (.csv). O sistema procura cada cliente entre os jogadores pelo telefone, " +
          "e-mail ou nome e mostra o que vai preencher. Nada é gravado antes de você confirmar."
        }
        voltar={{ href: "/jogadores", rotulo: "Jogadores" }}
      />
      <Importador analisar={analisarPlanilha} aplicar={aplicarVencimentos} />
    </>
  );
}
