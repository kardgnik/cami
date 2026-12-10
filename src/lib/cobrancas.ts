/**
 * Cobranças das assinaturas por Pix. A data de vencimento da assinatura abre uma série
 * (a cada período do plano, ver lib/vencimento.ts); cada data da série é cobrada e paga
 * uma vez. Aqui fica a regra de qual vencimento está em aberto e a mensagem de cobrança.
 */
import { diasAte, somarMesesNaData } from "./vencimento";

/** A partir de quantos dias antes do vencimento a assinatura aparece como "a cobrar". */
export const DIAS_PARA_COBRAR = 5;

/** k-ésima data da série (0 = a data base). Sempre a partir da base, para o dia 31 não virar 28 de vez. */
export function dataDaSerie(baseISO: string, meses: number, k: number): string {
  return somarMesesNaData(baseISO, k * meses);
}

/** Menor k com dataDaSerie(k) >= `iso` (0 se `iso` vem antes da base). */
export function indiceAPartirDe(baseISO: string, meses: number, iso: string): number {
  if (iso <= baseISO) return 0;
  const [a0, m0] = baseISO.split("-").map(Number);
  const [a1, m1] = iso.split("-").map(Number);
  let k = Math.max(0, Math.floor(((a1 - a0) * 12 + (m1 - m0)) / meses) - 1);
  while (dataDaSerie(baseISO, meses, k) < iso) k++;
  return k;
}

/**
 * Data da série mais próxima de `iso`. Usada para casar um pagamento com a série mesmo se
 * a data de vencimento da assinatura for ajustada depois (ex.: do dia 10 para o dia 12).
 */
export function dataDaSerieMaisProxima(baseISO: string, meses: number, iso: string): string {
  const k = indiceAPartirDe(baseISO, meses, iso);
  const depois = dataDaSerie(baseISO, meses, k);
  if (k === 0) return depois;
  const antes = dataDaSerie(baseISO, meses, k - 1);
  return diasAte(antes, iso) < diasAte(iso, depois) ? antes : depois;
}

export type EstadoCobranca = "atrasado" | "hoje" | "a-cobrar" | "em-dia";

export type SituacaoCobranca = {
  /** Vencimento em aberto (o primeiro não pago a partir do vencimento atual). */
  vencimento: string;
  /** Dias até o vencimento (negativo = atrasado). */
  dias: number;
  estado: EstadoCobranca;
  /** Último vencimento pago (para "pago até"). */
  pagoAte: string | null;
};

/**
 * Qual vencimento está em aberto hoje. Começa pelo vencimento do período atual (o último
 * que já chegou; antes do primeiro, o primeiro) e pula os já pagos — quem paga adiantado
 * fica em dia até o vencimento seguinte ao último pago. Vencimentos de antes do período
 * atual não são cobrados aqui (para isso há o status "inadimplente" da assinatura).
 */
export function situacaoDaCobranca(
  baseISO: string,
  meses: number,
  pagos: string[],
  hojeISO: string,
): SituacaoCobranca {
  const pagas = new Set(pagos.map((p) => dataDaSerieMaisProxima(baseISO, meses, p)));
  let k = indiceAPartirDe(baseISO, meses, hojeISO);
  if (k > 0 && dataDaSerie(baseISO, meses, k) > hojeISO) k--; // o período atual começou no vencimento anterior
  let vencimento = dataDaSerie(baseISO, meses, k);
  for (let i = 0; i < 120 && pagas.has(vencimento); i++) vencimento = dataDaSerie(baseISO, meses, ++k);
  const dias = diasAte(hojeISO, vencimento);
  const estado: EstadoCobranca = dias < 0 ? "atrasado" : dias === 0 ? "hoje" : dias <= DIAS_PARA_COBRAR ? "a-cobrar" : "em-dia";
  const pagoAte = [...pagas].sort().at(-1) ?? null;
  return { vencimento, dias, estado, pagoAte };
}

