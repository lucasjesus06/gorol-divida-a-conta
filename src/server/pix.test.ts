import { beforeEach, describe, expect, it, vi } from "vitest";
import { outingParticipants, people } from "@/db/schema";
import { approveAccount, createTestDatabase } from "@/test/database";

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/db/client", () => ({
  getDb: () => state.db,
  getServiceDb: () => state.db,
  asService: <T>(work: () => Promise<T>) => work(),
}));

const outingsServer = await import("./outings");
const expensesServer = await import("./expenses");
const server = await import("./pix");

type TestDb = Awaited<ReturnType<typeof createTestDatabase>>;
const db = () => state.db as TestDb;

let lucas: string;
let maria: string;
let caio: string;
let outingId: string;

async function person(name: string, phone: string, outing: string) {
  const [row] = await db().insert(people).values({ displayName: name, phone: `+55${phone}` }).returning({ id: people.id });
  await approveAccount(db(), row.id);
  await db().insert(outingParticipants).values({ outingId: outing, personId: row.id, displayName: name });
  return row.id;
}

beforeEach(async () => {
  state.db = await createTestDatabase();
  const [owner] = await db().insert(people).values({ displayName: "Lucas", phone: "+5511999990000" }).returning();
  await approveAccount(db(), owner.id);
  lucas = owner.id;
  outingId = await outingsServer.createOuting({ personId: lucas, displayName: "Lucas" }, { name: "Churrasco", kind: "event" });
  maria = await person("Maria", "11999990001", outingId);
  caio = await person("Caio", "11999990002", outingId);
  await expensesServer.registerExpense(lucas, outingId, {
    description: "Carne",
    totalCents: 9000,
    payers: [{ personId: lucas, amountCents: 9000 }],
    split: { method: "equal", personIds: [lucas, maria, caio] },
    occurredAt: new Date("2026-03-10T20:00:00Z"),
    idempotencyKey: crypto.randomUUID(),
  });
});

describe("chave Pix", () => {
  it("salva normalizada e só a própria pessoa a lê de volta", async () => {
    expect(await server.hasPixKey(lucas)).toBe(false);
    await server.addPixKey(lucas, { type: "cpf", value: "529.982.247-25" });
    expect(await server.hasPixKey(lucas)).toBe(true);
    expect(await server.getMyPixKey(lucas)).toMatchObject({ type: "cpf", value: "52998224725", display: "529.982.247-25" });
  });

  it("guarda várias chaves, a primeira é a principal e dá para trocar", async () => {
    await server.addPixKey(lucas, { type: "email", value: "lucas@exemplo.com" });
    await server.addPixKey(lucas, { type: "phone", value: "(11) 98888-7777" });
    const [first, second] = await server.listMyPixKeys(lucas);
    expect([first?.type, first?.isDefault, second?.type, second?.isDefault]).toEqual(["email", true, "phone", false]);
    expect((await server.getMyPixKey(lucas))?.type).toBe("email");

    await server.setDefaultPixKey(lucas, second?.id ?? "");
    expect((await server.listMyPixKeys(lucas)).map((key) => [key.type, key.isDefault])).toEqual([["phone", true], ["email", false]]);
    // Quem paga recebe a chave principal.
    expect((await server.getPixPayment(maria, outingId, lucas, 3000)).display).toContain("98888");
  });

  it("recusa chave repetida e passar do limite", async () => {
    await server.addPixKey(lucas, { type: "email", value: "lucas@exemplo.com" });
    await expect(server.addPixKey(lucas, { type: "email", value: "Lucas@Exemplo.com" })).rejects.toMatchObject({ code: "pix_key_duplicated" });
    for (const n of [1, 2, 3, 4]) await server.addPixKey(lucas, { type: "email", value: `lucas${n}@exemplo.com` });
    await expect(server.addPixKey(lucas, { type: "email", value: "mais@exemplo.com" })).rejects.toMatchObject({ code: "pix_key_limit" });
  });

  it("remover a principal passa a principal para a mais antiga, e a última chave não sai", async () => {
    await server.addPixKey(lucas, { type: "email", value: "lucas@exemplo.com" });
    await server.addPixKey(lucas, { type: "phone", value: "(11) 98888-7777" });
    const [principal] = await server.listMyPixKeys(lucas);
    await server.removePixKey(lucas, principal?.id ?? "");
    const left = await server.listMyPixKeys(lucas);
    expect(left.map((key) => [key.type, key.isDefault])).toEqual([["phone", true]]);
    await expect(server.removePixKey(lucas, left[0]?.id ?? "")).rejects.toMatchObject({ code: "pix_key_required" });
  });

  it("uma pessoa não mexe nas chaves de outra", async () => {
    await server.addPixKey(lucas, { type: "email", value: "lucas@exemplo.com" });
    await server.addPixKey(maria, { type: "email", value: "maria@exemplo.com" });
    const [alheia] = await server.listMyPixKeys(maria);
    await expect(server.setDefaultPixKey(lucas, alheia?.id ?? "")).rejects.toMatchObject({ code: "pix_key_not_found" });
    await expect(server.removePixKey(lucas, alheia?.id ?? "")).rejects.toMatchObject({ code: "pix_key_not_found" });
  });

  it("recusa chave inválida sem gravar", async () => {
    await expect(server.addPixKey(lucas, { type: "cpf", value: "111.111.111-11" })).rejects.toMatchObject({ code: "invalid_pix_key" });
    expect(await server.hasPixKey(lucas)).toBe(false);
  });
});

