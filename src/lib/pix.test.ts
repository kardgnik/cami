import { describe, expect, it } from "vitest";
import { crc16, normalizarChavePix, pixCopiaECola } from "./pix";

describe("Pix copia e cola", () => {
  it("CRC16-CCITT confere com o valor de referência", () => {
    expect(crc16("123456789")).toBe("29B1");
  });

  it("reconhece os tipos de chave", () => {
    expect(normalizarChavePix("Rafa@Exemplo.com ")).toEqual({ tipo: "email", valor: "rafa@exemplo.com" });
    expect(normalizarChavePix("529.982.247-25")).toEqual({ tipo: "cpf", valor: "52998224725" });
    expect(normalizarChavePix("52998224725")).toEqual({ tipo: "cpf", valor: "52998224725" });
    // 11 dígitos que não formam CPF válido: celular
    expect(normalizarChavePix("11987654321")).toEqual({ tipo: "telefone", valor: "+5511987654321" });
    expect(normalizarChavePix("(11) 98765-4321")).toEqual({ tipo: "telefone", valor: "+5511987654321" });
    expect(normalizarChavePix("+55 11 98765-4321")).toEqual({ tipo: "telefone", valor: "+5511987654321" });
    expect(normalizarChavePix("11.222.333/0001-81")).toEqual({ tipo: "cnpj", valor: "11222333000181" });
    expect(normalizarChavePix("123e4567-e89b-12d3-a456-426614174000")?.tipo).toBe("aleatoria");
    expect(normalizarChavePix("")).toBeNull();
    expect(normalizarChavePix("não sei")).toBeNull();
  });

  it("monta o código com chave, valor, nome sem acento e CRC válido", () => {
    const codigo = pixCopiaECola({
      chave: { tipo: "email", valor: "rafa@exemplo.com" },
      valorCentavos: 7_000,
      nome: "Rafael Conceição",
    });
    expect(codigo).toContain("0014br.gov.bcb.pix0116rafa@exemplo.com");
    expect(codigo).toContain("540570.00");
    expect(codigo).toContain("5916RAFAEL CONCEICAO");
    expect(codigo.startsWith("000201")).toBe(true);
    // o CRC no fim corresponde ao resto do código
    expect(codigo.slice(-4)).toBe(crc16(codigo.slice(0, -4)));
  });

  it("corta a descrição para caber no campo da conta", () => {
    const chave = { tipo: "email" as const, valor: `${"a".repeat(60)}@exemplo.com` };
    const codigo = pixCopiaECola({ chave, valorCentavos: 100, nome: "Ana", descricao: "Sessões de novembro de 2026" });
    const tamanhoConta = Number(codigo.slice(codigo.indexOf("26") + 2, codigo.indexOf("26") + 4));
    expect(tamanhoConta).toBeLessThanOrEqual(99);
    expect(codigo.slice(-4)).toBe(crc16(codigo.slice(0, -4)));
  });
});
