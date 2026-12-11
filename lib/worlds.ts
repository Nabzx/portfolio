/**
 * One world: open space.
 *
 * A thick starfield with a pink nebula bleeding through it, a small ringed
 * planet sitting low, rocks tumbling past on three depth planes, and one
 * little rocket crossing all of it.
 *
 * Dark is the real night. Light is the same scene as a printed plate — ink on
 * paper, multiply instead of lighter.
 */

import { PEBBLE, ROCKET_FRAMES, ROCK_L, ROCK_M, ROCK_S, type Sprite } from "./sprites";

export type Slot = "a" | "b" | "c" | "d" | "foam";

export type Palette = {
  bg: string;
  a: string; // warm white — the rocket, the brightest stars
  b: string; // hot pink — the exhaust, accent stars
  c: string; // cool blue — rocks, faint stars, the planet
  d: string; // nebula
  foam: string;
  grid: string; muted: string; ink: string;
};

export type FlyerSpec = {
  frames: Sprite[];
  fps?: number;
  x: number; y: number;      // start, as fractions
  speed: number;             // px/s; negative travels left and mirrors the art
  bob?: number; bobHz?: number;
  drift?: number;            // slow vertical wander
  bank?: number;             // tilt into its own motion, radians
  spin?: number;             // or tumble, radians per second
  alpha?: number;            // depth: further things are fainter
  tint?: Slot;               // recolour the body
  seed: number;
  band?: [number, number];
};

export type SpineSpec = {
  len: number; link: number; speed: number; wander: number;
  swish: number; swishHz: number; maxW: number; peak: number;
  slot: Slot; rise: number; homeX: number | null; homePull: number;
  x: number; y: number; a: number; seed: number;
};

export type AmbientSpec = {
  count: number; vx: number; vy: number;
  jitter: number; trail: number; slot: Slot; glyph: number;
};

/** Shooting stars: rare, fast, gone in under a second. */
export type StreakSpec = { every: number; speed: number; slot: Slot; len: number };

export type FieldCtx = { cols: number; rows: number; cw: number; ch: number };
export type Put = (col: number, row: number, glyph: number, alpha: number, slot: Slot) => void;
export type Blit = (sp: Sprite, col: number, row: number, slot?: Slot, aScale?: number) => void;
export type FieldFn = (f: FieldCtx, put: Put, blit: Blit) => void;

