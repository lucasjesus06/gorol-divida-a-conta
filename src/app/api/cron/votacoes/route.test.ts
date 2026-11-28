import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ resolveOpenClosings: vi.fn() }));
vi.mock("@/server/closing-votes", () => server);

const { GET } = await import("./route");

const call = (authorization?: string) => GET(new NextRequest("http://localhost/api/cron/votacoes", { headers: authorization ? { authorization } : {} }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CRON_SECRET", "segredo-de-teste");
  server.resolveOpenClosings.mockResolvedValue({ seen: 3, resolved: 2, failed: 0 });
});

describe("GET /api/cron/votacoes", () => {
  it("com o segredo certo resolve as votações e devolve o resumo", async () => {
    const response = await call("Bearer segredo-de-teste");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ seen: 3, resolved: 2, failed: 0 });
    expect(server.resolveOpenClosings).toHaveBeenCalledTimes(1);
  });

  it("sem o cabeçalho ou com segredo errado não faz nada", async () => {
    expect((await call()).status).toBe(401);
    expect((await call("Bearer outro")).status).toBe(401);
    expect((await call("segredo-de-teste")).status).toBe(401);
    expect(server.resolveOpenClosings).not.toHaveBeenCalled();
  });

  it("sem o segredo configurado a rota fica fechada, mesmo para quem manda um cabeçalho", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(503);
    expect(server.resolveOpenClosings).not.toHaveBeenCalled();
  });
});
