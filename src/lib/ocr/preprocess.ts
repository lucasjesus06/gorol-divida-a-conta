/**
 * Cleans a picture of a note or a receipt before it is read. Everything here works on a gray image (one byte per
 * pixel, 0 black and 255 white) and does not depend on the browser, so each step can be tested on its own.
 *
 * A photo of paper: the paper is found apart from the table and straightened by its four corners (or cut by the box
 * around it), its edge is trimmed, the light is evened out (shadows and the tint of thermal paper go away), the text is
 * turned level, enlarged until the lines are about 40 pixels tall, the lines of a table are erased, and a white margin
 * goes around. A screenshot or a digital document only gets the margin (and is enlarged when its letters are tiny).
 * The result stays in shades of gray: a hard black and white erases the small commas of thermal paper.
 *
 * Measured on test pictures, a median filter, sharpening and stretching the contrast did not help (the median filter
 * made it worse, softening commas), so they are not used.
 */

export type Gray = { width: number; height: number; data: Uint8ClampedArray<ArrayBuffer> };
export type Point = { x: number; y: number };

const WHITE = 255;

export function createGray(width: number, height: number, fill = WHITE): Gray {
  return { width, height, data: new Uint8ClampedArray(width * height).fill(fill) };
}

/** Color pixels (red, green, blue, alpha) to gray, by how bright each one looks. */
export function toGray(rgba: Uint8ClampedArray, width: number, height: number): Gray {
  const gray = createGray(width, height);
  for (let index = 0; index < width * height; index += 1) {
    const at = index * 4;
    gray.data[index] = 0.299 * (rgba[at] as number) + 0.587 * (rgba[at + 1] as number) + 0.114 * (rgba[at + 2] as number);
  }
  return gray;
}

/** A gray image back to color pixels, for the canvas. */
export function toRgba(gray: Gray): Uint8ClampedArray<ArrayBuffer> {
  const rgba = new Uint8ClampedArray(gray.width * gray.height * 4);
  for (let index = 0; index < gray.width * gray.height; index += 1) {
    const value = gray.data[index] as number;
    rgba.set([value, value, value, 255], index * 4);
  }
  return rgba;
}

const at = (image: Gray, x: number, y: number) => image.data[y * image.width + x] as number;

/** The value of the image between pixels, mixing the four around it; outside the image it is white. */
function sample(image: Gray, x: number, y: number): number {
  const left = Math.floor(x);
  const top = Math.floor(y);
  if (left < 0 || top < 0 || left >= image.width - 1 || top >= image.height - 1) return WHITE;
  const dx = x - left;
  const dy = y - top;
  const upper = at(image, left, top) * (1 - dx) + at(image, left + 1, top) * dx;
  const lower = at(image, left, top + 1) * (1 - dx) + at(image, left + 1, top + 1) * dx;
  return upper * (1 - dy) + lower * dy;
}

export function resize(image: Gray, width: number, height: number): Gray {
  const out = createGray(width, height);
  const scaleX = image.width / width;
  const scaleY = image.height / height;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      out.data[y * width + x] = sample(image, Math.min((x + 0.5) * scaleX - 0.5, image.width - 1.001), Math.min((y + 0.5) * scaleY - 0.5, image.height - 1.001));
    }
  }
  return out;
}

/** A smaller copy, averaging the pixels of each block (fast and without the jagged edges of skipping pixels). */
function shrink(image: Gray, factor: number): Gray {
  const width = Math.max(1, Math.floor(image.width / factor));
  const height = Math.max(1, Math.floor(image.height / factor));
  const out = createGray(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      for (let dy = 0; dy < factor; dy += 1) for (let dx = 0; dx < factor; dx += 1) sum += at(image, x * factor + dx, y * factor + dy);
      out.data[y * width + x] = sum / (factor * factor);
    }
  }
  return out;
}

