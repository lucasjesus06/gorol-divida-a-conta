import { describe, expect, it } from "vitest";
import { pendingReleaseNote, releaseNoteById, releaseNotes, type ReleaseNote } from "./release-notes";

const older: ReleaseNote = { id: "a", date: "2026-10-01", title: "Antiga", items: ["x"] };
const newer: ReleaseNote = { id: "b", date: "2026-11-01", title: "Nova", items: ["y"] };
const notes = [newer, older];

describe("releaseNotes", () => {
  it("cada novidade tem id único, data válida, título e de 3 a 5 tópicos, da mais nova para a mais antiga", () => {
    expect(new Set(releaseNotes.map((note) => note.id)).size).toBe(releaseNotes.length);
    for (const note of releaseNotes) {
      expect(note.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(note.title.trim()).not.toBe("");
      expect(note.items.length).toBeGreaterThanOrEqual(3);
      expect(note.items.length).toBeLessThanOrEqual(5);
    }
    const dates = releaseNotes.map((note) => note.date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it("acha a novidade pelo id", () => {
    expect(releaseNoteById(releaseNotes[0]!.id)).toBe(releaseNotes[0]);
    expect(releaseNoteById("nada")).toBeNull();
  });
});

describe("pendingReleaseNote", () => {
  it("mostra só a mais nova, enquanto a pessoa não a fechou", () => {
    expect(pendingReleaseNote(null, new Date("2026-01-01"), notes)).toBe(newer);
    expect(pendingReleaseNote("a", new Date("2026-01-01"), notes)).toBe(newer);
    expect(pendingReleaseNote("b", new Date("2026-01-01"), notes)).toBeNull();
  });

  it("quem começou a usar no dia da novidade ou depois não a vê", () => {
    expect(pendingReleaseNote(null, new Date("2026-11-01T03:00:00Z"), notes)).toBeNull();
    expect(pendingReleaseNote(null, new Date("2026-11-01T02:59:00Z"), notes)).toBe(newer);
  });

  it("sem novidades, nada a mostrar", () => {
    expect(pendingReleaseNote(null, null, [])).toBeNull();
  });
});
