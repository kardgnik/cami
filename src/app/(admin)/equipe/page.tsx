import { BotaoConfirmar, BotaoEnviar } from "@/components/botao-confirmar";
import { LinkDoPerfil as Link } from "@/components/link-do-perfil";
import { Cabecalho, SeloAtivo, Vazio } from "@/components/ui";
import { exigirPainel } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { formatarMoeda } from "@/lib/format";
import { alternarMembro } from "./actions";

export const metadata = { title: "Equipe · Gestão de Mesas" };

export default async function Page() {
  const { perfil, ehGerente } = await exigirPainel();
  const membros = await prisma.membroEquipe.findMany({ orderBy: [{ ativo: "desc" }, { nome: "asc" }] });
  const ativos = membros.filter((m) => m.ativo);
  const total = ativos.reduce((t, m) => t + m.salarioCentavos, 0);

  return (
    <>
      <Cabecalho
        titulo="Equipe"
        descricao="Salários mensais fixos da equipe. Quem está ativo entra como custo na visão geral. Os mestres não entram aqui: recebem por sessão."
        acoes={
          ehGerente && (
            <Link perfil={perfil} href="/equipe/novo" className="btn-primario">
              + Nova pessoa
            </Link>
          )
        }
      />
      <div className="cartao overflow-x-auto">
        {membros.length === 0 ? (
          <Vazio>
            {ehGerente ? (
              <>
                Ninguém cadastrado na equipe ainda.{" "}
                <Link perfil={perfil} href="/equipe/novo" className="link">
                  Cadastre o primeiro salário
                </Link>
                .
              </>
            ) : (
              "Ninguém cadastrado na equipe ainda."
            )}
          </Vazio>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Nome</th>
                <th className="hidden sm:table-cell">Função</th>
                <th className="num">Salário/mês</th>
                <th>Status</th>
                {ehGerente && <th className="text-right">Ações</th>}
              </tr>
            </thead>
            <tbody>
              {membros.map((m) => (
                <tr key={m.id} className={m.ativo ? "" : "text-slate-400"}>
                  <td className="font-medium">
                    <Link perfil={perfil} href={`/equipe/${m.id}`} className="link">
                      {m.nome}
                    </Link>
                    {m.observacoes && <span className="block text-xs font-normal text-slate-500">{m.observacoes}</span>}
                  </td>
                  <td className="hidden sm:table-cell">{m.funcao ?? "—"}</td>
                  <td className="num">{formatarMoeda(m.salarioCentavos)}</td>
                  <td>
                    <SeloAtivo ativo={m.ativo} />
                  </td>
                  {ehGerente && (
                    <td>
                      <div className="flex justify-end gap-2">
                        <Link perfil={perfil} href={`/equipe/${m.id}`} className="btn-secundario">
                          Editar
                        </Link>
                        <form action={alternarMembro.bind(null, m.id)}>
                          {m.ativo ? (
                            <BotaoConfirmar
                              className="btn-secundario"
                              confirmacao={`Desativar ${m.nome}? O salário deixa de contar no custo mensal.`}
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
                  )}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 font-semibold">
                <td>
                  Total por mês{" "}
                  <span className="text-xs font-normal text-slate-500">
                    ({ativos.length} pessoa{ativos.length === 1 ? "" : "s"} ativa{ativos.length === 1 ? "" : "s"})
                  </span>
                </td>
                <td className="hidden sm:table-cell"></td>
                <td className="num text-red-700">{formatarMoeda(total)}</td>
                <td colSpan={ehGerente ? 2 : 1}></td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </>
  );
}
