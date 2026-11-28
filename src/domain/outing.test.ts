import { describe, expect, it } from "vitest";
import { DEFAULT_OUTING_ICON, normalizeOutingName, parseOutingIcon, parseOutingKind } from "./outing";

describe("normalizeOutingName", () => {
  it("trims and collapses spaces", () => {
    expect(normalizeOutingName("  Churrasco   de sábado ")).toBe("Churrasco de sábado");
  });

  it("rejects an empty name", () => {
    expect(() => normalizeOutingName(" ")).toThrowError(
      expect.objectContaining({ code: "outing_name_required" }),
    );
  });

  it("rejects a name longer than 120 characters", () => {
    expect(() => normalizeOutingName("a".repeat(121))).toThrowError(
      expect.objectContaining({ code: "outing_name_too_long" }),
    );
  });
});

describe("parseOutingKind", () => {
  it.each(["event", "recurring"])("aceita %s", (kind) => {
    expect(parseOutingKind(kind)).toBe(kind);
  });

  it.each(["party", "", null, undefined, 1])("recusa %j", (kind) => {
    expect(() => parseOutingKind(kind)).toThrowError(expect.objectContaining({ code: "invalid_outing_kind" }));
  });
});

describe("parseOutingIcon", () => {
  it("sem escolha, usa a inicial em violeta e sem brilho", () => {
    expect(parseOutingIcon({})).toEqual(DEFAULT_OUTING_ICON);
    expect(parseOutingIcon({ emoji: "", color: "" })).toEqual(DEFAULT_OUTING_ICON);
  });

  it("aceita um ícone, uma cor e o brilho da lista", () => {
    expect(parseOutingIcon({ emoji: "🏖️", color: "blue", shine: "on" })).toEqual({ emoji: "🏖️", color: "blue", shine: true });
  });

  it("recusa ícone fora da lista", () => {
    expect(() => parseOutingIcon({ emoji: "💣" })).toThrowError(expect.objectContaining({ code: "invalid_outing_icon" }));
  });

  it("recusa cor fora da lista", () => {
    expect(() => parseOutingIcon({ color: "red" })).toThrowError(expect.objectContaining({ code: "invalid_outing_color" }));
  });
});