/** Average of the square of `radius` around each pixel, with running sums so a big radius costs the same as a small one. */
export function boxBlur(image: Gray, radius: number): Gray {
  const { width, height } = image;
  const horizontal = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    let sum = 0;
    for (let x = -radius; x <= radius; x += 1) sum += at(image, Math.min(Math.max(x, 0), width - 1), y);
    for (let x = 0; x < width; x += 1) {
      horizontal[y * width + x] = sum / (2 * radius + 1);
      sum += at(image, Math.min(x + radius + 1, width - 1), y) - at(image, Math.max(x - radius, 0), y);
    }
  }
  const out = createGray(width, height);
  for (let x = 0; x < width; x += 1) {
    let sum = 0;
    for (let y = -radius; y <= radius; y += 1) sum += horizontal[Math.min(Math.max(y, 0), height - 1) * width + x] as number;
    for (let y = 0; y < height; y += 1) {
      out.data[y * width + x] = sum / (2 * radius + 1);
      sum += (horizontal[Math.min(y + radius + 1, height - 1) * width + x] as number) - (horizontal[Math.max(y - radius, 0) * width + x] as number);
    }
  }
  return out;
}

/** The brightest value in the square of `radius` around each pixel: dark letters disappear and the paper stays. */
function maxFilter(image: Gray, radius: number): Gray {
  const { width, height } = image;
  const horizontal = createGray(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let best = 0;
      for (let dx = -radius; dx <= radius; dx += 1) best = Math.max(best, at(image, Math.min(Math.max(x + dx, 0), width - 1), y));
      horizontal.data[y * width + x] = best;
    }
  }
  const out = createGray(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let best = 0;
      for (let dy = -radius; dy <= radius; dy += 1) best = Math.max(best, at(horizontal, x, Math.min(Math.max(y + dy, 0), height - 1)));
      out.data[y * width + x] = best;
    }
  }
  return out;
}

/** The gray level that best splits the image in dark and light (Otsu's method). */
export function otsu(image: Gray): number {
  const histogram = new Array<number>(256).fill(0);
  for (const value of image.data) histogram[value] = (histogram[value] as number) + 1;
  const total = image.data.length;
  let sumAll = 0;
  histogram.forEach((count, value) => (sumAll += count * value));
  let sumDark = 0;
  let countDark = 0;
  let best = 0;
  let threshold = 128;
  for (let value = 0; value < 256; value += 1) {
    countDark += histogram[value] as number;
    if (countDark === 0) continue;
    const countLight = total - countDark;
    if (countLight === 0) break;
    sumDark += value * (histogram[value] as number);
    const meanDark = sumDark / countDark;
    const meanLight = (sumAll - sumDark) / countLight;
    const between = countDark * countLight * (meanDark - meanLight) ** 2;
    if (between > best) {
      best = between;
      threshold = value;
    }
  }
  return threshold;
}

/**
 * Whether the picture is a screenshot or a digital document rather than a photo: those have large areas of exactly one
 * color (the background), which a camera never gives.
 */
export function looksDigital(image: Gray): boolean {
  const histogram = new Array<number>(256).fill(0);
  for (const value of image.data) histogram[value] = (histogram[value] as number) + 1;
  return Math.max(...histogram) / image.data.length > 0.35;
}

/** The biggest connected area brighter than `threshold`, as pixel indexes. */
function biggestBrightArea(small: Gray, threshold: number): number[] {
  const { width, height } = small;
  const label = new Uint8Array(width * height);
  let biggest: number[] = [];
  for (let start = 0; start < width * height; start += 1) {
    if (label[start] === 1 || (small.data[start] as number) <= threshold) continue;
    const region: number[] = [];
    const stack = [start];
    label[start] = 1;
    while (stack.length > 0) {
      const pixel = stack.pop() as number;
      region.push(pixel);
      const x = pixel % width;
      const y = (pixel - x) / width;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const next = ny * width + nx;
        if (label[next] === 0 && (small.data[next] as number) > threshold) {
          label[next] = 1;
          stack.push(next);
        }
      }
    }
    if (region.length > biggest.length) biggest = region;
  }
  return biggest;
}

/**
 * Takes away a light that changes evenly across the photo (brighter on one side, a shadow on the other): the plane that
 * best fits the brightness is subtracted, so the paper stands out from the table by its own brightness.
 */
