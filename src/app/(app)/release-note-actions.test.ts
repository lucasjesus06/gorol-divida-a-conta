import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/domain-error";

const auth = vi.hoisted(() => ({ getRenderProfile: vi.fn() }));
const notes = vi.hoisted(() => ({ markReleaseNoteSeen: vi.fn() }));
vi.mock("@/server/auth", () => auth);
vi.mock("@/server/release-notes", () => notes);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { markReleaseNoteSeenAction } = await import("./release-note-actions");

beforeEach(() => {
  vi.clearAllMocks();
  auth.getRenderProfile.mockResolvedValue({ personId: "p1", displayName: "Ana" });
});

describe("markReleaseNoteSeenAction", () => {
  it("marca como vista para quem está logado, e nunca para outra pessoa", async () => {
    expect(await markReleaseNoteSeenAction("n1")).toEqual({});
    expect(notes.markReleaseNoteSeen).toHaveBeenCalledWith("p1", "n1");
  });

  it("uma novidade desconhecida volta como erro", async () => {
    notes.markReleaseNoteSeen.mockRejectedValue(new DomainError("release_note_not_found", "Novidade não encontrada."));
    expect(await markReleaseNoteSeenAction("x")).toEqual({ error: "Novidade não encontrada." });
  });
});
