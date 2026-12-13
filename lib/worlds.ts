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

import { COMET, type Sprite } from "./sprites";
import { shadeAt, type Prim } from "./figures";

export type Slot = "a" | "b" | "c" | "d";

export type Palette = {
  bg: string;
  a: string; // warm white — bright stars, the exhaust, the comet
  b: string; // neon pink — the rocket, the near rocks
  c: string; // cool blue — faint stars, the planet, far rocks
  d: string; // violet — the nebula, the galaxy, mid rocks
  foam: string; // the crest of the tide, as one world hands to the next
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
  /** 0 = the text clearing can erase it; 0.5 = it only ever half-fades. */
  maskFloor?: number;
  path?: Path;               // follow a curve instead of a straight line
  pathMs?: number;           // how long one pass takes
};

export type StreakSpec = { every: number; speed: number; slot: Slot; len: number };

export type CometSpec = { every: number; ms: number; tail: number; slot: Slot; tailSlot: Slot };

export type FieldCtx = { cols: number; rows: number; cw: number; ch: number };
export type Put = (col: number, row: number, glyph: number, alpha: number, slot: Slot) => void;
export type Blit = (sp: Sprite, col: number, row: number, tint: Slot, glow: Slot, aScale?: number) => void;
export type FieldFn = (f: FieldCtx, put: Put, blit: Blit) => void;

export type World = {
  id: string;
  dark: Palette; light: Palette;
  /** Baked back-to-front. Each layer parallaxes by a different amount. */
  layers: { depth: number; draw: FieldFn }[];
  /** Bake the backdrop on a finer grid: 0.5 halves the cell, doubling detail. */
  cellScale?: number;
  /** Points the constellation lines may join, in cells. Optional. */
  stars?: (cols: number, rows: number) => { c: number; r: number }[];
  flyers: FlyerSpec[];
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

/**
 * A planet. `ring` adds a tilted ring system; `lit` is the direction the light
 * comes from. Banded cloud texture, speckled so it reads as drawn.
 */
function planetAt(
  xf: number, yf: number, rf: number,
  opts: { ring?: boolean; slot?: Slot; alpha?: number; tilt?: number; seed?: number } = {},
): FieldFn {
  const { ring = false, slot = "c", alpha = 1, tilt = -0.22, seed = 7 } = opts;
  return ({ cols, rows, cw, ch }, put) => {
    const cx = cols * xf * cw;
    const cy = rows * yf * ch;
    const R = rows * rf * ch;
    if (ring) {
      const cos = Math.cos(tilt), sin = Math.sin(tilt);
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const dx = c * cw - cx, dy = r * ch - cy;
          const u = (dx * cos - dy * sin) / (R * 2.05);
          const v = (dx * sin + dy * cos) / (R * 0.46);
          const rr = Math.sqrt(u * u + v * v);
          if (rr > 0.76 && rr < 1.0 && hash(c, r, 55 + seed) > 0.25) {
            const band = Math.abs(rr - 0.88) / 0.12;
            put(c, r, band < 0.45 ? EQ : DASH, (0.5 - band * 0.2) * alpha, slot);
          }
        }
    }
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const dx = (c * cw - cx) / R, dy = (r * ch - cy) / R;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > 1) continue;
        const rim = Math.max(0.022, (1.3 * cw) / R);
        if (Math.abs(d - 1) < rim) { put(c, r, EQ, Math.min(1, 0.9 * alpha), slot); continue; }
        const lit = Math.max(0, -dx * 0.55 - dy * 0.84) * (1 - d * 0.35);
        const bands = 0.5 + 0.5 * Math.sin(dy * 9 + Math.sin(dx * 3) * 0.6);
        const v = lit * (0.55 + bands * 0.65);
        if (v < 0.07) continue;
        const g = v > 0.46 ? PCT : v > 0.3 ? EX : v > 0.18 ? COLON : DOT;
        if (hash(c, r, seed) > 0.1) put(c, r, g, Math.min(0.85, 0.26 + v * 1.1) * alpha, slot);
      }
  };
}

/** The sky's planets: one ringed giant low and right, three smaller ones. */
const planets: FieldFn[] = [
  planetAt(0.8, 1.02, 0.48, { ring: true, seed: 7 }),
  planetAt(0.78, 0.21, 0.1, { slot: "d", alpha: 0.95, seed: 23 }),
  planetAt(0.13, 0.7, 0.085, { slot: "c", alpha: 0.85, seed: 31 }),
  planetAt(0.33, 0.87, 0.05, { slot: "b", alpha: 0.8, seed: 41 }),
];