function flattenGradient(image: Gray): Gray {
  const { width, height } = image;
  // Least squares for brightness = a + b x + c y, with x and y centered so the three unknowns separate.
  const [mx, my] = [(width - 1) / 2, (height - 1) / 2];
  let [sumX, sumY, sumXX, sumYY] = [0, 0, 0, 0];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const value = at(image, x, y);
      sumX += value * (x - mx);
      sumY += value * (y - my);
      sumXX += (x - mx) ** 2;
      sumYY += (y - my) ** 2;
    }
  }
  const [b, c] = [sumXX > 0 ? sumX / sumXX : 0, sumYY > 0 ? sumY / sumYY : 0];
  const out = createGray(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) out.data[y * width + x] = at(image, x, y) - b * (x - mx) - c * (y - my);
  }
  return out;
}

/** How many sides of the image the area touches. */
function bordersTouched(area: number[], width: number, height: number): number {
  const touches = [false, false, false, false];
  for (const pixel of area) {
    const x = pixel % width;
    const y = (pixel - x) / width;
    if (x === 0) touches[0] = true;
    if (y === 0) touches[1] = true;
    if (x === width - 1) touches[2] = true;
    if (y === height - 1) touches[3] = true;
  }
  return touches.filter(Boolean).length;
}

/**
 * The four corners of the paper in a photo (top left, top right, bottom right, bottom left), or null when the paper
 * cannot be told apart from what is around it (it fills the photo, or nothing bright enough stands out).
 *
 * The paper is the biggest bright area. A light table, or light falling on part of it, can join the paper at the first
 * try; then a brighter level is tried, until the area found stands free of the edges of the photo.
 */
export function findPaper(image: Gray): Point[] | null {
  const factor = Math.max(1, Math.floor(Math.max(image.width, image.height) / 300));
  const small = flattenGradient(boxBlur(shrink(image, factor), 2));
  const { width, height } = small;
  const first = otsu(small);
  let biggest: number[] = [];
  for (const step of [0, 1, 2, 3]) {
    const area = biggestBrightArea(small, first + ((WHITE - first) * step) / 5);
    const share = area.length / (width * height);
    if (share < 0.15) break;
    if (share <= 0.9 && bordersTouched(area, width, height) <= 1) {
      biggest = area;
      break;
    }
  }
  if (biggest.length === 0) return null;

  // The extremes of the paper in each diagonal direction are its corners.
  const corners = [
    { score: (x: number, y: number) => -(x + y), best: { x: 0, y: 0 }, value: -Infinity },
    { score: (x: number, y: number) => x - y, best: { x: 0, y: 0 }, value: -Infinity },
    { score: (x: number, y: number) => x + y, best: { x: 0, y: 0 }, value: -Infinity },
    { score: (x: number, y: number) => y - x, best: { x: 0, y: 0 }, value: -Infinity },
  ];
  for (const pixel of biggest) {
    const x = pixel % width;
    const y = (pixel - x) / width;
    for (const corner of corners) {
      const value = corner.score(x, y);
      if (value > corner.value) {
        corner.value = value;
        corner.best = { x, y };
      }
    }
  }
  const quad = corners.map((corner) => ({ x: (corner.best.x + 0.5) * factor, y: (corner.best.y + 0.5) * factor }));
  // A sheet seen from above is close to a rectangle: when the four corners do not enclose most of the paper, they are
  // not its corners (a crumpled or folded note, or something bright touching it), and only the box around it is used.
  const enclosed = polygonArea(quad) / (biggest.length * factor * factor);
  if (!isConvex(quad) || enclosed < 0.85 || enclosed > 1.2) {
    const xs = biggest.map((pixel) => pixel % width);
    const ys = biggest.map((pixel) => Math.floor(pixel / width));
    const [left, right, top, bottom] = [Math.min(...xs) * factor, (Math.max(...xs) + 1) * factor, Math.min(...ys) * factor, (Math.max(...ys) + 1) * factor];
    return [
      { x: left, y: top },
      { x: right, y: top },
      { x: right, y: bottom },
      { x: left, y: bottom },
    ];
  }
  return quad;
}

