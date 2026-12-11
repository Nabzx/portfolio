/**
 * One world: open space.
 *
 * Deep blue ground, stars on three depth planes that shift as you move the
 * cursor, a ringed planet low and right, a spiral galaxy far off, neon rocks
 * tumbling past, and one small pink rocket arcing from bottom left to top
 * right. A comet crosses now and then; shooting stars are more frequent.
 *
 * Dark is the real night. Light is the same scene as a printed plate — ink on
 * paper, multiply instead of lighter.
 */

import { COMET, ROCKET_FRAMES, ROCK_L, ROCK_M, ROCK_S, SAT_FRAMES, type Sprite } from "./sprites";

export type Slot = "a" | "b" | "c" | "d";

export type Palette = {
  bg: string;
  a: string; // warm white — bright stars, the exhaust, the comet
  b: string; // neon pink — the rocket, the near rocks
  c: string; // cool blue — faint stars, the planet, far rocks
  d: string; // violet — the nebula, the galaxy, mid rocks
  grid: string; muted: string; ink: string;
};

export type Path = (t: number) => { x: number; y: number };

export type FlyerSpec = {
  frames: Sprite[];
  fps?: number;
  x: number; y: number;      // start, as fractions (ignored when a path is set)
  speed: number;             // px/s; negative travels left and mirrors the art
  bob?: number; bobHz?: number;
  drift?: number;
  bank?: number;             // tilt into its own motion
  spin?: number;             // or tumble, radians per second
  alpha?: number;            // depth: further things are fainter
  tint?: Slot;               // body colour
  glowTint?: Slot;           // colour of the `o`/`O` cells
  seed: number;
  band?: [number, number];
  path?: Path;               // follow a curve instead of a straight line
  pathMs?: number;           // how long one pass takes
};

export type AmbientSpec = {
  count: number; vx: number; vy: number;
  jitter: number; trail: number; slot: Slot; glyph: number;
};

export type StreakSpec = { every: number; speed: number; slot: Slot; len: number };
export type CometSpec = { every: number; ms: number; tail: number; slot: Slot; tailSlot: Slot };

export type FieldCtx = { cols: number; rows: number; cw: number; ch: number };
export type Put = (col: number, row: number, glyph: number, alpha: number, slot: Slot) => void;
export type FieldFn = (f: FieldCtx, put: Put) => void;

export type World = {
  id: string;
  dark: Palette; light: Palette;
  /** Baked back-to-front. Each layer parallaxes by a different amount. */
  layers: { depth: number; draw: FieldFn }[];
  /** Bright stars, in cells — used for the constellation lines. */
  stars: (cols: number, rows: number) => { c: number; r: number }[];
  flyers: FlyerSpec[];
  ambient: AmbientSpec;
  streaks?: StreakSpec;
  comet?: CometSpec;
};

export function hash(x: number, y: number, s: number): number {
  let a =
    Math.imul(x | 0, 0x27d4eb2d) ^
    Math.imul((y | 0) + 0x165667b1, 0x85ebca6b) ^
    Math.imul((s | 0) + 0x3c6ef372, 0xc2b2ae35);
  a ^= a >>> 15; a = Math.imul(a, 0x2c1b3c6d);
  a ^= a >>> 12; a = Math.imul(a, 0x297a2d39);
  a ^= a >>> 15;
  return (a >>> 0) / 4294967296;
}

// glyph indices into ALPHABET ".,:~;+*xo%#@-=O"
const DOT = 0, COMMA = 1, COLON = 2, TILDE = 3, SEMI = 4, PLUS = 5,
  STAR = 6, EX = 7, OH = 8, PCT = 9, HASH = 10, AT = 11, DASH = 12, EQ = 13;

/* ───────────────────────────── the backdrop ───────────────────────────── */