/** A barred spiral, far enough away to be a smudge with structure. */
const galaxy: FieldFn = ({ cols, rows }, put) => {
  const gx = cols * 0.16, gy = rows * 0.19;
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

/** Faint banks of gas and dust, spread across the whole field. */
const nebula: FieldFn = ({ cols, rows }, put) => {
  const clouds = [
    { x: 0.84, y: 0.78, rx: 0.26, ry: 0.22, k: 4 },
    { x: 0.72, y: 0.92, rx: 0.19, ry: 0.15, k: 5 },
    { x: 0.1, y: 0.62, rx: 0.24, ry: 0.3, k: 6 },
    { x: 0.42, y: 0.88, rx: 0.3, ry: 0.18, k: 7 },
    { x: 0.6, y: 0.1, rx: 0.3, ry: 0.2, k: 8 },
    { x: 0.95, y: 0.34, rx: 0.2, ry: 0.26, k: 9 },
    { x: 0.3, y: 0.3, rx: 0.28, ry: 0.24, k: 10 },
    { x: 0.52, y: 0.58, rx: 0.34, ry: 0.22, k: 11 },
    { x: 0.08, y: 0.12, rx: 0.22, ry: 0.2, k: 12 },
    { x: 0.68, y: 0.74, rx: 0.26, ry: 0.2, k: 13 },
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
      if (hash(c, r, 71) > 0.3 + v * 0.52) continue;
      const g = v > 0.62 ? SEMI : v > 0.42 ? COLON : v > 0.22 ? COMMA : DOT;
      // roughly a third of the gas burns pink rather than violet
      const pink = hash(c >> 3, r >> 3, 137) > 0.66;
      put(c, r, g, Math.min(0.46, 0.1 + v * 0.44), pink ? "b" : "d");
    }
  }
};

const BRIGHT = 0.9972, PINK = 0.9948, MID = 0.989, FAINT = 0.966, DUST = 0.862;