describe("Pix para quem eu devo", () => {
  it("entrega o copia e cola a quem deve, no valor pedido", async () => {
    await server.addPixKey(lucas, { type: "email", value: "lucas@exemplo.com" });
    const pix = await server.getPixPayment(maria, outingId, lucas, 3000);
    expect(pix.display).toBe("lucas@exemplo.com");
    expect(pix.payload).toContain("lucas@exemplo.com");
    expect(pix.payload).toContain("540530.00");
  });

  it("não entrega a chave a quem não deve nada ao dono dela", async () => {
    await server.addPixKey(maria, { type: "email", value: "maria@exemplo.com" });
    await expect(server.getPixPayment(lucas, outingId, maria, 100)).rejects.toMatchObject({ code: "pix_not_allowed" });
    await expect(server.getPixPayment(caio, outingId, maria, 100)).rejects.toMatchObject({ code: "pix_not_allowed" });
  });

  it("não entrega acima do que é devido", async () => {
    await server.addPixKey(lucas, { type: "email", value: "lucas@exemplo.com" });
    await expect(server.getPixPayment(maria, outingId, lucas, 3001)).rejects.toMatchObject({ code: "pix_not_allowed" });
  });

  it("entrega a chave de quem a rota manda pagar, até o valor da rota", async () => {
    await expensesServer.declarePayer(lucas, outingId, maria);
    await expensesServer.registerExpense(maria, outingId, {
      description: "Gelo",
      totalCents: 3000,
      payers: [{ personId: maria, amountCents: 3000 }],
      split: { method: "equal", personIds: [maria, caio] },
      occurredAt: new Date("2026-03-10T21:00:00Z"),
    });
    // Caio deve 3000 direto ao Lucas, mas a rota inteligente manda ele pagar 4500 ao Lucas.
    await server.addPixKey(lucas, { type: "email", value: "lucas@exemplo.com" });
    expect((await server.getPixPayment(caio, outingId, lucas, 4500)).display).toBe("lucas@exemplo.com");
    await expect(server.getPixPayment(caio, outingId, lucas, 4501)).rejects.toMatchObject({ code: "pix_not_allowed" });
  });

  it("avisa quando o credor ainda não cadastrou a chave", async () => {
    await expect(server.getPixPayment(maria, outingId, lucas, 3000)).rejects.toMatchObject({ code: "no_pix_key" });
  });
});
