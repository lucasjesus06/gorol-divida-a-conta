/** A line found by the reader, where it is on the image, and the baseline its letters sit on. */
export type PlacedLine = {
  text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
  baseline: { x0: number; y0: number; x1: number; y1: number };
};

/** The height of the baseline at a given x, following its slope. */
function baselineAt(line: PlacedLine, x: number): number {
  const { x0, y0, x1, y1 } = line.baseline;
  const slope = x1 > x0 ? (y1 - y0) / (x1 - x0) : 0;
  return y0 + slope * (x - x0);
}

/**
 * Rebuilds the rows of a document from where each line was found: pieces of text on the same baseline are one row,
 * read from left to right. The reader may split a row in two (a product on the left, its price far on the right);
 * following the baseline, also when the photo is a little crooked, puts the price back next to the product.
 */
export function joinRows(lines: PlacedLine[]): string {
  const pieces = lines.filter((line) => line.text.trim() !== "").sort((a, b) => a.bbox.x0 - b.bbox.x0);
  const rows: PlacedLine[][] = [];
  for (const piece of pieces) {
    const height = piece.bbox.y1 - piece.bbox.y0;
    const row = rows.find((candidate) => {
      const last = candidate[candidate.length - 1] as PlacedLine;
      return last.bbox.x1 <= piece.bbox.x0 + height && Math.abs(baselineAt(last, piece.baseline.x0) - piece.baseline.y0) <= height * 0.5;
    });
    if (row) row.push(piece);
    else rows.push([piece]);
  }
  const top = (row: PlacedLine[]) => baselineAt(row[0] as PlacedLine, 0);
  return rows
    .sort((a, b) => top(a) - top(b))
    .map((row) => row.map((piece) => piece.text.trim()).join(" "))
    .join("\n");
}
