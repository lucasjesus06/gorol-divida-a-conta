import { describe, expect, it } from "vitest";
import { assertCanAccept, assertCanOffer, type OfferInput } from "./ownership-transfer";

const ok: OfferInput = { isOwner: true, outingActive: true, isSelf: false, targetInOuting: true, targetHasAccount: true, hasPendingOffer: false };
const code = (value: string) => expect.objectContaining({ code: value });

describe("assertCanOffer", () => {
  it("o dono passa o rolê aberto para outra pessoa com conta que está nele", () => {
    expect(() => assertCanOffer(ok)).not.toThrow();
  });

  it.each([
    [{ isOwner: false }, "not_owner"],
    [{ outingActive: false }, "outing_closed"],
    [{ isSelf: true }, "cannot_offer_to_self"],
    [{ targetInOuting: false }, "person_not_in_outing"],
    [{ targetHasAccount: false }, "target_without_account"],
    [{ hasPendingOffer: true }, "offer_already_pending"],
  ] as const)("recusa %j", (change, expected) => {
    expect(() => assertCanOffer({ ...ok, ...change })).toThrowError(code(expected));
  });
});

describe("assertCanAccept", () => {
  it("só aceita enquanto tudo continua como na oferta", () => {
    expect(() => assertCanAccept({ ownerStillOwner: true, targetStillInOuting: true, outingActive: true })).not.toThrow();
    expect(() => assertCanAccept({ ownerStillOwner: false, targetStillInOuting: true, outingActive: true })).toThrowError(code("offer_outdated"));
    expect(() => assertCanAccept({ ownerStillOwner: true, targetStillInOuting: false, outingActive: true })).toThrowError(code("offer_outdated"));
    expect(() => assertCanAccept({ ownerStillOwner: true, targetStillInOuting: true, outingActive: false })).toThrowError(code("outing_closed"));
  });
});