// ---------- Mensagem ----------

export const MENSAGEM_PADRAO = [
  "Olá, {nome}! Tudo bem?",
  "",
  "Passando para lembrar da sua assinatura {plano}: {valor}, com vencimento em {vencimento}.",
  "",
  "Pix copia e cola:",
  "{pix}",
  "",
  "Qualquer dúvida, é só chamar. Obrigado!",
].join("\n");

export const VARIAVEIS_MENSAGEM = ["{nome}", "{plano}", "{valor}", "{vencimento}", "{pix}"];

/** Troca as variáveis da mensagem. {nome} é o primeiro nome. */
export function montarMensagem(
  modelo: string | null | undefined,
  v: { nome: string; plano: string; valor: string; vencimento: string; pix: string },
): string {
  const primeiroNome = v.nome.trim().split(/\s+/)[0] ?? "";
  const valores: Record<string, string> = { ...v, nome: primeiroNome };
  return (modelo?.trim() ? modelo : MENSAGEM_PADRAO).replace(/\{(nome|plano|valor|vencimento|pix)\}/g, (_, k) => valores[k]);
}

/**
 * Link do WhatsApp com a mensagem pronta. Telefone brasileiro com DDD (10 ou 11 dígitos)
 * ganha o 55; com "+" na frente, vale como está (número de outro país). Sem número válido: null.
 */
export function linkWhatsApp(telefone: string, mensagem: string): string | null {
  const internacional = telefone.trim().startsWith("+");
  let d = telefone.replace(/\D/g, "");
  if (!internacional) {
    if (d.length >= 11 && d.startsWith("0")) d = d.slice(1);
    if (d.length === 10 || d.length === 11) d = `55${d}`;
  }
  if (internacional ? d.length < 10 || d.length > 15 : d.length < 12 || d.length > 13) return null;
  return `https://wa.me/${d}?text=${encodeURIComponent(mensagem)}`;
}

/**
 * Nome dos planos de uma cobrança que junta mais de uma assinatura do mesmo jogador
 * (vencendo no mesmo dia): "Mensal", "Mensal + Especial", "Mensal (2 assinaturas)".
 */
export function descreverPlanos(nomes: string[]): string {
  const contagem = new Map<string, number>();
  for (const n of nomes) contagem.set(n, (contagem.get(n) ?? 0) + 1);
  return [...contagem.entries()].map(([n, q]) => (q > 1 ? `${n} (${q} assinaturas)` : n)).join(" + ");
}

/** Junta as assinaturas do mesmo jogador que vencem no mesmo dia: uma cobrança só, com o valor somado. */
export function agruparPorJogadorEVencimento<T extends { jogadorId: number; vencimento: string }>(itens: T[]): T[][] {
  const grupos = new Map<string, T[]>();
  for (const i of itens) {
    const chave = `${i.jogadorId}|${i.vencimento}`;
    grupos.set(chave, [...(grupos.get(chave) ?? []), i]);
  }
  return [...grupos.values()];
}

/**
 * Os próximos `n` vencimentos em aberto a partir do atual (o de `situacaoDaCobranca`),
 * pulando os já pagos: o que dá para marcar como pago de uma vez (pagamento de vários meses).
 */
export function proximosEmAberto(baseISO: string, meses: number, pagos: string[], hojeISO: string, n: number): string[] {
  const pagas = new Set(pagos.map((p) => dataDaSerieMaisProxima(baseISO, meses, p)));
  const primeiro = situacaoDaCobranca(baseISO, meses, pagos, hojeISO).vencimento;
  let k = indiceAPartirDe(baseISO, meses, primeiro);
  const lista: string[] = [];
  for (let i = 0; lista.length < n && i < n + 120; i++, k++) {
    const data = dataDaSerie(baseISO, meses, k);
    if (!pagas.has(data)) lista.push(data);
  }
  return lista;
}
