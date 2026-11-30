import { beforeEach, describe, expect, it, vi } from "vitest";
import { expenseDisputes, notifications, people, reminderLog } from "@/db/schema";
import { eq } from "drizzle-orm";
import { approveAccount, createTestDatabase } from "@/test/database";
import { addAndJoin } from "@/test/join-outing";

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/db/client", () => ({
  getDb: () => state.db,
  getServiceDb: () => state.db,
  asService: <T>(work: () => Promise<T>) => work(),
}));

const outingsServer = await import("./outings");
const expensesServer = await import("./expenses");
const paymentsServer = await import("./payments");
const pixServer = await import("./pix");
const termsServer = await import("./terms");
const server = await import("./charges");

type TestDb = Awaited<ReturnType<typeof createTestDatabase>>;
const db = () => state.db as TestDb;

let lucas: string;
let maria: string;
let caio: string;
let outingId: string;

// 12h em São Paulo, dentro da janela de envio.
const noon = new Date("2026-03-12T15:00:00Z");
const hoursLater = (hours: number) => new Date(noon.getTime() + hours * 3_600_000);

async function member(name: string, phone: string) {
  const [row] = await db().insert(people).values({ displayName: name, phone: `+55${phone}` }).returning({ id: people.id });
  await approveAccount(db(), row.id);
  await addAndJoin(lucas, outingId, { name, phone });
  return row.id;
}

beforeEach(async () => {
  state.db = await createTestDatabase();
  const [owner] = await db().insert(people).values({ displayName: "Lucas Jesus", phone: "+5511999990000" }).returning();
  await approveAccount(db(), owner.id);
  lucas = owner.id;
  outingId = await outingsServer.createOuting({ personId: lucas, displayName: "Lucas Jesus" }, { name: "Churrasco", kind: "event" });
  maria = await member("Maria Souza", "11999990001");
  caio = await member("Caio", "11999990002");
  for (const personId of [lucas, maria, caio]) {
    await termsServer.acceptTerms(personId, { acceptedTerms: true, acceptedReminders: true });
  }
  await expensesServer.registerExpense(lucas, outingId, {
    description: "Carne",
    totalCents: 9000,
    payers: [{ personId: lucas, amountCents: 9000 }],
    split: { method: "equal", personIds: [lucas, maria, caio] },
    occurredAt: new Date("2026-03-10T20:00:00Z"),
  });
});

