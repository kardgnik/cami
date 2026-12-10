"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AreaTexto, Campo, Erro } from "@/components/form";
import { FormAcao } from "@/components/form-acao";
import { MENSAGEM_PADRAO, VARIAVEIS_MENSAGEM } from "@/lib/cobrancas";
import type { EstadoForm } from "@/lib/validations";

type Valores = { pixChave: string; pixNome: string; pixCidade: string; mensagemCobranca: string };

export function ConfiguracaoPixForm({
  acao,
  inicial,
}: {
  acao: (estado: EstadoForm, formData: FormData) => Promise<EstadoForm>;
  inicial: Valores;
}) {
  const [estado, enviar, pendente] = useActionState(acao, {});
  const v = { ...inicial, ...estado.valores } as Valores;
  return (
    <FormAcao acao={enviar} className="cartao max-w-2xl space-y-5 p-6">
      <Campo
        rotulo="Chave Pix que recebe as mensalidades"
        name="pixChave"
        autoComplete="off"
        defaultValue={v.pixChave}
        erros={estado.erros?.pixChave}
        ajuda="CPF, CNPJ, celular com DDD, e-mail ou chave aleatória."
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          rotulo="Nome do recebedor"
          name="pixNome"
          defaultValue={v.pixNome}
          erros={estado.erros?.pixNome}
          ajuda="Como aparece no Pix (até 25 letras, sem acentos). O app do banco mostra o titular real da chave."
        />
        <Campo rotulo="Cidade" name="pixCidade" defaultValue={v.pixCidade} erros={estado.erros?.pixCidade} />
      </div>
      <AreaTexto
        rotulo="Mensagem de cobrança"
        name="mensagemCobranca"
        rows={10}
        placeholder={MENSAGEM_PADRAO}
        defaultValue={v.mensagemCobranca}
        erros={estado.erros?.mensagemCobranca}
      />
      <p className="-mt-3 text-xs text-slate-500">
        Deixe em branco para usar o texto padrão (o que aparece apagado no campo). Variáveis: {VARIAVEIS_MENSAGEM.join(", ")}.
        {" {nome}"} é o primeiro nome do jogador e {"{pix}"} é o Pix copia e cola com o valor.
      </p>
      <Erro mensagem={estado.mensagem} />
      {estado.sucesso && <p className="text-sm font-medium text-emerald-700">{estado.sucesso}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={pendente} className="btn-primario">
          {pendente ? "Salvando..." : "Salvar"}
        </button>
        <Link href="/cobrancas" className="btn-secundario">
          Voltar às cobranças
        </Link>
      </div>
    </FormAcao>
  );
}