export type World = {
  id: string;
  dark: Palette; light: Palette;
  flyers: FlyerSpec[];
  spines: SpineSpec[];
  ambient: AmbientSpec;
  streaks?: StreakSpec;
  field: FieldFn;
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

const deepField: World = {
  id: "deep-field",
  dark: {
    bg: "#04060e",
    a: "#efeade",
    b: "#ff5fa2",
    c: "#6479b8",
    d: "#c75bb0",
    foam: "#9db0ff",
    grid: "rgba(150,170,255,0.05)",
    muted: "#8b93b5",
    ink: "#eef1f8",
  },
  light: {
    bg: "#eef0f3",
    a: "#16233a",
    b: "#bb2e70",
    c: "#71809c",
    d: "#9c4a8c",
    foam: "#2f4a63",
    grid: "rgba(50,85,164,0.10)",
    muted: "#5c6675",
    ink: "#10192b",
  },
  flyers: [
    // the rocket
    { frames: ROCKET_FRAMES, fps: 10, x: 0.18, y: 0.3, speed: 30, bob: 8, bobHz: 0.13, drift: 20, bank: 0.16, seed: 3, band: [0.1, 0.42] },

    // near rocks: bigger, faster, brighter
    { frames: [ROCK_L], x: 0.62, y: 0.72, speed: -17, spin: 0.22, alpha: 0.95, tint: "c", drift: 5, seed: 31, band: [0.6, 0.9] },
    { frames: [ROCK_M], x: 0.2, y: 0.84, speed: -21, spin: -0.33, alpha: 0.9, tint: "c", drift: 6, seed: 37, band: [0.72, 0.94] },
    { frames: [ROCK_L], x: 0.88, y: 0.58, speed: -15, spin: -0.17, alpha: 0.85, tint: "c", drift: 4, seed: 41, band: [0.5, 0.74] },

    // mid rocks
    { frames: [ROCK_M], x: 0.45, y: 0.17, speed: -11, spin: 0.26, alpha: 0.62, tint: "c", drift: 4, seed: 43, band: [0.08, 0.3] },
    { frames: [ROCK_S], x: 0.75, y: 0.44, speed: -9, spin: 0.41, alpha: 0.58, tint: "c", drift: 3, seed: 47, band: [0.36, 0.56] },
    { frames: [ROCK_S], x: 0.12, y: 0.62, speed: -10, spin: -0.47, alpha: 0.55, tint: "c", drift: 3, seed: 53, band: [0.54, 0.74] },

    // far pebbles: slow, faint, barely there
    { frames: [PEBBLE], x: 0.33, y: 0.5, speed: -5, spin: 0.6, alpha: 0.34, tint: "c", seed: 59, band: [0.44, 0.6] },
    { frames: [PEBBLE], x: 0.92, y: 0.26, speed: -4, spin: -0.7, alpha: 0.3, tint: "c", seed: 61, band: [0.16, 0.34] },
    { frames: [PEBBLE], x: 0.56, y: 0.9, speed: -6, spin: 0.5, alpha: 0.32, tint: "c", seed: 67, band: [0.84, 0.96] },
  ],
  spines: [],
  ambient: { count: 30, vx: -5, vy: 1, jitter: 0.2, trail: 0, slot: "c", glyph: DOT },
  streaks: { every: 5200, speed: 900, slot: "a", len: 9 },
  field: ({ cols, rows, cw, ch }, put) => {
    /* the nebula: two soft clouds of pink bleeding across the field, built from
       a few overlapping blobs so the edges stay irregular */
    const clouds = [
      { x: 0.26, y: 0.26, rx: 0.3, ry: 0.26, k: 1 },
      { x: 0.36, y: 0.4, rx: 0.22, ry: 0.17, k: 2 },
      { x: 0.14, y: 0.14, rx: 0.17, ry: 0.15, k: 3 },
      { x: 0.84, y: 0.78, rx: 0.26, ry: 0.22, k: 4 },
      { x: 0.72, y: 0.9, rx: 0.19, ry: 0.15, k: 5 },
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
        // grainy, so it reads as gas rather than a gradient
        const n = hash(c, r, 71);
        if (n > 0.34 + v * 0.58) continue;
        const g = v > 0.62 ? SEMI : v > 0.42 ? COLON : v > 0.22 ? COMMA : DOT;
        put(c, r, g, Math.min(0.62, 0.16 + v * 0.56), "d");
      }
    }

    // starfield, over the top of the gas
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const h = hash(c, r, 101);
        if (h > 0.9985) put(c, r, STAR, 1, "a");
        else if (h > 0.9955) put(c, r, PLUS, 0.72, h > 0.997 ? "b" : "a"); // a few burn pink
        else if (h > 0.986) put(c, r, COLON, 0.5, "c");
        else if (h > 0.94) put(c, r, DOT, 0.34, "c");
      }
    }

    // a small ringed planet, sitting low
    const cx = cols * 0.86 * cw;
    const cy = rows * 0.92 * ch;
    const R = Math.min(cols * cw, rows * ch) * 0.17;
    const tilt = -0.3;
    const cos = Math.cos(tilt), sin = Math.sin(tilt);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const dx = c * cw - cx;
        const dy = r * ch - cy;
        const u = (dx * cos - dy * sin) / (R * 2.1);
        const v = (dx * sin + dy * cos) / (R * 0.44);
        const rr = Math.sqrt(u * u + v * v);
        if (rr > 0.74 && rr < 1.0 && hash(c, r, 55) > 0.3)
          put(c, r, Math.abs(rr - 0.87) < 0.06 ? EQ : DASH, 0.42, "c");
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const dx = (c * cw - cx) / R;
        const dy = (r * ch - cy) / R;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > 1) continue;
        if (Math.abs(d - 1) < 0.03) { put(c, r, EQ, 0.7, "c"); continue; }
        const lit = Math.max(0, -dx * 0.5 - dy * 0.86) * (1 - d * 0.3);
        const bands = 0.5 + 0.5 * Math.sin(dy * 7 + Math.sin(dx * 3) * 0.6);
        const val = lit * (0.55 + bands * 0.6);
        if (val < 0.08) continue;
        if (hash(c, r, 7) > 0.15)
          put(c, r, val > 0.45 ? PCT : val > 0.28 ? EX : COLON, Math.min(0.72, 0.2 + val), "c");
      }
    }
  },
};

export const WORLDS: World[] = [deepField];
