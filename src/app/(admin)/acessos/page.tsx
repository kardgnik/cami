import Link from "next/link";
import { BotaoConfirmar, BotaoEnviar } from "@/components/botao-confirmar";
import { Cabecalho, SeloAtivo, Vazio } from "@/components/ui";
import { exigirGerente } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { alternarFinanceiro } from "./actions";

export const metadata = { title: "Acessos · Gestão de Mesas" };

export default async function Page() {
  await exigirGerente();
  const contas = await prisma.financeiro.findMany({
    orderBy: [{ ativo: "desc" }, { nome: "asc" }],
    select: { id: true, nome: true, usuario: true, ativo: true },
  });

  return (
    <>
      <Cabecalho
        titulo="Acessos do financeiro"
        descricao="Para quem cuida dos pagamentos: vê a visão geral, as cobranças Pix, os mestres, a equipe e as sessões, e marca pagamentos. Não cadastra nem edita nada."
        acoes={
          <Link href="/acessos/novo" className="btn-primario">
            + Novo acesso
          </Link>
        }
      />
      <div className="cartao overflow-x-auto">
        {contas.length === 0 ? (
          <Vazio>
            Nenhum acesso do financeiro ainda.{" "}
            <Link href="/acessos/novo" className="link">
              Crie o primeiro
            </Link>
            .
          </Vazio>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Nome</th>
                <th>Usuário</th>
                <th>Status</th>
                <th className="text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {contas.map((c) => (
                <tr key={c.id} className={c.ativo ? "" : "text-slate-400"}>
                  <td>
                    <Link href={`/acessos/${c.id}`} className="link">
                      {c.nome}
                    </Link>
                  </td>
                  <td>{c.usuario}</td>
                  <td>
                    <SeloAtivo ativo={c.ativo} />
                  </td>
                  <td>
                    <div className="flex justify-end gap-2">
                      <Link href={`/acessos/${c.id}`} className="btn-secundario">
                        Editar
                      </Link>
                      <form action={alternarFinanceiro.bind(null, c.id)}>
                        {c.ativo ? (
                          <BotaoConfirmar
                            className="btn-secundario"
                            confirmacao={`Desativar o acesso de ${c.nome}? A pessoa perde o acesso imediatamente.`}
                          >
                            Desativar
                          </BotaoConfirmar>
                        ) : (
                          <BotaoEnviar className="btn-secundario" pendente="...">
                            Ativar
                          </BotaoEnviar>
                        )}
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