function polygonArea(points: Point[]): number {
  let area = 0;
  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length] as Point;
    area += point.x * next.y - next.x * point.y;
  });
  return Math.abs(area) / 2;
}

function isConvex(points: Point[]): boolean {
  let sign = 0;
  for (let index = 0; index < points.length; index += 1) {
    const [a, b, c] = [points[index], points[(index + 1) % points.length], points[(index + 2) % points.length]] as Point[];
    const cross = (b!.x - a!.x) * (c!.y - b!.y) - (b!.y - a!.y) * (c!.x - b!.x);
    if (cross !== 0) {
      if (sign !== 0 && Math.sign(cross) !== sign) return false;
      sign = Math.sign(cross);
    }
  }
  return true;
}

/** Solves a small linear system (Gaussian elimination with the largest pivot). */
function solve(matrix: number[][], values: number[]): number[] {
  const size = values.length;
  const rows = matrix.map((row, index) => [...row, values[index] as number]);
  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) if (Math.abs(rows[row]![column]!) > Math.abs(rows[pivot]![column]!)) pivot = row;
    [rows[column], rows[pivot]] = [rows[pivot]!, rows[column]!];
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const ratio = rows[row]![column]! / rows[column]![column]!;
      for (let k = column; k <= size; k += 1) rows[row]![k]! -= ratio * rows[column]![k]!;
    }
  }
  return rows.map((row, index) => row[size]! / row[index]!);
}

/**
 * Stretches the paper given by its four corners into an upright rectangle, so a note photographed at an angle reads as
 * if it were scanned.
 */
export function straighten(image: Gray, corners: Point[]): Gray {
  const [topLeft, topRight, bottomRight, bottomLeft] = corners as [Point, Point, Point, Point];
  const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  const width = Math.round(Math.max(distance(topLeft, topRight), distance(bottomLeft, bottomRight)));
  const height = Math.round(Math.max(distance(topLeft, bottomLeft), distance(topRight, bottomRight)));
  // The transformation from the rectangle (u, v) to the photo (x, y): x = (a u + b v + c) / (g u + h v + 1), and y alike.
  const targets: [Point, Point][] = [
    [{ x: 0, y: 0 }, topLeft],
    [{ x: width, y: 0 }, topRight],
    [{ x: width, y: height }, bottomRight],
    [{ x: 0, y: height }, bottomLeft],
  ];
  const matrix: number[][] = [];
  const values: number[] = [];
  for (const [{ x: u, y: v }, { x, y }] of targets) {
    matrix.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    values.push(x);
    matrix.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    values.push(y);
  }
  const [a, b, c, d, e, f, g, h] = solve(matrix, values) as [number, number, number, number, number, number, number, number];
  const out = createGray(width, height);
  for (let v = 0; v < height; v += 1) {
    for (let u = 0; u < width; u += 1) {
      const w = g * u + h * v + 1;
      out.data[v * width + u] = sample(image, (a * u + b * v + c) / w, (d * u + e * v + f) / w);
    }
  }
  return out;
}

/**
 * Evens out the light: each pixel is divided by the brightness of the paper around it, so shadows, the yellow or blue of
 * thermal paper and a dark corner all become white paper, and the letters keep their contrast.
 */
export function evenLight(image: Gray): Gray {
  const factor = Math.max(1, Math.floor(Math.min(image.width, image.height) / 200));
  const small = shrink(image, factor);
  const paper = boxBlur(maxFilter(small, 4), 4);
  const background = resize(paper, image.width, image.height);
  const out = createGray(image.width, image.height);
  for (let index = 0; index < out.data.length; index += 1) {
    const light = Math.max(background.data[index] as number, 1);
    out.data[index] = Math.min(WHITE, ((image.data[index] as number) / light) * WHITE);
  }
  return out;
}

