import { describe, expect, it } from "vitest";
import { peopleLabel } from "./people-count";

describe("peopleLabel", () => {
  it("conta quem entrou e nomeia à parte quem ainda aguarda", () => {
    expect(peopleLabel(1)).toBe("1 pessoa");
    expect(peopleLabel(3)).toBe("3 pessoas");
    expect(peopleLabel(1, 1)).toBe("1 pessoa · 1 aguardando entrar");
    expect(peopleLabel(2, 3)).toBe("2 pessoas · 3 aguardando entrar");
  });

  it("sempre com espaço entre o número e a palavra", () => {
    expect(peopleLabel(0)).toBe("0 pessoas");
    expect(peopleLabel(1, 2)).not.toMatch(/\d[a-zà-ú]/i);
  });
});