/** A ringed planet, low and to the right. */
const planet: FieldFn = ({ cols, rows, cw, ch }, put) => {
  const cx = cols * 0.8 * cw;
  const cy = rows * 1.02 * ch;
  const R = rows * 0.56 * ch;
  const tilt = -0.22;
  const cos = Math.cos(tilt), sin = Math.sin(tilt);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const dx = c * cw - cx;
      const dy = r * ch - cy;
      const u = (dx * cos - dy * sin) / (R * 2.05);
      const v = (dx * sin + dy * cos) / (R * 0.46);
      const rr = Math.sqrt(u * u + v * v);
      if (rr > 0.76 && rr < 1.0 && hash(c, r, 55) > 0.25) {
        const band = Math.abs(rr - 0.88) / 0.12;
        put(c, r, band < 0.45 ? EQ : DASH, 0.5 - band * 0.2, "c");
      }
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const dx = (c * cw - cx) / R;
      const dy = (r * ch - cy) / R;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 1) continue;
      if (Math.abs(d - 1) < 0.012) { put(c, r, EQ, 0.75, "c"); continue; }
      const lit = Math.max(0, -dx * 0.55 - dy * 0.84) * (1 - d * 0.35);
      const bands = 0.5 + 0.5 * Math.sin(dy * 9 + Math.sin(dx * 3) * 0.6);
      const v = lit * (0.55 + bands * 0.65);
      if (v < 0.07) continue;
      const g = v > 0.46 ? PCT : v > 0.3 ? EX : v > 0.18 ? COLON : DOT;
      if (hash(c, r, 7) > 0.12) put(c, r, g, Math.min(0.78, 0.2 + v), "c");
    }
  }
};

/** A barred spiral, far enough away to be a smudge with structure. */
const galaxy: FieldFn = ({ cols, rows }, put) => {
  const gx = cols * 0.17, gy = rows * 0.2;
  const R = Math.min(cols, rows) * 0.26;
  const rot = -0.5;
  const cos = Math.cos(rot), sin = Math.sin(rot);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const dx = c - gx;
      const dy = (r - gy) * 1.5; // cells are tall, so square them up first
      const u = (dx * cos - dy * sin) / R;
      const v = ((dx * sin + dy * cos) / R) / 0.52; // squashed: seen near edge-on
      const rad = Math.sqrt(u * u + v * v);
      if (rad > 1) continue;
      const core = Math.max(0, 1 - rad * 4.2);
      // two arms winding out from the centre
      const th = Math.atan2(v, u);
      const arm = Math.cos(2 * (th - Math.log(Math.max(rad, 0.06)) * 2.1));
      const inArm = Math.max(0, arm) ** 2.4 * (1 - rad) * 0.85;
      const val = core + inArm;
      if (val < 0.07) continue;
      if (hash(c, r, 171) > 0.42 + val * 0.4) continue;
      put(c, r, val > 0.55 ? SEMI : val > 0.3 ? COLON : DOT, Math.min(0.6, 0.12 + val * 0.6), "d");
    }
  }
};

/** What is left of the nebula: one violet bank, low and right. */
const nebula: FieldFn = ({ cols, rows }, put) => {
  const clouds = [
    { x: 0.84, y: 0.78, rx: 0.26, ry: 0.22, k: 4 },
    { x: 0.72, y: 0.92, rx: 0.19, ry: 0.15, k: 5 },
  ];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let v = 0;
      for (const cl of clouds) {
        const dx = (c / cols - cl.x) / cl.rx;
        const dy = (r / rows - cl.y) / cl.ry;
        const d = dx * dx + dy * dy;
        if (d < 1) v = Math.max(v, (1 - d) * (0.65 + hash(c >> 2, r >> 2, cl.k) * 0.6));
      }
      if (v < 0.06) continue;
      if (hash(c, r, 71) > 0.3 + v * 0.5) continue;
      const g = v > 0.62 ? SEMI : v > 0.42 ? COLON : v > 0.22 ? COMMA : DOT;
      put(c, r, g, Math.min(0.5, 0.12 + v * 0.46), "d");
    }
  }
};

