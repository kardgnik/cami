import { describe, expect, it } from "vitest";
import { intervaloDoMes, lerMes, mesAtual, mesDeReferencia, rotuloMes, somarMeses } from "./datas";

describe("datas", () => {
  it("mês atual usa o fuso de Brasília", () => {
    expect(mesAtual(new Date("2026-12-01T02:00:00Z"))).toBe("2026-11");
  });
  it("intervalo do mês", () => {
    const { inicio, fim } = intervaloDoMes("2026-12");
    expect(inicio.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(fim.toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });
  it("soma meses atravessando o ano", () => {
    expect(somarMeses("2026-12", 1)).toBe("2027-01");
    expect(somarMeses("2026-01", -1)).toBe("2025-12");
  });
  it("valida e rotula", () => {
    expect(lerMes("2026-13")).toBeNull();
    expect(lerMes("2026-02")).toBe("2026-02");
    expect(rotuloMes("2026-11")).toBe("novembro de 2026");
  });
});

describe("fim do período de promoção", () => {
  it("6 meses a partir de 16/11/2026 terminam em 15/05/2027", async () => {
    const { fimDoPeriodo } = await import("./datas");
    expect(fimDoPeriodo("2026-11-16", 6)).toBe("2027-05-15");
    expect(fimDoPeriodo("2026-01-01", 1)).toBe("2026-01-31");
    expect(fimDoPeriodo("2026-01-31", 1)).toBe("2026-02-27"); // fevereiro de 2026 tem 28 dias
    expect(fimDoPeriodo("2028-01-31", 1)).toBe("2028-02-28"); // 2028 é bissexto
    expect(fimDoPeriodo("2026-12-10", 3)).toBe("2027-03-09");
  });
});

describe("mesDeReferencia", () => {
  it("até o dia 5 mostra o mês anterior; a partir do dia 6, o atual (horário de Brasília)", () => {
    expect(mesDeReferencia(new Date("2026-12-01T15:00:00Z"))).toBe("2026-11");
    expect(mesDeReferencia(new Date("2026-12-05T23:00:00Z"))).toBe("2026-11"); // 20h do dia 5
    expect(mesDeReferencia(new Date("2026-12-06T02:59:00Z"))).toBe("2026-11"); // 23h59 do dia 5
    expect(mesDeReferencia(new Date("2026-12-06T03:00:00Z"))).toBe("2026-12");
    expect(mesDeReferencia(new Date("2027-01-03T12:00:00Z"))).toBe("2026-12");
  });
});
