/**
 * Importação dos vencimentos do Pix a partir de uma planilha (CSV exportado do Google
 * Planilhas ou do Excel). Lê as linhas, interpreta o "dia da cobrança" e procura cada
 * cliente entre os jogadores cadastrados (telefone, e-mail ou nome). Nada aqui grava no
 * banco: a tela mostra a prévia e só aplica o que o gerente confirmar.
 */
import { somarMesesNaData } from "./vencimento";

// ---------- CSV ----------

/** Lê um CSV (vírgula ou ponto e vírgula), com aspas, aspas duplicadas e quebra de linha dentro de aspas. */
export function lerCSV(texto: string): string[][] {
  const limpo = texto.replace(/^﻿/, "");
  const primeira = limpo.split(/\r?\n/, 1)[0] ?? "";
  const sep = (primeira.match(/;/g)?.length ?? 0) > (primeira.match(/,/g)?.length ?? 0) ? ";" : ",";
  const linhas: string[][] = [];
  let linha: string[] = [];
  let campo = "";
  let aspas = false;
  for (let i = 0; i < limpo.length; i++) {
    const c = limpo[i];
    if (aspas) {
      if (c === '"' && limpo[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) {
      linha.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && limpo[i + 1] === "\n") i++;
      linha.push(campo);
      linhas.push(linha);
      linha = [];
      campo = "";
    } else campo += c;
  }
  if (campo !== "" || linha.length) {
    linha.push(campo);
    linhas.push(linha);
  }
  return linhas;
}

export function normalizarTexto(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ") // "Henrique (grupo fechado)" -> "henrique"
    .replace(/[^a-z0-9@._ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type LinhaPlanilha = {
  /** Número da linha na planilha (como o Google Planilhas e o Excel contam), para a pessoa achar. */
  linha: number;
  codigo: string;
  nome: string;
  telefone: string;
  email: string;
  dia: string;
  /** Demais colunas preenchidas (anotações). */
  notas: string[];
};

const COLUNAS = {
  codigo: /^(id|codigo|cod)\b/,
  nome: /nome/,
  telefone: /(contato|telefone|celular|whats|fone)/,
  email: /mail/,
  dia: /(dia|vencimento|cobranca)/,
};

/** Acha as colunas pelo cabeçalho e devolve as linhas com nome e dia da cobrança. */
export function interpretarPlanilha(texto: string): { linhas: LinhaPlanilha[]; erro?: string } {
  const tabela = lerCSV(texto);
  const iCab = tabela.findIndex((l) => l.some((c) => COLUNAS.nome.test(normalizarTexto(c))));
  if (iCab < 0) return { linhas: [], erro: "Não achei o cabeçalho: a planilha precisa de uma coluna com \"Nome\"." };
  const cab = tabela[iCab].map(normalizarTexto);
  const col = (re: RegExp, exceto: number[] = []) => cab.findIndex((c, i) => re.test(c) && !exceto.includes(i));
  const nome = col(COLUNAS.nome);
  const codigo = col(COLUNAS.codigo, [nome]);
  const telefone = col(COLUNAS.telefone, [nome]);
  const email = col(COLUNAS.email);
  const dia = col(COLUNAS.dia, [nome, telefone, email]);
  if (dia < 0) return { linhas: [], erro: "Não achei a coluna do dia da cobrança (ex.: \"Dia da cobrança\")." };
  const usadas = new Set([codigo, nome, telefone, email, dia]);
  const linhas: LinhaPlanilha[] = [];
  for (let i = iCab + 1; i < tabela.length; i++) {
    const l = tabela[i];
    const pega = (j: number) => (j >= 0 ? (l[j] ?? "").replace(/\s+/g, " ").trim() : "");
    const n = pega(nome);
    const d = pega(dia);
    // linhas vazias e anotações soltas (sem dia ou sem nome) ficam de fora
    if (n && d && !/^anota/i.test(normalizarTexto(pega(0)))) {
      linhas.push({
        linha: i + 1,
        codigo: pega(codigo),
        nome: n,
        telefone: pega(telefone),
        email: pega(email).toLowerCase(),
        dia: d,
        notas: l.map((_, j) => (usadas.has(j) ? "" : pega(j))).filter(Boolean),
      });
    }
  }
  return { linhas };
}

// ---------- Datas ----------

function iso(ano: number, mes: number, dia: number): string | null {
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return d.toISOString().slice(0, 10);
}

/**
 * Converte o "dia da cobrança" da planilha numa data de vencimento:
 * - "15" (só o dia): o próximo dia 15 a partir de hoje (num mês que tenha esse dia, para
 *   o 29/30/31 não virar 28 nos meses seguintes);
 * - "10/01" (dia/mês): a próxima vez que essa data chega;
 * - "23/01/27" ou "23/01/2027": a própria data.
 */
export function dataDoDiaDeCobranca(texto: string, hojeISO: string): { data: string; soDia: boolean } | null {
  const t = texto.trim();
  const [ah, mh] = hojeISO.split("-").map(Number);
  let m = t.match(/^(\d{1,2})$/);
  if (m) {
    const dia = Number(m[1]);
    if (dia < 1 || dia > 31) return null;
    for (let k = 0; k < 14; k++) {
      const base = somarMesesNaData(`${ah}-${String(mh).padStart(2, "0")}-01`, k);
      const data = iso(Number(base.slice(0, 4)), Number(base.slice(5, 7)), dia);
      if (data && data >= hojeISO) return { data, soDia: true };
    }
    return null;
  }
  m = t.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (m) {
    const dia = Number(m[1]);
    const mes = Number(m[2]);
    for (const ano of [ah, ah + 1, ah + 2, ah + 3, ah + 4]) {
      const data = iso(ano, mes, dia);
      if (data && data >= hojeISO) return { data, soDia: false };
    }
    return null;
  }
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (m) {
    const ano = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const data = iso(ano, Number(m[2]), Number(m[1]));
    return data ? { data, soDia: false } : null;
  }
  return null;
}

// ---------- Cruzamento com os jogadores ----------

/** DDD + 8 últimos dígitos (o 9 extra do celular e o +55 não atrapalham). Sem DDD: só os 8 dígitos. */
export function chaveTelefone(t: string): { ddd: string | null; numero: string } | null {
  let d = t.replace(/\D/g, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  if (d.length >= 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length < 8) return null;
  return { ddd: d.length >= 10 ? d.slice(0, 2) : null, numero: d.slice(-8) };
}

export function mesmoTelefone(a: string, b: string): boolean {
  const x = chaveTelefone(a);
  const y = chaveTelefone(b);
  if (!x || !y || x.numero !== y.numero) return false;
  return !x.ddd || !y.ddd || x.ddd === y.ddd;
}

const PARTICULAS = new Set(["de", "da", "do", "das", "dos", "e"]);
function palavras(nome: string): string[] {
  return normalizarTexto(nome)
    .replace(/\./g, " ") // abreviações: "Gabriel A. F Moraes"
    .split(" ")
    .filter((p) => p.length > 1 && !PARTICULAS.has(p));
}

/** Nomes parecidos: mesmo primeiro nome e, se os dois tiverem sobrenome, algum sobrenome em comum. */
export function nomeParecido(a: string, b: string): boolean {
  const x = palavras(a);
  const y = palavras(b);
  if (!x.length || !y.length || x[0] !== y[0]) return false;
  if (x.length === 1 || y.length === 1) return true;
  return x.slice(1).some((p) => y.slice(1).includes(p));
}

export type JogadorParaCruzar = { id: number; nome: string; telefone: string; email: string | null };
export type Encontro = { jogadorId: number; por: "telefone" | "e-mail" | "nome" | "nome parecido"; certeza: boolean };

/**
 * Procura o jogador da linha. Telefone, e-mail e nome igual são confiáveis; nome só
 * parecido entra como sugestão (a pessoa confere). Mais de um candidato do mesmo nível:
 * desempata pelo nome; se continuar empatado, não escolhe.
 */
export function encontrarJogador(l: LinhaPlanilha, jogadores: JogadorParaCruzar[]): Encontro | { ambiguo: number[] } | null {
  const nomeIgual = (j: JogadorParaCruzar) => normalizarTexto(j.nome) === normalizarTexto(l.nome);
  const niveis: [Encontro["por"], (j: JogadorParaCruzar) => boolean][] = [
    ["telefone", (j) => !!l.telefone && mesmoTelefone(l.telefone, j.telefone)],
    ["e-mail", (j) => !!l.email && !!j.email && j.email.toLowerCase() === l.email],
    ["nome", nomeIgual],
    ["nome parecido", (j) => nomeParecido(l.nome, j.nome)],
  ];
  for (const [por, teste] of niveis) {
    let achados = jogadores.filter(teste);
    if (achados.length > 1) {
      const desempate = achados.filter((j) => nomeIgual(j) || nomeParecido(l.nome, j.nome));
      if (desempate.length) achados = desempate;
    }
    if (achados.length === 1) return { jogadorId: achados[0].id, por, certeza: por !== "nome parecido" };
    if (achados.length > 1) return { ambiguo: achados.map((j) => j.id) };
  }
  return null;
}