const BRIGHT = 0.9986, PINK = 0.9972, MID = 0.9955, FAINT = 0.986, DUST = 0.94;

const deepField: World = {
  id: "deep-field",
  dark: {
    bg: "#071a37",
    a: "#f4f0e6",
    b: "#ff2e9a",
    c: "#7b93d6",
    d: "#b24ddb",
    grid: "rgba(150,180,255,0.055)",
    muted: "#93a3c8",
    ink: "#eef2fb",
  },
  light: {
    bg: "#eef1f6",
    a: "#17233c",
    b: "#c01f73",
    c: "#6d7d9e",
    d: "#8d3f9e",
    grid: "rgba(50,85,164,0.10)",
    muted: "#5c6675",
    ink: "#10192b",
  },
  layers: [
    // far: the gas, the galaxy, the planet and the faintest dust
    {
      depth: 3,
      draw: (f, put) => {
        nebula(f, put);
        galaxy(f, put);
        planet(f, put);
        for (let r = 0; r < f.rows; r++)
          for (let c = 0; c < f.cols; c++)
            if (hash(c, r, 101) > DUST && hash(c, r, 101) <= FAINT) put(c, r, DOT, 0.3, "c");
      },
    },
    // mid
    {
      depth: 9,
      draw: ({ cols, rows }, put) => {
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < cols; c++) {
            const h = hash(c, r, 101);
            if (h > FAINT && h <= MID) put(c, r, COLON, 0.5, "c");
          }
      },
    },
    // near: the stars that actually read as stars
    {
      depth: 20,
      draw: ({ cols, rows }, put) => {
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < cols; c++) {
            const h = hash(c, r, 101);
            if (h > BRIGHT) put(c, r, STAR, 1, "a");
            else if (h > PINK) put(c, r, STAR, 0.95, "b");
            else if (h > MID) put(c, r, PLUS, 0.72, "a");
          }
      },
    },
  ],
  stars: (cols, rows) => {
    const out: { c: number; r: number }[] = [];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) if (hash(c, r, 101) > MID) out.push({ c, r });
    return out;
  },
  flyers: [
    // the rocket, arcing from bottom left to top right
    {
      frames: ROCKET_FRAMES, fps: 10, x: 0, y: 0, speed: 1, seed: 3,
      tint: "b", glowTint: "a", bank: 0,
      pathMs: 27_000,
      path: (t) => ({
        x: -0.08 + 1.16 * t + 0.05 * Math.sin(t * Math.PI * 2),
        y: 0.9 - 0.74 * Math.pow(t, 1.7) + 0.06 * Math.sin(t * Math.PI * 2),
      }),
    },

    // a satellite tracking the other way
    { frames: SAT_FRAMES, fps: 3, x: 0.9, y: 0.16, speed: -13, spin: 0, alpha: 0.9, tint: "c", drift: 3, seed: 71, band: [0.1, 0.26] },

    // three rocks only: one near and pink, one mid and violet, one far and cold
    { frames: [ROCK_L], x: 0.68, y: 0.7, speed: -15, spin: 0.19, alpha: 1, tint: "b", drift: 5, seed: 31, band: [0.58, 0.88] },
    { frames: [ROCK_M], x: 0.3, y: 0.24, speed: -10, spin: -0.27, alpha: 0.72, tint: "d", drift: 4, seed: 43, band: [0.12, 0.34] },
    { frames: [ROCK_S], x: 0.5, y: 0.52, speed: -6, spin: 0.44, alpha: 0.46, tint: "c", drift: 3, seed: 59, band: [0.44, 0.62] },
  ],
  ambient: { count: 30, vx: -5, vy: 1, jitter: 0.2, trail: 0, slot: "c", glyph: DOT },
  streaks: { every: 5200, speed: 900, slot: "a", len: 9 },
  comet: { every: 23_000, ms: 9_000, tail: 46, slot: "a", tailSlot: "b" },
};

export const WORLDS: World[] = [deepField];
export const WORLD = deepField;
