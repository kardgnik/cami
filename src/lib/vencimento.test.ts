import { describe, expect, it } from "vitest";
import { descreverRecorrencia, diasAte, ehPix, proximoVencimento, situacaoDoVencimento, somarMesesNaData } from "./vencimento";

describe("ehPix", () => {
  it("reconhece Pix pelo nome", () => {
    for (const n of ["Pix", "PIX", "pix", "Pix (CNPJ)", "Pagamento via Pix"]) expect(ehPix(n)).toBe(true);
    for (const n of ["Cartão de crédito", "Boleto", "Pixel", "Apix"]) expect(ehPix(n)).toBe(false);
  });
});

describe("somarMesesNaData", () => {
  it("mantém o dia e ajusta fim de mês", () => {
    expect(somarMesesNaData("2026-12-10", 1)).toBe("2027-01-10");
    expect(somarMesesNaData("2027-01-31", 1)).toBe("2027-02-28");
    expect(somarMesesNaData("2027-01-31", 2)).toBe("2027-03-31");
    expect(somarMesesNaData("2028-01-31", 1)).toBe("2028-02-29");
    expect(somarMesesNaData("2026-11-30", 3)).toBe("2027-02-28");
  });
});

describe("proximoVencimento", () => {
  it("primeiro vencimento ainda no futuro (ou hoje) é ele mesmo", () => {
    expect(proximoVencimento("2026-12-20", 1, "2026-12-10")).toBe("2026-12-20");
    expect(proximoVencimento("2026-12-10", 1, "2026-12-10")).toBe("2026-12-10");
  });
  it("mensal: o próximo dia do mês a partir de hoje", () => {
    expect(proximoVencimento("2026-10-05", 1, "2026-12-10")).toBe("2027-01-05");
    expect(proximoVencimento("2026-10-15", 1, "2026-12-10")).toBe("2026-12-15");
    expect(proximoVencimento("2026-10-10", 1, "2026-12-10")).toBe("2026-12-10");
  });
  it("dia 31 cai no último dia dos meses curtos sem perder o 31", () => {
    expect(proximoVencimento("2026-10-31", 1, "2027-02-01")).toBe("2027-02-28");
    expect(proximoVencimento("2026-10-31", 1, "2027-03-01")).toBe("2027-03-31");
  });
  it("trimestral e anual contam a partir do primeiro vencimento", () => {
    expect(proximoVencimento("2026-09-20", 3, "2026-12-10")).toBe("2026-12-20");
    expect(proximoVencimento("2026-09-05", 3, "2026-12-10")).toBe("2027-03-05");
    expect(proximoVencimento("2025-03-01", 12, "2026-12-10")).toBe("2027-03-01");
    expect(proximoVencimento("2020-01-15", 6, "2026-12-10")).toBe("2027-01-15");
  });
});

describe("diasAte e descreverRecorrencia", () => {
  it("conta dias e descreve", () => {
    expect(diasAte("2026-12-10", "2026-12-10")).toBe(0);
    expect(diasAte("2026-12-30", "2027-01-02")).toBe(3);
    expect(descreverRecorrencia("2026-12-10", 1)).toBe("Todo dia 10");
    expect(descreverRecorrencia("2026-12-31", 1)).toBe("Todo mês, no dia 31 (ou no último dia do mês)");
    expect(descreverRecorrencia("2026-12-10", 3)).toBe("A cada 3 meses, no dia 10");
    expect(descreverRecorrencia("2026-03-01", 12)).toBe("Todo ano, no dia 1 de março");
  });
});

describe("situacaoDoVencimento", () => {
  const base = { metodo: "Pix", vencimento: new Date("2026-10-15T00:00:00Z"), mesesPorPeriodo: 1, cancelada: false };
  it("não se aplica fora do Pix ou cancelada", () => {
    expect(situacaoDoVencimento({ ...base, metodo: "Boleto" }, "2026-12-10")).toBeNull();
    expect(situacaoDoVencimento({ ...base, cancelada: true }, "2026-12-10")).toBeNull();
  });
  it("Pix sem data: falta", () => {
    expect(situacaoDoVencimento({ ...base, vencimento: null }, "2026-12-10")).toEqual({ falta: true });
  });
  it("Pix com data: próximo e dias", () => {
    expect(situacaoDoVencimento(base, "2026-12-10")).toEqual({
      falta: false,
      recorrencia: "Todo dia 15",
      proximo: "2026-12-15",
      dias: 5,
    });
  });
});