/** The dark pixels (ink) of a small copy, as points, to measure the text without looking at every pixel. */
function inkPoints(image: Gray, limit: number): { points: Point[]; factor: number } {
  const factor = Math.max(1, Math.floor(Math.max(image.width, image.height) / limit));
  const small = factor > 1 ? shrink(image, factor) : image;
  const threshold = Math.min(otsu(small), 160);
  const points: Point[] = [];
  for (let y = 0; y < small.height; y += 1) for (let x = 0; x < small.width; x += 1) if (at(small, x, y) <= threshold) points.push({ x, y });
  return { points, factor };
}

/**
 * The angle (in degrees) that makes the lines of text level: turned by the right angle, the ink gathers in a few rows
 * with white between them, and the rows get the most uneven.
 */
export function skewAngle(image: Gray, maxDegrees = 15): number {
  const { points } = inkPoints(image, 800);
  if (points.length < 50) return 0;
  const score = (degrees: number) => {
    const radians = (degrees * Math.PI) / 180;
    const [sin, cos] = [Math.sin(radians), Math.cos(radians)];
    const rows = new Map<number, number>();
    for (const { x, y } of points) {
      const row = Math.round(y * cos - x * sin);
      rows.set(row, (rows.get(row) ?? 0) + 1);
    }
    let sum = 0;
    for (const count of rows.values()) sum += count * count;
    return sum;
  };
  let best = 0;
  let bestScore = score(0);
  for (let degrees = -maxDegrees; degrees <= maxDegrees; degrees += 0.5) {
    const value = score(degrees);
    if (value > bestScore) [best, bestScore] = [degrees, value];
  }
  // A finer look around the best half degree.
  for (let degrees = best - 0.4; degrees <= best + 0.4; degrees += 0.1) {
    const value = score(degrees);
    if (value > bestScore) [best, bestScore] = [degrees, value];
  }
  return Math.round(best * 10) / 10;
}

/** Turns the image clockwise by `degrees` around its middle, growing it so no corner is cut; the new corners are white. */
export function rotate(image: Gray, degrees: number): Gray {
  if (degrees === 0) return image;
  const radians = (degrees * Math.PI) / 180;
  const [sin, cos] = [Math.sin(radians), Math.cos(radians)];
  const width = Math.ceil(Math.abs(image.width * cos) + Math.abs(image.height * sin));
  const height = Math.ceil(Math.abs(image.width * sin) + Math.abs(image.height * cos));
  const out = createGray(width, height);
  const [cx, cy, ox, oy] = [image.width / 2, image.height / 2, width / 2, height / 2];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [dx, dy] = [x - ox, y - oy];
      out.data[y * width + x] = sample(image, dx * cos + dy * sin + cx, -dx * sin + dy * cos + cy);
    }
  }
  return out;
}

/** The usual height of a line of text, in pixels, from the rows that have ink; null when no text is found. */
export function lineHeight(image: Gray): number | null {
  const { points, factor } = inkPoints(image, 1200);
  if (points.length < 50) return null;
  const small = { height: Math.ceil(image.height / factor) };
  const rows = new Array<number>(small.height + 1).fill(0);
  for (const { y } of points) rows[y] = (rows[y] as number) + 1;
  const busiest = Math.max(...rows);
  const runs: number[] = [];
  let run = 0;
  for (const count of rows) {
    if (count > busiest * 0.05) run += 1;
    else if (run > 0) {
      runs.push(run);
      run = 0;
    }
  }
  if (run > 0) runs.push(run);
  if (runs.length === 0) return null;
  runs.sort((a, b) => a - b);
  return (runs[Math.floor(runs.length / 2)] as number) * factor;
}

/** The reader works best with lines of text about this tall (letters of some 30 pixels, as at 300 dpi). */
export const TARGET_LINE_HEIGHT = 40;
/** A screenshot with lines shorter than this is enlarged; above it, enlarging only blurs letters that are already clean. */
export const SMALL_DIGITAL_LINE = 12;
/** The largest side after enlarging, so a phone does not run out of memory. */
export const MAX_SIDE = 3600;

