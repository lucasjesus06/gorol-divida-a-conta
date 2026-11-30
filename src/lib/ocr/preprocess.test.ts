import { describe, expect, it } from "vitest";
import {
  createGray,
  enlargeForReading,
  eraseTableLines,
  evenLight,
  findPaper,
  lineHeight,
  looksDigital,
  otsu,
  pad,
  prepareDigital,
  rotate,
  skewAngle,
  straighten,
  toGray,
  toRgba,
  trimEdges,
  type Gray,
} from "./preprocess";

const value = (image: Gray, x: number, y: number) => image.data[y * image.width + x] as number;
const fillRect = (image: Gray, left: number, top: number, width: number, height: number, shade: number) => {
  for (let y = top; y < top + height; y += 1) for (let x = left; x < left + width; x += 1) image.data[y * image.width + x] = shade;
};
/** Lines of "text": dark bars `height` tall every `step` pixels, with short gaps like letters. */
const textLines = (image: Gray, { height = 10, step = 30, left = 20, right = image.width - 20, top = 20, bottom = image.height - 20 } = {}) => {
  for (let y = top; y + height <= bottom; y += step) for (let x = left; x < right; x += 12) fillRect(image, x, y, 8, height, 20);
};
/** A pseudo-random sequence, the same on every run. */
const noise = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

describe("cores e cinza", () => {
  it("converte para cinza pelo brilho e volta para cor", () => {
    const gray = toGray(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255]), 3, 1);
    expect(Array.from(gray.data)).toEqual([255, 0, 76]);
    expect(Array.from(toRgba(gray).slice(0, 8))).toEqual([255, 255, 255, 255, 0, 0, 0, 255]);
  });

  it("acha o nível que separa escuro e claro", () => {
    const image = createGray(10, 10, 230);
    fillRect(image, 0, 0, 10, 4, 30);
    const threshold = otsu(image);
    expect(threshold).toBeGreaterThanOrEqual(30);
    expect(threshold).toBeLessThan(230);
  });

  it("reconhece o print (fundo de uma cor só) e a foto (cheia de variação)", () => {
    const print = createGray(100, 100);
    textLines(print);
    expect(looksDigital(print)).toBe(true);
    const photo = createGray(100, 100);
    const random = noise(3);
    photo.data.forEach((_, index) => (photo.data[index] = 200 + random() * 50));
    expect(looksDigital(photo)).toBe(false);
  });
});

describe("papel na foto", () => {
  it("acha os quatro cantos de um papel claro sobre a mesa escura", () => {
    const image = createGray(400, 300, 60);
    fillRect(image, 100, 50, 200, 200, 240);
    const corners = findPaper(image) as { x: number; y: number }[];
    expect(corners).toHaveLength(4);
    expect(corners[0]!.x).toBeCloseTo(100, -1);
    expect(corners[0]!.y).toBeCloseTo(50, -1);
    expect(corners[2]!.x).toBeCloseTo(300, -1);
    expect(corners[2]!.y).toBeCloseTo(250, -1);
  });

  it("não inventa papel quando ele ocupa a foto inteira", () => {
    const image = createGray(400, 300, 240);
    textLines(image);
    expect(findPaper(image)).toBeNull();
  });

  it("estica o papel visto de lado num retângulo", () => {
    const image = createGray(200, 200, 0);
    fillRect(image, 50, 50, 100, 100, 255);
    const straight = straighten(image, [
      { x: 50, y: 50 },
      { x: 150, y: 50 },
      { x: 150, y: 150 },
      { x: 50, y: 150 },
    ]);
    expect([straight.width, straight.height]).toEqual([100, 100]);
    expect(value(straight, 50, 50)).toBe(255);
  });

  it("corta a borda do papel", () => {
    expect([trimEdges(createGray(200, 100), 0.05).width, trimEdges(createGray(200, 100), 0.05).height]).toEqual([180, 90]);
  });
});

describe("luz e alinhamento", () => {
  it("nivela a luz: a sombra vira papel branco e as letras continuam escuras", () => {
    const image = createGray(300, 300);
    for (let y = 0; y < 300; y += 1) for (let x = 0; x < 300; x += 1) image.data[y * 300 + x] = 120 + (x / 300) * 120;
    fillRect(image, 20, 150, 8, 10, 40);
    const even = evenLight(image);
    expect(value(even, 10, 10)).toBeGreaterThan(230);
    expect(value(even, 290, 10)).toBeGreaterThan(230);
    expect(value(even, 24, 155)).toBeLessThan(120);
  });

  it("mede a inclinação do texto e a desfaz", () => {
    const level = createGray(600, 400);
    textLines(level, { left: 60, right: 540, top: 60, bottom: 340 });
    const tilted = rotate(level, 5);
    expect(Math.abs(skewAngle(tilted) - 5)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(skewAngle(rotate(tilted, -skewAngle(tilted))))).toBeLessThanOrEqual(0.5);
    expect(skewAngle(level)).toBe(0);
  });
});

describe("tamanho das letras", () => {
  it("mede a altura das linhas de texto", () => {
    const image = createGray(300, 300);
    textLines(image, { height: 10, step: 30 });
    expect(lineHeight(image)).toBeCloseTo(10, -1);
    expect(lineHeight(createGray(50, 50))).toBeNull();
  });

  it("amplia texto pequeno até umas 40 linhas de altura, e nunca diminui", () => {
    const small = createGray(300, 300);
    textLines(small, { height: 10, step: 30 });
    expect(enlargeForReading(small).width).toBe(1200);
    const big = createGray(300, 300);
    textLines(big, { height: 50, step: 80 });
    expect(enlargeForReading(big)).toBe(big);
  });

  it("o print com letras de tamanho normal não é ampliado, só ganha margem", () => {
    const print = createGray(300, 300);
    textLines(print, { height: 16, step: 30 });
    expect([prepareDigital(print).width, prepareDigital(print).height]).toEqual([364, 364]);
  });
});

describe("grade e margem", () => {
  it("apaga as linhas finas e compridas da tabela e deixa as letras", () => {
    const image = createGray(400, 400);
    fillRect(image, 10, 100, 380, 2, 0);
    fillRect(image, 50, 10, 2, 380, 0);
    fillRect(image, 100, 200, 8, 10, 20);
    const clean = eraseTableLines(image);
    expect(value(clean, 200, 100)).toBe(255);
    expect(value(clean, 50, 300)).toBe(255);
    expect(value(clean, 104, 205)).toBe(20);
  });

  it("põe margem branca em volta", () => {
    const image = createGray(10, 10, 0);
    const padded = pad(image, 5);
    expect([padded.width, padded.height]).toEqual([20, 20]);
    expect(value(padded, 0, 0)).toBe(255);
    expect(value(padded, 7, 7)).toBe(0);
  });
});
