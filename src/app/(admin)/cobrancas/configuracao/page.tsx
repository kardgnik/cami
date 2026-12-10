import { Cabecalho } from "@/components/ui";
import { exigirGerente } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { salvarConfiguracaoPix } from "../actions";
import { ConfiguracaoPixForm } from "./form";

export const metadata = { title: "Pix e mensagem de cobrança · Gestão de Mesas" };

export default async function Page() {
  await exigirGerente();
  const c = await prisma.configuracao.findUnique({ where: { id: 1 } });
  return (
    <>
      <Cabecalho
        titulo="Pix e mensagem de cobrança"
        descricao="A chave que recebe as mensalidades vai no Pix copia e cola de cada cobrança, já com o valor."
        voltar={{ href: "/cobrancas", rotulo: "Cobranças Pix" }}
      />
      <ConfiguracaoPixForm
        acao={salvarConfiguracaoPix}
        inicial={{
          pixChave: c?.pixChave ?? "",
          pixNome: c?.pixNome ?? "",
          pixCidade: c?.pixCidade ?? "",
          mensagemCobranca: c?.mensagemCobranca ?? "",
        }}
      />
    </>
  );
}
