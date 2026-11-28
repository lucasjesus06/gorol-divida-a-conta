/**
 * Motion tokens, copied from the motion prototype (docs/prototipo-motion). The CSS side lives in the
 * "motion" section of globals.css with the same values; tokens.test.ts checks both against the prototype.
 */

export const curves = {
  /** Entrances with overshoot, pops, the logo going back to its place. */
  spring: "cubic-bezier(.34,1.56,.64,1)",
  /** Screens arriving and leaving, the aurora. */
  out: "cubic-bezier(.22,1,.36,1)",
  sheetIn: "cubic-bezier(.34,1.15,.64,1)",
  sheetOut: "cubic-bezier(.32,.72,0,1)",
  /** The outing icon flying to the header. */
  morph: "cubic-bezier(.34,1.18,.64,1)",
  /** Expenses falling into the ring. */
  fall: "cubic-bezier(.55,0,.75,.4)",
  /** A check being drawn. */
  draw: "cubic-bezier(.65,0,.35,1)",
} as const;

export const durations = {
  sheetIn: 600,
  sheetOut: 450,
  morph: 620,
  fall: 520,
  /** The login dive, with cubic acceleration. */
  warp: 1200,
  /** A text being swapped for another. */
  textSwap: 180,
  /** How long a toast stays. */
  toast: 2600,
  /** "Copiar" showing "Copiado". */
  copied: 1600,
} as const;

export const staggers = {
  screen: { step: 60, start: 140 },
  sheet: { step: 50, start: 140 },
  outingTabs: { step: 50, start: 240 },
  loginForm: { step: 60, start: 0 },
  orbit: { step: 45, start: 800 },
  codeSuccess: { step: 55, start: 0 },
  afterWarp: { step: 70, start: 180 },
  qrModule: { step: 8, start: 0 },
} as const;

/** Vibration patterns, in milliseconds. */
export const haptics = {
  touch: 8,
  release: 5,
  select: 6,
  tap: 10,
  half: 12,
  almost: 25,
  start: 15,
  send: 30,
  /** Something needs someone else's look (a receipt that differs). */
  attention: 20,
  success: [10, 30, 40],
  error: [20, 40, 20],
  joinRequest: [8, 40, 8],
} as const;

/** The logo spring: a plain integrator with these constants (mass 1). */
export const logoSpring = { stiffness: 220, damping: 12 } as const;
/** Largest visual displacement of a dragged element: 40 · tanh(d / 40). */
export const RUBBER_BAND = 40;

export const easeOutCubic = (p: number) => 1 - Math.pow(1 - p, 3);
export const easeInCubic = (p: number) => p * p * p;
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
