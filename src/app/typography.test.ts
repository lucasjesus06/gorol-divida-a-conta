import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("espaço entre palavras", () => {
  it("o corpo alarga o espaço estreito da fonte, para o número não encostar na palavra", () => {
    const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8");
    const body = css.slice(css.indexOf("  body {"), css.indexOf("}", css.indexOf("  body {")));
    expect(body).toMatch(/word-spacing:\s*0\.0[6-9]em/);
  });
});
