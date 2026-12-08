import { notFound } from "next/navigation";
import { BotaoExcluir } from "@/components/botao-excluir";
import { Cabecalho } from "@/components/ui";
import { exigirGerente } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { paraInput } from "@/lib/format";
import { atualizarMembro, excluirMembro } from "../actions";
import { MembroForm } from "../form";

export const metadata = { title: "Editar equipe · Gestão de Mesas" };

export default async function Page(props: PageProps<"/equipe/[id]">) {
  await exigirGerente();
  const id = Number((await props.params).id);
  if (!Number.isSafeInteger(id)) notFound();
  const membro = await prisma.membroEquipe.findUnique({ where: { id } });
  if (!membro) notFound();

  return (
    <>
      <Cabecalho
        titulo={membro.nome}
        descricao={membro.funcao ?? "Equipe"}
        voltar={{ href: "/equipe", rotulo: "Equipe" }}
        acoes={
          <BotaoExcluir
            acao={excluirMembro.bind(null, membro.id)}
            confirmacao={`Excluir ${membro.nome} da equipe? Para só parar de contar o salário, prefira desativar.`}
          />
        }
      />
      <MembroForm
        acao={atualizarMembro.bind(null, membro.id)}
        inicial={{
          nome: membro.nome,
          funcao: membro.funcao ?? "",
          salarioCentavos: paraInput(membro.salarioCentavos),
          chavePix: membro.chavePix ?? "",
          observacoes: membro.observacoes ?? "",
        }}
      />
    </>
  );
}
