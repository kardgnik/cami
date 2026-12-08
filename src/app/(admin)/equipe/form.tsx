"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AreaTexto, Campo, Erro } from "@/components/form";
import { FormAcao } from "@/components/form-acao";
import type { EstadoForm } from "@/lib/validations";

type Valores = { nome: string; funcao: string; salarioCentavos: string; chavePix: string; observacoes: string };

export function MembroForm({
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
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Nome" name="nome" required defaultValue={v.nome} erros={estado.erros?.nome} />
        <Campo
          rotulo="Função (opcional)"
          name="funcao"
          placeholder="Ex.: gerente, financeiro, divulgação"
          defaultValue={v.funcao}
          erros={estado.erros?.funcao}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          rotulo="Salário mensal"
          name="salarioCentavos"
          inputMode="decimal"
          placeholder="0,00"
          prefixo="R$"
          required
          defaultValue={v.salarioCentavos}
          erros={estado.erros?.salarioCentavos}
          ajuda="Entra como custo mensal na visão geral enquanto a pessoa estiver ativa."
        />
        <Campo
          rotulo="Chave Pix (opcional)"
          name="chavePix"
          autoComplete="off"
          defaultValue={v.chavePix}
          erros={estado.erros?.chavePix}
          ajuda="CPF, CNPJ, celular, e-mail ou chave aleatória. Gera o QR code na hora de pagar."
        />
      </div>
      <AreaTexto
        rotulo="Observações (opcional)"
        name="observacoes"
        defaultValue={v.observacoes}
        erros={estado.erros?.observacoes}
      />
      <Erro mensagem={estado.mensagem} />
      <div className="flex gap-2">
        <button type="submit" disabled={pendente} className="btn-primario">
          {pendente ? "Salvando..." : "Salvar"}
        </button>
        <Link href="/equipe" className="btn-secundario">
          Cancelar
        </Link>
      </div>
    </FormAcao>
  );
}
