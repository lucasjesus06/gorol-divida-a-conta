import { describe, expect, it } from "vitest";
import { assertCanRemove, assertCanRestore, type RemovalTarget } from "./access-removal";

const target: RemovalTarget = { isSelf: false, isSuperAdmin: false, alreadyRevoked: false, anonymized: false, ownedActiveOutings: [] };

describe("assertCanRemove", () => {
  it("exige a palavra REMOVER", () => {
    expect(() => assertCanRemove(target, "keep", "remover?")).toThrowError(expect.objectContaining({ code: "removal_not_confirmed" }));
    expect(() => assertCanRemove(target, "keep", " REMOVER ")).not.toThrow();
  });

  it("nunca o próprio admin nem outro super administrador", () => {
    expect(() => assertCanRemove({ ...target, isSelf: true }, "keep", "REMOVER")).toThrowError(expect.objectContaining({ code: "cannot_remove_self" }));
    expect(() => assertCanRemove({ ...target, isSuperAdmin: true }, "erase", "REMOVER")).toThrowError(expect.objectContaining({ code: "cannot_remove_super_admin" }));
  });

  it("quem já teve os dados apagados não é removido de novo", () => {
    expect(() => assertCanRemove({ ...target, anonymized: true }, "keep", "REMOVER")).toThrowError(expect.objectContaining({ code: "already_erased" }));
  });

  it("apagar os dados de quem é dono de rolê aberto é recusado, mas remover o acesso mantendo os dados não", () => {
    const owner = { ...target, ownedActiveOutings: ["Churrasco"] };
    expect(() => assertCanRemove(owner, "erase", "REMOVER")).toThrowError(expect.objectContaining({ code: "owns_outing" }));
    expect(() => assertCanRemove(owner, "keep", "REMOVER")).not.toThrow();
  });

  it("quem já teve o acesso removido pode ter os dados apagados depois", () => {
    expect(() => assertCanRemove({ ...target, alreadyRevoked: true }, "erase", "REMOVER")).not.toThrow();
  });
});

describe("assertCanRestore", () => {
  it("só restaura quem está com o acesso removido e ainda tem os dados", () => {
    expect(() => assertCanRestore({ alreadyRevoked: true, anonymized: false })).not.toThrow();
    expect(() => assertCanRestore({ alreadyRevoked: false, anonymized: false })).toThrowError(expect.objectContaining({ code: "not_revoked" }));
    expect(() => assertCanRestore({ alreadyRevoked: true, anonymized: true })).toThrowError(expect.objectContaining({ code: "already_erased" }));
  });
});
