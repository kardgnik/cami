/** Um vencimento de uma assinatura a marcar como pago. */
export type VencimentoAPagar = { assinaturaId: number; vencimento: string };

/** Opção do seletor "Pagar até": os vencimentos cobertos e o total. */
export type OpcaoPagamento = { ate: string; rotulo: string; total: number; itens: VencimentoAPagar[] };
