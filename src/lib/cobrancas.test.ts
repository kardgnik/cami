import { describe, expect, it } from "vitest";
import {
  agruparPorJogadorEVencimento,
  dataDaSerie,
  descreverPlanos,
  dataDaSerieMaisProxima,
  indiceAPartirDe,
  linkWhatsApp,
  MENSAGEM_PADRAO,
  montarMensagem,
  proximosEmAberto,
  situacaoDaCobranca,
} from "./cobrancas";

describe("série de vencimentos", () => {
  it("datas e índices", () => {
    expect(dataDaSerie("2026-10-31", 1, 4)).toBe("2027-02-28");
    expect(dataDaSerie("2026-10-31", 1, 5)).toBe("2027-03-31");
    expect(indiceAPartirDe("2026-10-15", 1, "2026-12-10")).toBe(2);
    expect(indiceAPartirDe("2026-10-15", 1, "2026-12-15")).toBe(2);
    expect(indiceAPartirDe("2026-10-15", 1, "2026-09-01")).toBe(0);
    expect(indiceAPartirDe("2026-09-05", 3, "2026-12-10")).toBe(2);
  });
  it("pagamento casa com a data mais próxima da série", () => {
    expect(dataDaSerieMaisProxima("2026-10-12", 1, "2026-12-10")).toBe("2026-12-12");
    expect(dataDaSerieMaisProxima("2026-10-12", 1, "2026-11-20")).toBe("2026-11-12");
    expect(dataDaSerieMaisProxima("2026-10-12", 1, "2026-10-01")).toBe("2026-10-12");
  });
});

describe("situacaoDaCobranca", () => {
  const hoje = "2026-12-10";
  it("vencimento do período atual não pago: atrasado", () => {
    expect(situacaoDaCobranca("2026-10-05", 1, [], hoje)).toEqual({ vencimento: "2026-12-05", dias: -5, estado: "atrasado", pagoAte: null });
  });
  it("vence hoje, a cobrar e em dia", () => {
    expect(situacaoDaCobranca("2026-10-10", 1, [], hoje).estado).toBe("hoje");
    expect(situacaoDaCobranca("2026-10-15", 1, [], hoje)).toMatchObject({ vencimento: "2026-11-15", estado: "atrasado" });
    expect(situacaoDaCobranca("2026-12-14", 1, [], hoje)).toMatchObject({ vencimento: "2026-12-14", dias: 4, estado: "a-cobrar" });
    expect(situacaoDaCobranca("2026-12-20", 1, [], hoje)).toMatchObject({ vencimento: "2026-12-20", estado: "em-dia" });
  });
  it("pago: passa para o próximo; pago adiantado: pula também", () => {
    expect(situacaoDaCobranca("2026-10-05", 1, ["2026-12-05"], hoje)).toEqual({ vencimento: "2027-01-05", dias: 26, estado: "em-dia", pagoAte: "2026-12-05" });
    expect(situacaoDaCobranca("2026-10-05", 1, ["2026-12-05", "2027-01-05"], hoje)).toMatchObject({ vencimento: "2027-02-05", pagoAte: "2027-01-05" });
  });
  it("pagamento feito antes de mudar o dia continua valendo", () => {
    // vencia em 10/12 e foi pago; depois o vencimento passou para 12/12
    expect(situacaoDaCobranca("2026-12-12", 1, ["2026-12-10"], hoje)).toMatchObject({ vencimento: "2027-01-12", estado: "em-dia" });
  });
  it("trimestral", () => {
    expect(situacaoDaCobranca("2026-09-20", 3, [], hoje)).toMatchObject({ vencimento: "2026-09-20", estado: "atrasado" });
    expect(situacaoDaCobranca("2026-09-20", 3, ["2026-09-20"], hoje)).toMatchObject({ vencimento: "2026-12-20", estado: "em-dia" });
  });
});

describe("mensagem e WhatsApp", () => {
  it("troca as variáveis, com o primeiro nome", () => {
    const m = montarMensagem(null, { nome: "Ana Paula Rosa", plano: "Mensal", valor: "R$ 79,90", vencimento: "15/12/2026", pix: "000201..." });
    expect(m).toContain("Olá, Ana!");
    expect(m).toContain("Mensal: R$ 79,90, com vencimento em 15/12/2026");
    expect(m).toContain("000201...");
    expect(montarMensagem("Oi {nome}, {valor} {desconhecida}", { nome: "Bia", plano: "", valor: "R$ 1,00", vencimento: "", pix: "" })).toBe(
      "Oi Bia, R$ 1,00 {desconhecida}",
    );
    expect(MENSAGEM_PADRAO).toContain("{pix}");
  });
  it("link do WhatsApp", () => {
    expect(linkWhatsApp("11 96085-8917", "oi")).toBe("https://wa.me/5511960858917?text=oi");
    expect(linkWhatsApp("31 9940-6562", "a b")).toBe("https://wa.me/553199406562?text=a%20b");
    expect(linkWhatsApp("+55 (11) 96085-8917", "x")).toBe("https://wa.me/5511960858917?text=x");
    expect(linkWhatsApp("+1 (224) 253-1244", "x")).toBe("https://wa.me/12242531244?text=x");
    expect(linkWhatsApp("1234", "x")).toBeNull();
  });
});

describe("várias assinaturas no mesmo vencimento", () => {
  it("agrupa por jogador e data", () => {
    const g = agruparPorJogadorEVencimento([
      { id: 1, jogadorId: 7, vencimento: "2026-12-10" },
      { id: 2, jogadorId: 7, vencimento: "2026-12-10" },
      { id: 3, jogadorId: 7, vencimento: "2026-12-20" },
      { id: 4, jogadorId: 8, vencimento: "2026-12-10" },
    ]);
    expect(g.map((x) => x.map((i) => i.id))).toEqual([[1, 2], [3], [4]]);
  });
  it("descreve os planos", () => {
    expect(descreverPlanos(["Mensal"])).toBe("Mensal");
    expect(descreverPlanos(["Mensal", "Especial"])).toBe("Mensal + Especial");
    expect(descreverPlanos(["4 sessões por mês", "4 sessões por mês"])).toBe("4 sessões por mês (2 assinaturas)");
  });
});

describe("proximosEmAberto (pagar vários meses)", () => {
  it("a partir do vencimento atual, pulando os pagos", () => {
    expect(proximosEmAberto("2026-10-05", 1, [], "2026-12-10", 3)).toEqual(["2026-12-05", "2027-01-05", "2027-02-05"]);
    expect(proximosEmAberto("2026-10-05", 1, ["2027-01-05"], "2026-12-10", 3)).toEqual(["2026-12-05", "2027-02-05", "2027-03-05"]);
    expect(proximosEmAberto("2026-09-20", 3, ["2026-09-20"], "2026-12-10", 2)).toEqual(["2026-12-20", "2027-03-20"]);
    expect(proximosEmAberto("2026-10-31", 1, [], "2027-02-01", 3)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
  });
});