describe("fila de cobrança", () => {
  it("lista quem deve, com mensagem pronta e link do WhatsApp na conversa certa", async () => {
    await pixServer.addPixKey(lucas, { type: "email", value: "lucas@exemplo.com" });
    const queue = await server.getChargeQueue(noon);

    expect(queue.map((item) => item.debtor.name).sort()).toEqual(["Caio", "Maria Souza"]);
    const item = queue.find((candidate) => candidate.debtor.id === maria)!;
    expect(item).toMatchObject({ amountCents: 3000, decision: { action: "send", sequence: 1 }, creditor: { id: lucas } });
    expect(item.message).toContain("Maria");
    expect(item.message).toContain("30,00");
    expect(item.message).toContain("lucas@exemplo.com");
    expect(item.whatsappUrl).toMatch(/^https:\/\/wa\.me\/5511999990001\?text=/);
  });

  it("a mensagem usa o apelido de quem escolheu um", async () => {
    await db().update(people).set({ nickname: "Mari" }).where(eq(people.id, maria));
    await server.saveTemplates(lucas, ["Oi {nome}, é o {credor}"]);
    const item = (await server.getChargeQueue(noon)).find((candidate) => candidate.debtor.id === maria)!;
    expect(item.message).toBe("Oi Mari, é o Lucas");
  });

  it("quem não aceitou os termos não é cobrado: fica bloqueado, sem mensagem nem link", async () => {
    const [bia] = await db().insert(people).values({ displayName: "Bia", phone: "+5511999990008" }).returning();
    await approveAccount(db(), bia.id);
    await addAndJoin(lucas, outingId, { name: "Bia", phone: "11999990008" });
    await expensesServer.registerExpense(lucas, outingId, {
      description: "Gelo",
      totalCents: 3000,
      payers: [{ personId: lucas, amountCents: 3000 }],
      split: { method: "equal", personIds: [lucas, bia.id] },
      occurredAt: new Date("2026-03-11T20:00:00Z"),
    });
    const item = (await server.getChargeQueue(noon)).find((candidate) => candidate.debtor.id === bia.id)!;
    expect(item.decision).toMatchObject({ action: "blocked", reason: "terms_not_accepted" });
    expect(item.message).toBeNull();
    expect(item.whatsappUrl).toBeNull();
    await expect(server.recordReminder(lucas, { debtorId: bia.id, creditorId: lucas, channel: "app" }, noon)).rejects.toMatchObject({ code: "reminder_not_allowed" });
  });

  it("retirar o consentimento dos lembretes bloqueia a cobrança, devolver libera, e a dívida continua", async () => {
    await termsServer.withdrawRemindersConsent(maria);
    const blocked = (await server.getChargeQueue(noon)).find((candidate) => candidate.debtor.id === maria)!;
    expect(blocked).toMatchObject({ amountCents: 3000, decision: { action: "blocked" } });

    await termsServer.restoreRemindersConsent(maria);
    expect((await server.getChargeQueue(noon)).find((candidate) => candidate.debtor.id === maria)!.decision.action).toBe("send");
  });

  it("fora da janela de horário espera, sem mensagem nem link", async () => {
    const night = new Date("2026-03-12T05:00:00Z");
    const [item] = await server.getChargeQueue(night);
    expect(item.decision).toMatchObject({ action: "wait", reason: "outside_window" });
    expect(item.message).toBeNull();
    expect(item.whatsappUrl).toBeNull();
  });

  it("quem já pagou e foi confirmado sai da fila", async () => {
    const paymentId = await paymentsServer.declarePayment(maria, outingId, { toId: lucas, amountCents: 3000 });
    await paymentsServer.confirmPayment(lucas, outingId, paymentId);
    expect((await server.getChargeQueue(noon)).map((item) => item.debtor.id)).toEqual([caio]);
  });

  it("quem tem contestação aberta fica segurado", async () => {
    const [expense] = await expensesServer.listExpenses(lucas, outingId);
    await db().insert(expenseDisputes).values({ outingId, expenseId: expense.id, openedBy: maria, subject: "amount", message: "Valor errado" });
    const item = (await server.getChargeQueue(noon)).find((candidate) => candidate.debtor.id === maria)!;
    expect(item.decision).toMatchObject({ action: "hold", reason: "open_dispute" });
  });
});

describe("registrar cobrança", () => {
  const maria1 = () => ({ debtorId: maria, creditorId: lucas });

  it("pelo WhatsApp guarda quem disparou e passa a respeitar o intervalo", async () => {
    await server.recordReminder(lucas, { ...maria1(), channel: "whatsapp" }, noon);
    const [row] = await db().select().from(reminderLog);
    expect(row).toMatchObject({ debtorId: maria, creditorId: lucas, sequence: 1, channel: "whatsapp", sentBy: lucas });

    const item = (await server.getChargeQueue(hoursLater(1))).find((candidate) => candidate.debtor.id === maria)!;
    expect(item.decision).toMatchObject({ action: "wait", reason: "min_interval" });
    await expect(server.recordReminder(lucas, { ...maria1(), channel: "whatsapp" }, hoursLater(1))).rejects.toMatchObject({ code: "reminder_not_allowed" });
    expect(await db().$count(reminderLog)).toBe(1);

    const next = (await server.getChargeQueue(hoursLater(24))).find((candidate) => candidate.debtor.id === maria)!;
    expect(next.decision).toMatchObject({ action: "send", sequence: 2 });
  });

  it("pelo app grava e avisa o devedor com o destino do resumo", async () => {
    await server.recordReminder(lucas, { ...maria1(), channel: "app" }, noon);
    const [notice] = await db().select().from(notifications);
    expect(notice).toMatchObject({ personId: maria, kind: "payment_reminder", url: `/resumo/${lucas}` });
  });

  it("recusa cobrar quem não deve nada", async () => {
    await expect(server.recordReminder(lucas, { debtorId: lucas, creditorId: maria, channel: "app" }, noon)).rejects.toMatchObject({ code: "nothing_owed" });
  });
});