const deepField: World = {
  id: "deep-field",
  dark: {
    bg: "#071a37",
    a: "#f4f0e6",
    b: "#ff2e9a",
    c: "#7b93d6",
    d: "#b24ddb",
    foam: "#ff9fd6",
    grid: "rgba(150,180,255,0.055)",
    muted: "#ff2e9a",
    ink: "#ffa8dc",
  },
  light: {
    bg: "#eef1f6",
    a: "#17233c",
    b: "#c01f73",
    c: "#6d7d9e",
    d: "#8d3f9e",
    foam: "#8d2f6a",
    grid: "rgba(50,85,164,0.10)",
    muted: "#e0007a",
    ink: "#99004f",
  },
  layers: [
    // far: the gas, the galaxy, the planet and the faintest dust
    {
      depth: 3,
      draw: (f, put, blit) => {
        nebula(f, put, blit);
        galaxy(f, put, blit);
        for (const p of planets) p(f, put, blit);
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
    // near: the stars that read as stars, and the three parked rocks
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
  flyers: [],
  streaks: { every: 1700, speed: 980, slot: "a", len: 11 },
  comet: { every: 23_000, ms: 9_000, tail: 46, slot: "a", tailSlot: "b" },
};

/* ─────────────────────────── 2. the fresco ──────────────────────────────
   Two figures reaching for one another across the frame, fingers not quite
   meeting — the oldest gesture in Western painting, and long out of any
   copyright. Modelled from lit primitives rather than drawn as sprites, so
   the limbs are round and the light does the work.                         */

/** Reclining on the left, propped on one arm, the other extended right. */
/*
 * Cropped right in to the two hands. A whole figure cannot survive this grid —
 * a head would be six characters across — but a hand at this scale has room
 * for actual fingers, and the hands are the part everybody knows anyway.
 */

/** The reaching hand, in from the lower left. */
const ADAM: Prim[] = [
  { k: "cap", x1: -0.02, y1: 0.85, r1: 0.05, x2: 0.215, y2: 0.705, r2: 0.04 },   // forearm
  { k: "ell", x: 0.295, y: 0.662, rx: 0.072, ry: 0.05, rot: -0.42 },              // back of the hand
  { k: "cap", x1: 0.3, y1: 0.642, r1: 0.019, x2: 0.452, y2: 0.572, r2: 0.0105 },  // index finger
  { k: "cap", x1: 0.3, y1: 0.682, r1: 0.017, x2: 0.4, y2: 0.647, r2: 0.012 },     // middle, folded
  { k: "cap", x1: 0.296, y1: 0.704, r1: 0.016, x2: 0.382, y2: 0.677, r2: 0.011 }, // ring
  { k: "cap", x1: 0.29, y1: 0.722, r1: 0.014, x2: 0.362, y2: 0.703, r2: 0.0095 },// little
  { k: "cap", x1: 0.262, y1: 0.642, r1: 0.018, x2: 0.33, y2: 0.606, r2: 0.012 }, // thumb
];

/** The hand reaching back, in from the right. */
const CREATOR: Prim[] = [
  { k: "cap", x1: 1.02, y1: 0.78, r1: 0.05, x2: 0.775, y2: 0.672, r2: 0.04 },    // forearm
  { k: "ell", x: 0.692, y: 0.635, rx: 0.07, ry: 0.049, rot: 0.34 },               // back of the hand
  { k: "cap", x1: 0.69, y1: 0.616, r1: 0.019, x2: 0.492, y2: 0.565, r2: 0.0105 }, // index finger
  { k: "cap", x1: 0.688, y1: 0.654, r1: 0.017, x2: 0.586, y2: 0.63, r2: 0.012 },  // middle, folded
  { k: "cap", x1: 0.692, y1: 0.674, r1: 0.016, x2: 0.602, y2: 0.657, r2: 0.011 }, // ring
  { k: "cap", x1: 0.698, y1: 0.692, r1: 0.014, x2: 0.624, y2: 0.68, r2: 0.0095 },// little
  { k: "cap", x1: 0.726, y1: 0.612, r1: 0.018, x2: 0.654, y2: 0.586, r2: 0.012 },// thumb
];

/** A fall of cloth behind the right hand. */
const MANTLE: Prim[] = [{ k: "ell", x: 0.87, y: 0.76, rx: 0.19, ry: 0.13, rot: -0.28 }];

/** Map a lit figure onto the glyph grid: bright reads as dense, dark as sparse. */
function figureLayer(prims: Prim[], opts: { slotLit?: Slot; slotMid?: Slot; slotDark?: Slot; scale?: number; light?: [number, number, number] } = {}): FieldFn {
  const { slotLit = "a", slotMid = "d", slotDark = "c", scale = 1, light } = opts;
  return ({ cols, rows, cw, ch }, put) => {
    const W = cols * cw, H = rows * ch;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const b = shadeAt(c * cw, r * ch, prims, W, H, { light });
        if (b < 0) continue;
        const v = Math.min(1, b * scale);
        if (v < 0.05) continue;
        const gi = Math.min(11, Math.floor(Math.pow(v, 0.9) * 12));
        const slot = v > 0.56 ? slotLit : v > 0.3 ? slotMid : slotDark;
        put(c, r, gi, 0.3 + v * 0.7, slot);
      }
  };
}

/** Warm plaster, crazed with age, and a glow where the hands nearly meet. */
const plaster: FieldFn = ({ cols, rows }, put) => {
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const n = hash(c, r, 7);
      if (n > 0.955) put(c, r, DOT, 0.2, "c");
      const crack = Math.sin(c * 0.09 + Math.sin(r * 0.07) * 2.6) + Math.sin(r * 0.11 + Math.sin(c * 0.05) * 2.2);
      if (Math.abs(crack) < 0.012 && hash(c, r, 9) > 0.4) put(c, r, COMMA, 0.34, "c");
      // the light gathers around the gap between the fingertips
      const dx = (c / cols - 0.474) / 0.4, dy = (r / rows - 0.687) / 0.34;
      const g = Math.max(0, 1 - (dx * dx + dy * dy));
      if (g > 0.04 && hash(c, r, 61) > 0.62) put(c, r, g > 0.5 ? COLON : DOT, g * 0.44, "b");
    }
};

const fresco: World = {
  id: "fresco",
  // a painted surface wants resolution more than it wants legible letters
  cellScale: 0.42,
  dark: {
    bg: "#150e08",
    a: "#f6e6c2",
    b: "#f0a93f",
    c: "#8a6040",
    d: "#c4804e",
    foam: "#ffd98a",
    grid: "rgba(240,200,150,0.05)",
    muted: "#e0ad51",
    ink: "#ffe6b4",
  },
  light: {
    bg: "#efe6d2",
    a: "#2e2112",
    b: "#96650f",
    c: "#8a6a4a",
    d: "#9c5f38",
    foam: "#6b4a12",
    grid: "rgba(90,60,30,0.10)",
    muted: "#8a5812",
    ink: "#45300a",
  },
  layers: [
    { depth: 3, draw: plaster },
    { depth: 9, draw: figureLayer(MANTLE, { slotLit: "d", slotMid: "c", slotDark: "c", scale: 0.72, light: [-0.4, -0.5, 0.77] }) },
    { depth: 16, draw: (f, put, blit) => { figureLayer(ADAM)(f, put, blit); figureLayer(CREATOR)(f, put, blit); } },
  ],
  flyers: [],
};

export const WORLDS: World[] = [deepField, fresco];
