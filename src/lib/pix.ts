/**
 * Pix "copia e cola" (BR Code estático, padrão EMV do Banco Central) com valor fixo.
 * Funções puras: geram o texto que vira QR code. Não fazem pagamento nenhum: o
 * pagamento acontece no app do banco de quem paga, que mostra o nome do recebedor
 * real (o da conta da chave) para conferir antes de confirmar.
 */

export type ChavePix = { tipo: "cpf" | "cnpj" | "telefone" | "email" | "aleatoria"; valor: string };

function cpfValido(d: string): boolean {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const digito = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10]);
}

/**
 * Normaliza a chave como foi digitada no cadastro do mestre. 11 dígitos sem formatação
 * podem ser CPF ou celular: vale CPF se os dígitos verificadores baterem, senão celular.
 * Devolve null se não parecer uma chave Pix.
 */
export function normalizarChavePix(texto: string | null | undefined): ChavePix | null {
  const t = (texto ?? "").trim();
  if (!t) return null;
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t)) return { tipo: "email", valor: t.toLowerCase() };
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t)) return { tipo: "aleatoria", valor: t.toLowerCase() };
  const digitos = t.replace(/\D/g, "");
  if (/^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(t) && cpfValido(digitos)) return { tipo: "cpf", valor: digitos };
  if (/^\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}$/.test(t) && digitos.length === 14) return { tipo: "cnpj", valor: digitos };
  if (digitos.length === 11 && /^\d+$/.test(t) && cpfValido(digitos)) return { tipo: "cpf", valor: digitos };
  // celular: com ou sem +55, com DDD
  const semPais = t.startsWith("+") ? digitos.replace(/^55/, "") : digitos.length === 13 ? digitos.replace(/^55/, "") : digitos;
  if (/^[1-9]{2}9?\d{8}$/.test(semPais)) return { tipo: "telefone", valor: `+55${semPais}` };
  return null;
}

/** CRC16-CCITT (polinômio 0x1021, valor inicial 0xFFFF), como pede o BR Code. */
export function crc16(texto: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(texto)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Campo EMV: id + tamanho (2 dígitos) + valor. */
function campo(id: string, valor: string): string {
  return id + String(valor.length).padStart(2, "0") + valor;
}

/** Texto em maiúsculas, sem acentos e só com caracteres aceitos, cortado no limite. */
function limpar(texto: string, limite: number): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .trim()
    .toUpperCase()
    .slice(0, limite);
}

/**
 * Monta o Pix copia e cola com valor. `nome` vai no campo do recebedor (o app do banco
 * mostra o titular real da chave); `cidade` é obrigatória no padrão, mas não é validada.
 */
export function pixCopiaECola({
  chave,
  valorCentavos,
  nome,
  cidade = "BRASIL",
  descricao,
}: {
  chave: ChavePix;
  valorCentavos: number;
  nome: string;
  cidade?: string;
  descricao?: string;
}): string {
  let conta = campo("00", "br.gov.bcb.pix") + campo("01", chave.valor);
  // descrição opcional; o campo da conta inteiro não pode passar de 99 caracteres
  const texto = descricao ? limpar(descricao, Math.min(40, 99 - conta.length - 4)) : "";
  if (texto) conta += campo("02", texto);
  const corpo =
    campo("00", "01") +
    campo("26", conta) +
    campo("52", "0000") +
    campo("53", "986") +
    campo("54", (valorCentavos / 100).toFixed(2)) +
    campo("58", "BR") +
    campo("59", limpar(nome, 25) || "RECEBEDOR") +
    campo("60", limpar(cidade, 15) || "BRASIL") +
    campo("62", campo("05", "***")) +
    "6304";
  return corpo + crc16(corpo);
}
