export type OpcaoAssinatura = { id: number; rotulo: string; meses: number; vencimentoAtual: string | null };

export type Situacao = "pronta" | "confira" | "ja-certo" | "nao-encontrado" | "ambiguo" | "sem-pix" | "data-invalida";

export type LinhaPrevia = {
  i: number;
  linha: number;
  codigo: string;
  nome: string;
  telefone: string;
  dia: string;
  notas: string[];
  /** Vencimento calculado a partir do dia da cobrança ("AAAA-MM-DD"). */
  data: string | null;
  jogador: { id: number; nome: string; por: string } | null;
  situacao: Situacao;
  motivos: string[];
  /** Assinaturas por Pix (não canceladas) do jogador. */
  assinaturas: OpcaoAssinatura[];
  /** Valor inicial do seletor: id da assinatura ou "todas:<id do jogador>". */
  escolha: string;
  marcada: boolean;
};

export type EstadoPrevia = { erro?: string; arquivo?: string; linhas?: LinhaPrevia[] };
export type EstadoAplicar = { erro?: string; sucesso?: string; detalhes?: string[] };
