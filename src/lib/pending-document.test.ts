import { beforeEach, describe, expect, it, vi } from "vitest";

// A cache in memory, with the same calls the browser one has.
function fakeCaches() {
  const stores = new Map<string, Map<string, Response>>();
  return {
    open: async (name: string) => {
      const store = stores.get(name) ?? new Map<string, Response>();
      stores.set(name, store);
      return {
        put: async (key: string, response: Response) => void store.set(key, response),
        match: async (key: string) => store.get(key)?.clone(),
        delete: async (key: string) => store.delete(key),
      };
    },
  };
}

beforeEach(() => {
  vi.stubGlobal("caches", fakeCaches());
  vi.useRealTimers();
});

const { savePendingDocument, takePendingDocument, hasPendingDocument } = await import("./pending-document");

describe("documento à espera", () => {
  it("guarda o arquivo com nome e tipo, e entrega uma vez só", async () => {
    await savePendingDocument(new File(["conteudo"], "comprovante ação.pdf", { type: "application/pdf" }));
    expect(await hasPendingDocument()).toBe(true);
    const file = await takePendingDocument();
    expect(file).toMatchObject({ name: "comprovante ação.pdf", type: "application/pdf", size: 8 });
    expect(await takePendingDocument()).toBeNull();
    expect(await hasPendingDocument()).toBe(false);
  });

  it("depois de 10 minutos o arquivo é descartado", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-28T12:00:00Z"));
    await savePendingDocument(new File(["x"], "nota.jpg", { type: "image/jpeg" }));
    vi.setSystemTime(new Date("2026-11-28T12:11:00Z"));
    expect(await takePendingDocument()).toBeNull();
    expect(await hasPendingDocument()).toBe(false);
  });

  it("sem arquivo guardado não há nada", async () => {
    expect(await takePendingDocument()).toBeNull();
  });
});
