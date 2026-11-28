import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { curves, durations, haptics, logoSpring, RUBBER_BAND } from "./tokens";

const prototype = (file: string) => readFileSync(join(process.cwd(), "docs/prototipo-motion", file), "utf8");
const css = ["style.css", "roles.css", "dashboard.css"].map(prototype).join("\n");
const js = ["app.js", "roles.js", "dashboard.js"].map(prototype).join("\n");
const globals = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

describe("motion tokens", () => {
  it("uses every curve exactly as the prototype writes it", () => {
    for (const curve of Object.values(curves)) {
      expect(css + js).toContain(curve);
      expect(globals).toContain(curve);
    }
  });

  it("keeps the prototype durations", () => {
    expect(css).toContain(`transform .6s ${curves.sheetIn}`);
    expect(css).toContain(`transform .45s ${curves.sheetOut}`);
    expect(js).toContain(`duration: ${durations.morph}, easing: '${curves.morph}'`);
    expect(js).toContain(`duration: ${durations.fall}, easing: '${curves.fall}'`);
    expect(js).toContain(`const DUR = ${durations.warp}`);
    expect(js).toContain(`}, ${durations.textSwap})`);
    expect(js).toContain(`toastEl.classList.remove('on'), ${durations.toast})`);
    expect(js).toContain(`}, ${durations.copied})`);
  });

  it("keeps the spring and the rubber band of the logo", () => {
    expect(js).toContain(`-${logoSpring.stiffness} * S.x - ${logoSpring.damping} * S.vx`);
    expect(js).toContain(`const MAX = ${RUBBER_BAND}`);
  });

  it("vibrates with the prototype patterns", () => {
    for (const pattern of [haptics.success, haptics.error, haptics.joinRequest]) {
      expect(js).toContain(`buzz([${pattern.join(", ")}])`);
    }
    for (const pattern of [haptics.touch, haptics.release, haptics.select, haptics.tap, haptics.half, haptics.almost, haptics.start, haptics.send]) {
      expect(js).toContain(`buzz(${pattern})`);
    }
  });
});
