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
  /** 0 = the text clearing can erase it; 0.5 = it only ever half-fades. */
  maskFloor?: number;
  path?: Path;               // follow a curve instead of a straight line
  pathMs?: number;           // how long one pass takes
};

/** In from the left, hold station over the planet, out again, then a long rest. */
export type SatelliteSpec = {
  frames: Sprite[]; fps: number;
  hoverX: number; hoverY: number;   // station, as fractions
  enterMs: number; hoverMs: number; exitMs: number; restMs: number;
  bob: number; bobHz: number;
  tint: Slot; glow: Slot;
};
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
  /** Bright stars, in cells — used for the constellation lines. */
  stars: (cols: number, rows: number) => { c: number; r: number }[];
  flyers: FlyerSpec[];
  satellite?: SatelliteSpec;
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
  const R = rows * 0.48 * ch;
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
  const gx = cols * 0.13, gy = rows * 0.17;
  const R = Math.min(cols, rows) * 0.2;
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
      draw: (f, put, blit) => {
        nebula(f, put, blit);
        galaxy(f, put, blit);
        planet(f, put, blit);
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
      draw: ({ cols, rows }, put, blit) => {
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < cols; c++) {
            const h = hash(c, r, 101);
            if (h > BRIGHT) put(c, r, STAR, 1, "a");
            else if (h > PINK) put(c, r, STAR, 0.95, "b");
            else if (h > MID) put(c, r, PLUS, 0.72, "a");
          }
        // parked high and left, where neither the rocket nor the links reach
        blit(ROCK_L, Math.round(cols * 0.3), Math.round(rows * 0.24), "b", "b", 1);
        blit(ROCK_M, Math.round(cols * 0.45), Math.round(rows * 0.1), "d", "d", 0.8);
        blit(ROCK_S, Math.round(cols * 0.17), Math.round(rows * 0.44), "c", "c", 0.6);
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
    /* The rocket runs low across the bottom, then sweeps up the right-hand
       side — it never passes near the links, so it never has to fade. */
    {
      frames: ROCKET_FRAMES, fps: 10, x: 0, y: 0, speed: 1, seed: 3,
      tint: "b", glowTint: "a", bank: 0, maskFloor: 0.55,
      pathMs: 24_000,
      path: (t) => {
        const climb = (() => {
          const u = Math.min(1, Math.max(0, (t - 0.55) / 0.45));
          return u * u * (3 - 2 * u);
        })();
        return {
          x: -0.1 + 1.2 * t,
          y: 0.84 - 0.7 * climb + 0.05 * Math.sin(t * Math.PI * 2),
        };
      },
    },
  ],
  satellite: {
    frames: SAT_FRAMES, fps: 3,
    hoverX: 0.74, hoverY: 0.52,
    enterMs: 9_000, hoverMs: 11_000, exitMs: 7_000, restMs: 16_000,
    bob: 26, bobHz: 0.26,
    tint: "c", glow: "a",
  },
  comet: { every: 23_000, ms: 9_000, tail: 46, slot: "a", tailSlot: "b" },
};

export const WORLDS: World[] = [deepField];
export const WORLD = deepField;
