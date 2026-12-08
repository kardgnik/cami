import { describe, expect, it } from "vitest";
import {
  assinaturaSchema,
  jogadorSchema,
  loginSchema,
  membroEquipeSchema,
  mestreCriarSchema,
  mesaSchema,
  mestreEditarSchema,
  planoSchema,
  taxaEntidadeSchema,
  trocarSenhaSchema,
  validar,
} from "./validations";

function fd(obj: Record<string, string | string[]>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(obj)) {
    if (Array.isArray(v)) v.forEach((x) => f.append(k, x));
    else f.set(k, v);
  }
  return f;
}

describe("validações", () => {
  it("converte taxas digitadas em pt-BR", () => {
    const r = validar(taxaEntidadeSchema, fd({ nome: " Hotmart ", taxaPercentualBp: "4,99", taxaFixaCentavos: "0,40" }));
    expect(r).toEqual({ ok: true, dados: { nome: "Hotmart", taxaPercentualBp: 499, taxaFixaCentavos: 40 } });
  });

  it("rejeita percentual acima de 100% e devolve o que foi digitado", () => {
    const r = validar(taxaEntidadeSchema, fd({ nome: "X", taxaPercentualBp: "150", taxaFixaCentavos: "0" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.estado.valores?.taxaPercentualBp).toBe("150");
  });

  it("plano exige valor positivo e limite de mesas", () => {
    expect(validar(planoSchema, fd({ nome: "B", valorCentavos: "0", periodicidade: "MENSAL", limiteMesas: "1" })).ok).toBe(false);
    const r = validar(planoSchema, fd({ nome: "B", valorCentavos: "100", periodicidade: "MENSAL", limiteMesas: "2" }));
    expect(r.ok && r.dados.limiteMesas).toBe(2);
  });

  it("assinatura lê mesas de checkboxes (mesaIds[]) sem duplicar", () => {
    const base = { planoId: "1", plataformaId: "2", metodoPagamentoId: "3", status: "ATIVO", dataInicio: "2026-11-03" };
    const r = validar(assinaturaSchema, fd({ ...base, "mesaIds[]": ["4", "5", "4"] }));
    expect(r.ok && r.dados.mesaIds).toEqual([4, 5]);
    const vazio = validar(assinaturaSchema, fd(base));
    expect(vazio.ok && vazio.dados.mesaIds).toEqual([]);
  });

  it("mesa: mestre e valor por sessão são opcionais", () => {
    const r = validar(
      mesaSchema,
      fd({ nome: "Mesa 1", tipoMesaId: "1", mestreId: "", valorSessaoCentavos: "", sessoesPorMes: "2", capacidade: "6" }),
    );
    expect(r.ok && r.dados).toMatchObject({ mestreId: null, valorSessaoCentavos: null, sessoesPorMes: 2, capacidade: 6 });
    const comValor = validar(
      mesaSchema,
      fd({ nome: "Mesa 2", tipoMesaId: "1", mestreId: "3", valorSessaoCentavos: "40,00", sessoesPorMes: "4", capacidade: "6" }),
    );
    expect(comValor.ok && comValor.dados).toMatchObject({ mestreId: 3, valorSessaoCentavos: 4_000 });
  });

  it("mestre: senha vazia na edição mantém a atual; curta é rejeitada", () => {
    const base = { nome: "M", usuario: "mestre.m" };
    const r = validar(mestreEditarSchema, fd({ ...base, senha: "" }));
    expect(r.ok && r.dados.senha).toBeNull();
    const curta = validar(mestreEditarSchema, fd({ ...base, senha: "123" }));
    expect(curta.ok).toBe(false);
    if (!curta.ok) expect(curta.estado.valores?.senha).toBeUndefined();
  });

  it("troca de senha exige confirmação igual", () => {
    const r = validar(trocarSenhaSchema, fd({ senhaAtual: "a", novaSenha: "12345678", confirmacao: "87654321" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.estado.erros?.confirmacao).toBeDefined();
  });
});

describe("login por usuário", () => {
  it("usuário do mestre: minúsculo, sem espaços nem acentos", () => {
    const ok = validar(mestreCriarSchema, fd({ nome: "Rafael", usuario: " Rafa.Mestre_1 ", senha: "12345678" }));
    expect(ok.ok && ok.dados.usuario).toBe("rafa.mestre_1");
    expect(ok.ok && ok.dados.email).toBeNull();
    for (const ruim of ["ra", "rafa mestre", "joão", "a".repeat(41)]) {
      const r = validar(mestreCriarSchema, fd({ nome: "R", usuario: ruim, senha: "12345678" }));
      expect(r.ok, ruim).toBe(false);
    }
  });

  it("login normaliza o usuário", () => {
    const r = validar(loginSchema, fd({ usuario: " Admin ", senha: "x" }));
    expect(r.ok && r.dados.usuario).toBe("admin");
  });
});

describe("jogador", () => {
  it("telefone obrigatório, e-mail opcional", () => {
    const r = validar(jogadorSchema, fd({ nome: "Ana", telefone: "(11) 99999-0000", email: "" }));
    expect(r.ok && r.dados).toMatchObject({ telefone: "(11) 99999-0000", email: null });
    const semTel = validar(jogadorSchema, fd({ nome: "Ana", telefone: "" }));
    expect(semTel.ok).toBe(false);
    if (!semTel.ok) expect(semTel.estado.erros?.telefone).toBeDefined();
    expect(validar(jogadorSchema, fd({ nome: "Ana", telefone: "123" })).ok).toBe(false);
    expect(validar(jogadorSchema, fd({ nome: "Ana", telefone: "11999990000", email: "nao-e-email" })).ok).toBe(false);
  });
});

describe("tipos de sessão", () => {
  it("oneshot exige nome e ignora a mesa", async () => {
    const { sessaoSchema } = await import("./validations");
    const r = validar(sessaoSchema, fd({ tipo: "ONESHOT", mesaId: "3", nomeOneshot: "A Cripta", data: "2026-11-03" }));
    expect(r.ok && r.dados).toMatchObject({ mesaId: null, nomeOneshot: "A Cripta", dataReferencia: null });
    const semNome = validar(sessaoSchema, fd({ tipo: "ONESHOT", data: "2026-11-03" }));
    expect(!semNome.ok && semNome.estado.erros?.nomeOneshot).toBeTruthy();
  });

  it("demais tipos exigem mesa", async () => {
    const { sessaoSchema } = await import("./validations");
    for (const tipo of ["NORMAL", "EXTRA", "DUPLA"]) {
      const r = validar(sessaoSchema, fd({ tipo, mesaId: "", data: "2026-11-03" }));
      expect(!r.ok && r.estado.erros?.mesaId, tipo).toBeTruthy();
    }
    const ok = validar(sessaoSchema, fd({ tipo: "DUPLA", mesaId: "2", nomeOneshot: "x", data: "2026-11-03" }));
    expect(ok.ok && ok.dados).toMatchObject({ mesaId: 2, nomeOneshot: null });
  });

  it("reposição exige a data reposta, diferente da data realizada", async () => {
    const { sessaoSchema } = await import("./validations");
    const base = { tipo: "REPOSICAO", mesaId: "1", data: "2026-11-10" };
    expect(validar(sessaoSchema, fd(base)).ok).toBe(false);
    expect(validar(sessaoSchema, fd({ ...base, dataReferencia: "2026-11-10" })).ok).toBe(false);
    const ok = validar(sessaoSchema, fd({ ...base, dataReferencia: "2026-11-03" }));
    expect(ok.ok && ok.dados.dataReferencia?.toISOString()).toBe("2026-11-03T00:00:00.000Z");
    const normal = validar(sessaoSchema, fd({ tipo: "NORMAL", mesaId: "1", data: "2026-11-10", dataReferencia: "2026-11-03" }));
    expect(normal.ok && normal.dados.dataReferencia).toBeNull();
  });

  it("adiantamento exige a data prevista, depois da data em que aconteceu", async () => {
    const { sessaoSchema } = await import("./validations");
    const base = { tipo: "ADIANTAMENTO", mesaId: "1", data: "2026-11-10" };
    const sem = validar(sessaoSchema, fd(base));
    expect(!sem.ok && sem.estado.erros?.dataReferencia).toEqual(["Informe a data em que a sessão aconteceria."]);
    expect(validar(sessaoSchema, fd({ ...base, dataReferencia: "2026-11-10" })).ok).toBe(false);
    expect(validar(sessaoSchema, fd({ ...base, dataReferencia: "2026-11-03" })).ok).toBe(false);
    // a data prevista pode estar no futuro
    const ok = validar(sessaoSchema, fd({ ...base, dataReferencia: "2027-01-15" }));
    expect(ok.ok && ok.dados.dataReferencia?.toISOString()).toBe("2027-01-15T00:00:00.000Z");
  });
});

describe("novos campos", () => {
  it("plano: grupo fechado vem da caixa de seleção", () => {
    const base = { nome: "G", valorCentavos: "500", periodicidade: "MENSAL", limiteMesas: "1" };
    const sem = validar(planoSchema, fd(base));
    expect(sem.ok && sem.dados.grupoFechado).toBe(false);
    const com = validar(planoSchema, fd({ ...base, grupoFechado: "on" }));
    expect(com.ok && com.dados.grupoFechado).toBe(true);
  });

  it("tipo de mesa pago por aluno exige o valor por aluno", async () => {
    const { tipoMesaSchema } = await import("./validations");
    const base = { nome: "English RPG", valorSessaoCentavos: "35,00" };
    const semValor = validar(tipoMesaSchema, fd({ ...base, pagamentoMestre: "POR_ALUNO", valorAlunoCentavos: "" }));
    expect(!semValor.ok && semValor.estado.erros?.valorAlunoCentavos).toBeTruthy();
    const ok = validar(tipoMesaSchema, fd({ ...base, pagamentoMestre: "POR_ALUNO", valorAlunoCentavos: "200" }));
    expect(ok.ok && ok.dados).toMatchObject({ pagamentoMestre: "POR_ALUNO", valorAlunoCentavos: 20_000, valorSessaoCentavos: 3_500 });
    const porSessao = validar(tipoMesaSchema, fd({ ...base, pagamentoMestre: "POR_SESSAO", valorAlunoCentavos: "" }));
    expect(porSessao.ok && porSessao.dados.valorAlunoCentavos).toBe(0);
  });

  it("mesa: dia da semana e valor por aluno são opcionais", () => {
    const base = { nome: "M", tipoMesaId: "1", mestreId: "", valorSessaoCentavos: "", sessoesPorMes: "2", capacidade: "6" };
    const vazio = validar(mesaSchema, fd({ ...base, diaSemana: "", valorAlunoCentavos: "" }));
    expect(vazio.ok && vazio.dados).toMatchObject({ diaSemana: null, valorAlunoCentavos: null });
    const cheio = validar(mesaSchema, fd({ ...base, diaSemana: "QUINTA", valorAlunoCentavos: "250,00" }));
    expect(cheio.ok && cheio.dados).toMatchObject({ diaSemana: "QUINTA", valorAlunoCentavos: 25_000 });
    expect(validar(mesaSchema, fd({ ...base, diaSemana: "FERIADO" })).ok).toBe(false);
  });

  it("mensalidade não pode ser registrada como sessão", async () => {
    const { sessaoSchema } = await import("./validations");
    expect(validar(sessaoSchema, fd({ tipo: "MENSALIDADE", mesaId: "1", data: "2026-11-01" })).ok).toBe(false);
  });
});

describe("assinatura com valor promocional", () => {
  const base = { planoId: "1", plataformaId: "2", metodoPagamentoId: "3", status: "ATIVO", dataInicio: "2026-11-16" };

  it("sem a caixa marcada, ignora os campos da promoção", async () => {
    const { assinaturaSchema } = await import("./validations");
    const r = validar(assinaturaSchema, fd({ ...base, valorPromocionalCentavos: "39,90", promocaoAte: "2027-05-15" }));
    expect(r.ok && r.dados).toMatchObject({ valorPromocionalCentavos: null, promocaoAte: null });
    expect(r.ok && "promocao" in r.dados).toBe(false);
  });

  it("com a caixa marcada, exige valor e data final não anterior ao início", async () => {
    const { assinaturaSchema } = await import("./validations");
    const ok = validar(assinaturaSchema, fd({ ...base, promocao: "on", valorPromocionalCentavos: "39,90", promocaoAte: "2027-05-15" }));
    expect(ok.ok && ok.dados.valorPromocionalCentavos).toBe(3_990);
    expect(ok.ok && ok.dados.promocaoAte?.toISOString()).toBe("2027-05-15T00:00:00.000Z");
    const semValor = validar(assinaturaSchema, fd({ ...base, promocao: "on", promocaoAte: "2027-05-15" }));
    expect(!semValor.ok && semValor.estado.erros?.valorPromocionalCentavos).toBeTruthy();
    const antes = validar(assinaturaSchema, fd({ ...base, promocao: "on", valorPromocionalCentavos: "39,90", promocaoAte: "2026-11-01" }));
    expect(!antes.ok && antes.estado.erros?.promocaoAte).toBeTruthy();
  });
});

describe("mesa com dois mestres", () => {
  const base = { nome: "M", tipoMesaId: "1", valorSessaoCentavos: "", sessoesPorMes: "2", capacidade: "6" };
  it("aceita dois mestres diferentes e recusa o mesmo duas vezes", () => {
    const ok = validar(mesaSchema, fd({ ...base, mestreId: "1", mestre2Id: "2" }));
    expect(ok.ok && ok.dados).toMatchObject({ mestreId: 1, mestre2Id: 2 });
    const igual = validar(mesaSchema, fd({ ...base, mestreId: "1", mestre2Id: "1" }));
    expect(!igual.ok && igual.estado.erros?.mestre2Id).toBeTruthy();
  });
  it("só o segundo preenchido vira o principal", () => {
    const r = validar(mesaSchema, fd({ ...base, mestreId: "", mestre2Id: "2" }));
    expect(r.ok && r.dados).toMatchObject({ mestreId: 2, mestre2Id: null });
  });
});

describe("faltas na sessão", () => {
  it("lê faltas[] sem duplicar e ignora em oneshot", async () => {
    const { sessaoSchema } = await import("./validations");
    const r = validar(sessaoSchema, fd({ tipo: "NORMAL", mesaId: "1", data: "2026-11-20", "faltas[]": ["3", "5", "3"] }));
    expect(r.ok && r.dados.faltas).toEqual([3, 5]);
    const sem = validar(sessaoSchema, fd({ tipo: "NORMAL", mesaId: "1", data: "2026-11-20" }));
    expect(sem.ok && sem.dados.faltas).toEqual([]);
    const one = validar(sessaoSchema, fd({ tipo: "ONESHOT", nomeOneshot: "X", data: "2026-11-20", "faltas[]": ["3"] }));
    expect(one.ok && one.dados.faltas).toEqual([]);
  });
});

describe("membroEquipeSchema", () => {
  it("salário em reais vira centavos; função e observações vazias viram null", () => {
    const r = validar(membroEquipeSchema, fd({ nome: " Felipe ", funcao: "", salarioCentavos: "1.500,50", observacoes: "" }));
    expect(r.ok && r.dados).toEqual({ nome: "Felipe", funcao: null, salarioCentavos: 150050, chavePix: null, observacoes: null });
  });
  it("exige salário maior que zero", () => {
    for (const salarioCentavos of ["", "0", "abc"]) {
      const r = validar(membroEquipeSchema, fd({ nome: "X", salarioCentavos }));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.estado.erros?.salarioCentavos?.length).toBeGreaterThan(0);
    }
  });
});
