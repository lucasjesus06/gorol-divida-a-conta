import { describe, expect, it } from "vitest";
import { assertCanBan, assertCanDrop, assertCanErase, type RemovalTarget } from "./access-removal";

const target: RemovalTarget = { isSelf: false, isSuperAdmin: false, banned: false, anonymized: false, outingsWithoutSuccessor: [] };

describe("quem pode ser alvo", () => {
  it("nunca o próprio admin, outro super administrador nem quem já teve os dados apagados", () => {
    for (const check of [(t: RemovalTarget) => assertCanDrop(t), (t: RemovalTarget) => assertCanBan(t, "BANIR"), (t: RemovalTarget) => assertCanErase(t, "LIMPAR")]) {
      expect(() => check({ ...target, isSelf: true })).toThrowError(expect.objectContaining({ code: "cannot_remove_self" }));
      expect(() => check({ ...target, isSuperAdmin: true })).toThrowError(expect.objectContaining({ code: "cannot_remove_super_admin" }));
      expect(() => check({ ...target, anonymized: true })).toThrowError(expect.objectContaining({ code: "already_erased" }));
    }
  });
});

describe("derrubar acesso", () => {
  it("é de um clique e não vale para quem já está banido", () => {
    expect(() => assertCanDrop(target)).not.toThrow();
    expect(() => assertCanDrop({ ...target, banned: true })).toThrowError(expect.objectContaining({ code: "already_banned" }));
  });
});

describe("banir", () => {
  it("exige a palavra BANIR", () => {
    expect(() => assertCanBan(target, "banir?")).toThrowError(expect.objectContaining({ code: "removal_not_confirmed" }));
    expect(() => assertCanBan(target, " BANIR ")).not.toThrow();
  });

  it("vale também para quem é dono de rolê aberto sem sucessor", () => {
    expect(() => assertCanBan({ ...target, outingsWithoutSuccessor: ["Churrasco"] }, "BANIR")).not.toThrow();
  });
});

describe("limpar dados", () => {
  it("exige a palavra LIMPAR e recusa dono de rolê aberto sem quem assuma", () => {
    expect(() => assertCanErase(target, "BANIR")).toThrowError(expect.objectContaining({ code: "removal_not_confirmed" }));
    expect(() => assertCanErase(target, "LIMPAR")).not.toThrow();
    expect(() => assertCanErase({ ...target, outingsWithoutSuccessor: ["Churrasco"] }, "LIMPAR")).toThrowError(expect.objectContaining({ code: "owns_outing" }));
  });

  it("vale para quem já está banido", () => {
    expect(() => assertCanErase({ ...target, banned: true }, "LIMPAR")).not.toThrow();
  });
});
