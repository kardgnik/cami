import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * O modo escuro redefine a paleta em :root.dark (globals.css). Uma cor usada nas telas
 * sem versão escura continua com o tom claro e pode ficar ilegível (já aconteceu com o
 * aviso de promoção, em indigo-900). Este teste falha se isso voltar a acontecer.
 */
function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (nome === "generated") return [];
    return statSync(caminho).isDirectory() ? arquivos(caminho) : /\.(tsx|css)$/.test(nome) ? [caminho] : [];
  });
}

describe("modo escuro", () => {
  it("toda cor usada nas telas tem versão no modo escuro", () => {
    const raiz = join(__dirname, "..");
    const css = readFileSync(join(raiz, "app", "globals.css"), "utf8");
    const escuro = css.slice(css.indexOf(":root.dark"));
    const mapeadas = new Set([...escuro.matchAll(/--color-([a-z]+-\d+):/g)].map((m) => m[1]));
    const padrao =
      /\b(?:text|bg|border|ring|accent|from|to|divide|placeholder|decoration|outline)-((?:slate|indigo|emerald|amber|red|green|blue|sky|yellow|orange|gray|zinc|violet|purple|rose|teal|cyan|lime|pink|fuchsia|neutral|stone)-\d{2,3})\b/g;
    const faltando = new Map<string, string>();
    for (const arquivo of arquivos(raiz)) {
      for (const m of readFileSync(arquivo, "utf8").matchAll(padrao)) {
        if (!mapeadas.has(m[1]) && !faltando.has(m[1])) faltando.set(m[1], arquivo.replace(raiz, "src"));
      }
    }
    expect(Object.fromEntries(faltando)).toEqual({});
  });
});
