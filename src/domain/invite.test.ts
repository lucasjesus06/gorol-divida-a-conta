import { describe, expect, it } from "vitest";
import { accountOutingName } from "./invite";

describe("accountOutingName", () => {
  it("usa o apelido da conta, e sem apelido o nome da conta, nunca o nome digitado pelo dono", () => {
    expect(accountOutingName({ displayName: "Mariana Souza", nickname: "Mari" })).toBe("Mari");
    expect(accountOutingName({ displayName: "Mariana Souza", nickname: null })).toBe("Mariana Souza");
    expect(accountOutingName({ displayName: "Mariana Souza", nickname: "  " })).toBe("Mariana Souza");
  });
});