/** Enlarges (never shrinks) so the lines of text are about TARGET_LINE_HEIGHT pixels tall, within MAX_SIDE. */
export function enlargeForReading(image: Gray): Gray {
  const height = lineHeight(image);
  if (height === null) return image;
  const scale = Math.min(TARGET_LINE_HEIGHT / height, MAX_SIDE / Math.max(image.width, image.height), 4);
  if (scale <= 1.05) return image;
  return resize(image, Math.round(image.width * scale), Math.round(image.height * scale));
}

/**
 * Erases the lines of a table (the grid of a DANFE), which the reader takes for I, l or underscores: a dark stretch
 * much longer than any letter, across or down, is painted white. Lines thicker than a few pixels are kept (they are
 * not grid lines).
 */
export function eraseTableLines(image: Gray): Gray {
  const { width, height } = image;
  const out = { width, height, data: Uint8ClampedArray.from(image.data) };
  const dark = (x: number, y: number) => at(image, x, y) < 128;
  const minAcross = Math.max(60, Math.round(width * 0.3));
  const minDown = Math.max(60, Math.round(height * 0.15));
  const thin = (isDark: (offset: number) => boolean) => {
    let thickness = 0;
    for (let offset = -4; offset <= 4; offset += 1) if (isDark(offset)) thickness += 1;
    return thickness <= 4;
  };
  for (let y = 0; y < height; y += 1) {
    let start = -1;
    for (let x = 0; x <= width; x += 1) {
      if (x < width && dark(x, y)) {
        if (start === -1) start = x;
      } else if (start !== -1) {
        if (x - start >= minAcross && thin((offset) => y + offset >= 0 && y + offset < height && dark(Math.floor((start + x) / 2), y + offset))) {
          out.data.fill(WHITE, y * width + start, y * width + x);
        }
        start = -1;
      }
    }
  }
  for (let x = 0; x < width; x += 1) {
    let start = -1;
    for (let y = 0; y <= height; y += 1) {
      if (y < height && dark(x, y)) {
        if (start === -1) start = y;
      } else if (start !== -1) {
        if (y - start >= minDown && thin((offset) => x + offset >= 0 && x + offset < width && dark(x + offset, Math.floor((start + y) / 2)))) {
          for (let row = start; row < y; row += 1) out.data[row * width + x] = WHITE;
        }
        start = -1;
      }
    }
  }
  return out;
}

/** A white border all around: the reader misses letters that touch the edge of the image. */
export function pad(image: Gray, margin = 32): Gray {
  const out = createGray(image.width + 2 * margin, image.height + 2 * margin);
  for (let y = 0; y < image.height; y += 1) {
    out.data.set(image.data.subarray(y * image.width, (y + 1) * image.width), (y + margin) * out.width + margin);
  }
  return out;
}

/** Cuts `share` of each side away: the edge of the paper and its shadow, which the reader takes for letters. */
export function trimEdges(image: Gray, share = 0.015): Gray {
  const marginX = Math.round(image.width * share);
  const marginY = Math.round(image.height * share);
  const out = createGray(image.width - 2 * marginX, image.height - 2 * marginY);
  for (let y = 0; y < out.height; y += 1) {
    out.data.set(image.data.subarray((y + marginY) * image.width + marginX, (y + marginY) * image.width + marginX + out.width), y * out.width);
  }
  return out;
}

/** A photo of paper: every step, in order. */
export function preparePhoto(image: Gray): Gray {
  const corners = findPaper(image);
  const paper = corners ? trimEdges(straighten(image, corners)) : image;
  const even = evenLight(paper);
  const level = rotate(even, -skewAngle(even));
  return pad(eraseTableLines(enlargeForReading(level)));
}

/** A screenshot or a digital document: the letters are already clean, so only small text is enlarged, and the margin. */
export function prepareDigital(image: Gray): Gray {
  const height = lineHeight(image);
  return pad(height !== null && height < SMALL_DIGITAL_LINE ? enlargeForReading(image) : image);
}

/** Prepares any picture for reading, telling a photo from a screenshot by itself. */
export function prepareForReading(image: Gray): Gray {
  return looksDigital(image) ? prepareDigital(image) : preparePhoto(image);
}
