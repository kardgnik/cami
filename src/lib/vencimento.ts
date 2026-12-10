/**
 * Data de vencimento das assinaturas (base para a cobrança). Por enquanto só vale para
 * quem paga por Pix. A data informada é o primeiro vencimento; os seguintes caem no mesmo
 * dia a cada período do plano (todo mês, a cada 3 meses...). Em meses mais curtos, o
 * vencimento vai para o último dia (31 → 28/02 → 31/03).
 */

/** O método de pagamento é Pix? Pelo nome cadastrado ("Pix", "PIX", "Pix (chave CNPJ)"...). */
export function ehPix(nomeMetodo: string): boolean {
  return /\bpix\b/i.test(nomeMetodo.normalize("NFD").replace(/[̀-ͯ]/g, ""));
}

/** `baseISO` + `meses` meses, mantendo o dia (ou o último dia do mês, se não existir). */
export function somarMesesNaData(baseISO: string, meses: number): string {
  const [ano, mes, dia] = baseISO.split("-").map(Number);
  const ultimo = new Date(Date.UTC(ano, mes - 1 + meses + 1, 0)).getUTCDate();
  return new Date(Date.UTC(ano, mes - 1 + meses, Math.min(dia, ultimo))).toISOString().slice(0, 10);
}

/**
 * Próximo vencimento a partir de hoje (inclusive): o primeiro vencimento, se ainda não
 * chegou, ou o primeiro da série que cai hoje ou depois.
 */
export function proximoVencimento(vencimentoISO: string, mesesPorPeriodo: number, hojeISO: string): string {
  if (vencimentoISO >= hojeISO) return vencimentoISO;
  const [a0, m0] = vencimentoISO.split("-").map(Number);
  const [a1, m1] = hojeISO.split("-").map(Number);
  // começa um período antes do mês de hoje e avança até alcançar hoje
  let k = Math.max(0, Math.floor(((a1 - a0) * 12 + (m1 - m0)) / mesesPorPeriodo) - 1);
  let data = somarMesesNaData(vencimentoISO, k * mesesPorPeriodo);
  while (data < hojeISO) data = somarMesesNaData(vencimentoISO, ++k * mesesPorPeriodo);
  return data;
}

/** Dias de `deISO` até `ateISO` (0 = mesmo dia). */
export function diasAte(deISO: string, ateISO: string): number {
  return Math.round((Date.parse(`${ateISO}T00:00:00Z`) - Date.parse(`${deISO}T00:00:00Z`)) / 86_400_000);
}

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

/** "Todo dia 10", "A cada 3 meses, no dia 10"... (com o ajuste de fim de mês). */
export function descreverRecorrencia(vencimentoISO: string, mesesPorPeriodo: number): string {
  const dia = Number(vencimentoISO.slice(8, 10));
  const quando = dia > 28 ? `no dia ${dia} (ou no último dia do mês)` : `no dia ${dia}`;
  if (mesesPorPeriodo === 1) return dia > 28 ? `Todo mês, ${quando}` : `Todo dia ${dia}`;
  if (mesesPorPeriodo === 12) return `Todo ano, ${quando} de ${MESES[Number(vencimentoISO.slice(5, 7)) - 1]}`;
  return `A cada ${mesesPorPeriodo} meses, ${quando}`;
}

export type SituacaoVencimento =
  | { falta: true }
  | { falta: false; recorrencia: string; proximo: string; dias: number };

/**
 * Vencimento de uma assinatura vista em `hojeISO`: null quando não se aplica (não é Pix ou
 * está cancelada), `falta` quando é Pix e ainda não tem data, ou o próximo vencimento.
 */
export function situacaoDoVencimento(
  a: { metodo: string; vencimento: Date | null; mesesPorPeriodo: number; cancelada: boolean },
  hojeISO: string,
): SituacaoVencimento | null {
  if (a.cancelada || !ehPix(a.metodo)) return null;
  if (!a.vencimento) return { falta: true };
  const base = a.vencimento.toISOString().slice(0, 10);
  const proximo = proximoVencimento(base, a.mesesPorPeriodo, hojeISO);
  return { falta: false, recorrencia: descreverRecorrencia(base, a.mesesPorPeriodo), proximo, dias: diasAte(hojeISO, proximo) };
}
