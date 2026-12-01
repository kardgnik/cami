import { notFound } from "next/navigation";
import { BotaoExcluir } from "@/components/botao-excluir";
import { Cabecalho } from "@/components/ui";
import { exigirGerente } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { atualizarFinanceiro, excluirFinanceiro } from "../actions";
import { FinanceiroForm } from "../form";

export const metadata = { title: "Editar acesso · Gestão de Mesas" };

export default async function Page(props: PageProps<"/acessos/[id]">) {
  await exigirGerente();
  const id = Number((await props.params).id);
  if (!Number.isSafeInteger(id)) notFound();
  const conta = await prisma.financeiro.findUnique({ where: { id }, select: { id: true, nome: true, usuario: true } });
  if (!conta) notFound();

  return (
    <>
      <Cabecalho
        titulo={conta.nome}
        descricao={`Usuário: ${conta.usuario} · acesso do financeiro`}
        voltar={{ href: "/acessos", rotulo: "Acessos" }}
        acoes={
          <BotaoExcluir
            acao={excluirFinanceiro.bind(null, conta.id)}
            confirmacao={`Excluir o acesso de ${conta.nome}? Os pagamentos já marcados continuam registrados. Para só tirar o acesso por um tempo, prefira desativar.`}
          />
        }
      />
      <FinanceiroForm
        acao={atualizarFinanceiro.bind(null, conta.id)}
        novo={false}
        inicial={{ nome: conta.nome, usuario: conta.usuario }}
      />
    </>
  );
}