describe("pausa", () => {
  it("só depois de algumas cobranças; a pausa segura e depois volta a cobrar", async () => {
    const pair = { debtorId: maria, creditorId: lucas };
    await expect(server.pauseCharges(lucas, pair, noon)).rejects.toMatchObject({ code: "pause_not_available" });

    for (const day of [0, 1, 2]) {
      await server.recordReminder(lucas, { ...pair, channel: "whatsapp" }, hoursLater(day * 24));
    }
    const pauseAt = hoursLater(48 + 1);
    await server.pauseCharges(lucas, pair, pauseAt);

    const during = (await server.getChargeQueue(hoursLater(48 + 24))).find((item) => item.debtor.id === maria)!;
    expect(during).toMatchObject({ decision: { action: "wait", reason: "paused" }, pausesUsed: 1 });

    const after = (await server.getChargeQueue(hoursLater(48 + 1 + 3 * 24 + 1))).find((item) => item.debtor.id === maria)!;
    expect(after.decision.action).toBe("send");
  });
});

describe("textos", () => {
  it("sem texto próprio usa os padrões; salvar troca todos e a ordem gira na cobrança", async () => {
    expect((await server.getTemplates()).length).toBeGreaterThan(0);
    await server.saveTemplates(lucas, ["Primeiro {nome}", "Segundo {nome}"]);
    expect(await server.getTemplates()).toEqual(["Primeiro {nome}", "Segundo {nome}"]);

    const first = (await server.getChargeQueue(noon)).find((item) => item.debtor.id === maria)!;
    expect(first.message).toBe("Primeiro Maria");
    await server.recordReminder(lucas, { debtorId: maria, creditorId: lucas, channel: "whatsapp" }, noon);
    const second = (await server.getChargeQueue(hoursLater(24))).find((item) => item.debtor.id === maria)!;
    expect(second.message).toBe("Segundo Maria");
  });

  it("recusa variável desconhecida e não perde os textos que já havia", async () => {
    await server.saveTemplates(lucas, ["Oi {nome}"]);
    await expect(server.saveTemplates(lucas, ["Oi {apelido}"])).rejects.toMatchObject({ code: "template_unknown_variable" });
    expect(await server.getTemplates()).toEqual(["Oi {nome}"]);
  });
});

describe("parâmetros do sistema na cobrança", () => {
  const paramsServer = () => import("./system-parameters");

  it("o intervalo alterado vale na fila e na hora de registrar", async () => {
    const params = await paramsServer();
    await params.saveParameter(lucas, "reminder.min_interval_hours", 48);
    await server.recordReminder(lucas, { debtorId: maria, creditorId: lucas, channel: "whatsapp" }, noon);
    const at30h = (await server.getChargeQueue(hoursLater(30))).find((item) => item.debtor.id === maria)!;
    expect(at30h.decision).toMatchObject({ action: "wait", reason: "min_interval" });
    expect((await server.getChargeQueue(hoursLater(48))).find((item) => item.debtor.id === maria)!.decision.action).toBe("send");
  });

  it("o horário de envio alterado vale: com o fim às 16h, 17h já está fora", async () => {
    const params = await paramsServer();
    await params.saveParameter(lucas, "reminder.window_end_hour", 16);
    const at17 = new Date("2026-03-12T20:00:00Z");
    expect((await server.getChargeQueue(at17)).find((item) => item.debtor.id === maria)!.decision).toMatchObject({ action: "wait", reason: "outside_window" });
  });

  it("a pausa só fica disponível depois do número de lembretes configurado", async () => {
    const params = await paramsServer();
    await params.saveParameter(lucas, "reminder.offer_pause_after", 1);
    expect((await server.getChargeQueue(noon)).find((item) => item.debtor.id === maria)!.canPause).toBe(false);
    await server.recordReminder(lucas, { debtorId: maria, creditorId: lucas, channel: "whatsapp" }, noon);
    expect((await server.getChargeQueue(hoursLater(24))).find((item) => item.debtor.id === maria)!.canPause).toBe(true);
    await server.pauseCharges(lucas, { debtorId: maria, creditorId: lucas }, hoursLater(24));
  });

  it("com zero pausas permitidas a pausa nunca fica disponível", async () => {
    const params = await paramsServer();
    await params.saveParameter(lucas, "reminder.max_pauses", 0);
    await server.recordReminder(lucas, { debtorId: maria, creditorId: lucas, channel: "whatsapp" }, noon);
    expect((await server.getChargeQueue(hoursLater(24))).find((item) => item.debtor.id === maria)!.canPause).toBe(false);
    await expect(server.pauseCharges(lucas, { debtorId: maria, creditorId: lucas }, hoursLater(24))).rejects.toMatchObject({ code: "pause_limit_reached" });
  });
});
