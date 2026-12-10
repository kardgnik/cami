import { describe, expect, it } from "vitest";
import {
  chaveTelefone,
  dataDoDiaDeCobranca,
  encontrarJogador,
  interpretarPlanilha,
  lerCSV,
  mesmoTelefone,
  nomeParecido,
  type LinhaPlanilha,
} from "./importar-vencimentos";

// nomes e telefones inventados, no mesmo formato da planilha de cobranças
const PLANILHA = `ID do Cliente,Nome do Cliente,Contato Principal,E-mail,Dia da cobrança,Link para Detalhes,Coluna 1
C001,Ana Teste,11 96085-0001,,1,,
C002,"Bruno
",31 9940-0002,BRUNO@EX.COM,15,pagou nov e dez,
C003,Carla (grupo fechado),1 (224) 253-0003,,23/01/27,plano anual,chamar em fev
,,,,,,
ANOTAÇÕES:,Fulano,85 9986-0004,,tem 6 meses em haver,,
`;

describe("lerCSV e interpretarPlanilha", () => {
  it("lê aspas com quebra de linha e ponto e vírgula", () => {
    expect(lerCSV('a;"b;c";"d""e"\n1;2;3')).toEqual([["a", "b;c", 'd"e'], ["1", "2", "3"]]);
    expect(lerCSV("﻿x,y\r\n1,2\r\n")).toEqual([["x", "y"], ["1", "2"]]);
  });
  it("acha as colunas, ignora linhas vazias e anotações", () => {
    const { linhas, erro } = interpretarPlanilha(PLANILHA);
    expect(erro).toBeUndefined();
    expect(linhas.map((l) => [l.linha, l.codigo, l.nome, l.dia])).toEqual([
      [2, "C001", "Ana Teste", "1"],
      [3, "C002", "Bruno", "15"],
      [4, "C003", "Carla (grupo fechado)", "23/01/27"],
    ]);
    expect(linhas[1].email).toBe("bruno@ex.com");
    expect(linhas[1].notas).toEqual(["pagou nov e dez"]);
    expect(linhas[2].notas).toEqual(["plano anual", "chamar em fev"]);
  });
  it("sem coluna de dia avisa", () => {
    expect(interpretarPlanilha("Nome,Telefone\nAna,1199").erro).toMatch(/dia da cobrança/);
  });
});

describe("dataDoDiaDeCobranca", () => {
  const hoje = "2026-12-10";
  it("só o dia: a próxima ocorrência", () => {
    expect(dataDoDiaDeCobranca("15", hoje)).toEqual({ data: "2026-12-15", soDia: true });
    expect(dataDoDiaDeCobranca("10", hoje)).toEqual({ data: "2026-12-10", soDia: true });
    expect(dataDoDiaDeCobranca("5", hoje)).toEqual({ data: "2027-01-05", soDia: true });
    // dia 30/31 vai para um mês que tenha esse dia
    expect(dataDoDiaDeCobranca("31", "2027-01-31")?.data).toBe("2027-01-31");
    expect(dataDoDiaDeCobranca("30", "2027-02-01")?.data).toBe("2027-03-30");
    expect(dataDoDiaDeCobranca("0", hoje)).toBeNull();
    expect(dataDoDiaDeCobranca("32", hoje)).toBeNull();
  });
  it("dia/mês e data completa", () => {
    expect(dataDoDiaDeCobranca("10/01", hoje)).toEqual({ data: "2027-01-10", soDia: false });
    expect(dataDoDiaDeCobranca("15/12", hoje)).toEqual({ data: "2026-12-15", soDia: false });
    expect(dataDoDiaDeCobranca("23/01/27", hoje)).toEqual({ data: "2027-01-23", soDia: false });
    expect(dataDoDiaDeCobranca("05/08/2027", hoje)).toEqual({ data: "2027-08-05", soDia: false });
    expect(dataDoDiaDeCobranca("31/02/27", hoje)).toBeNull();
    expect(dataDoDiaDeCobranca("tem 6 meses", hoje)).toBeNull();
  });
});

describe("cruzamento", () => {
  it("telefone com ou sem +55, 9 extra e DDD", () => {
    expect(chaveTelefone("+55 (11) 96085-0001")).toEqual({ ddd: "11", numero: "60850001" });
    expect(mesmoTelefone("31 9940-0002", "(31) 99940-0002")).toBe(true);
    expect(mesmoTelefone("31 9940-0002", "+55 31 9 9940-0002")).toBe(true);
    expect(mesmoTelefone("31 9940-0002", "41 99940-0002")).toBe(false);
    expect(mesmoTelefone("31 9940-0002", "99940-0002")).toBe(true);
  });
  it("nomes parecidos", () => {
    expect(nomeParecido("Gabriel A. F Moraes", "Gabriel Moraes")).toBe(true);
    expect(nomeParecido("Vinícius Barbosa Bustamante Sa", "Vinicius Bustamante")).toBe(true);
    expect(nomeParecido("Raylan", "Raylan Souza")).toBe(true);
    expect(nomeParecido("Pedro Castro", "Pedro Ivo")).toBe(false);
    expect(nomeParecido("Lucas Lima", "Lucas Cardoso")).toBe(false);
  });
  const linha = (p: Partial<LinhaPlanilha>): LinhaPlanilha => ({
    linha: 2, codigo: "", nome: "X", telefone: "", email: "", dia: "10", notas: [], ...p,
  });
  const jogadores = [
    { id: 1, nome: "Ana Teste", telefone: "(11) 96085-0001", email: null },
    { id: 2, nome: "Bruno Souza", telefone: "21 90000-0000", email: "bruno@ex.com" },
    { id: 3, nome: "Pedro Ivo", telefone: "11 90000-0003", email: null },
    { id: 4, nome: "Pedro Castro", telefone: "11 90000-0004", email: null },
    { id: 5, nome: "Lucas Lima", telefone: "27 90000-0005", email: null },
    { id: 6, nome: "Lucas Lima", telefone: "27 90000-0006", email: null },
  ];
  it("por telefone, e-mail e nome", () => {
    expect(encontrarJogador(linha({ nome: "Ana", telefone: "11 96085-0001" }), jogadores)).toEqual({ jogadorId: 1, por: "telefone", certeza: true });
    expect(encontrarJogador(linha({ nome: "B", email: "bruno@ex.com" }), jogadores)).toEqual({ jogadorId: 2, por: "e-mail", certeza: true });
    expect(encontrarJogador(linha({ nome: "pedro ivo" }), jogadores)).toEqual({ jogadorId: 3, por: "nome", certeza: true });
    expect(encontrarJogador(linha({ nome: "Bruno S." }), jogadores)).toEqual({ jogadorId: 2, por: "nome parecido", certeza: false });
  });
  it("homônimos sem telefone: não escolhe; com telefone: escolhe", () => {
    expect(encontrarJogador(linha({ nome: "Lucas Lima" }), jogadores)).toEqual({ ambiguo: [5, 6] });
    expect(encontrarJogador(linha({ nome: "Lucas Lima", telefone: "27 0000-0006" }), jogadores)).toMatchObject({ jogadorId: 6 });
  });
  it("não encontrado", () => {
    expect(encontrarJogador(linha({ nome: "Zé Ninguém", telefone: "11 91111-1111" }), jogadores)).toBeNull();
  });
});
