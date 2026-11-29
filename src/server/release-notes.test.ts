import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { people } from "@/db/schema";
import { releaseNotes } from "@/domain/release-notes";
import { createTestDatabase } from "@/test/database";

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/db/client", () => ({
  getDb: () => state.db,
  getServiceDb: () => state.db,
  asService: <T>(work: () => Promise<T>) => work(),
}));

const server = await import("./release-notes");

type TestDb = Awaited<ReturnType<typeof createTestDatabase>>;
const db = () => state.db as TestDb;
const newest = releaseNotes[0]!;

async function person(phone: string, approvedAt: Date | null) {
  const [row] = await db().insert(people).values({ displayName: "Ana", phone, accountApprovedAt: approvedAt }).returning();
  return row.id;
}

beforeEach(async () => {
  state.db = await createTestDatabase();
});

describe("novidades", () => {
  it("quem já usava vê a mais nova uma vez; depois de fechar, não vê mais", async () => {
    const ana = await person("+5511999990001", new Date("2026-01-10T12:00:00Z"));
    expect((await server.getPendingReleaseNote(ana))?.id).toBe(newest.id);
    await server.markReleaseNoteSeen(ana, newest.id);
    expect(await server.getPendingReleaseNote(ana)).toBeNull();
    expect((await db().select({ seen: people.lastSeenRelease }).from(people).where(eq(people.id, ana)))[0]?.seen).toBe(newest.id);
  });

  it("quem começou a usar depois da novidade não a vê", async () => {
    const nova = await person("+5511999990002", new Date(`${newest.date}T15:00:00-03:00`));
    expect(await server.getPendingReleaseNote(nova)).toBeNull();
  });

  it("não grava uma novidade que não existe", async () => {
    const ana = await person("+5511999990003", new Date("2026-01-10T12:00:00Z"));
    await expect(server.markReleaseNoteSeen(ana, "inventada")).rejects.toMatchObject({ code: "release_note_not_found" });
    expect((await server.getPendingReleaseNote(ana))?.id).toBe(newest.id);
  });
});
