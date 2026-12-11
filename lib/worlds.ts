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

import { COMET, ROCKET_FRAMES, type Sprite } from "./sprites";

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
      if (hash(c, r, 71) > 0.22 + v * 0.46) continue;
      const g = v > 0.62 ? SEMI : v > 0.42 ? COLON : v > 0.22 ? COMMA : DOT;
      put(c, r, g, Math.min(0.42, 0.1 + v * 0.4), "d");
    }
  }
};

const BRIGHT = 0.9972, PINK = 0.9948, MID = 0.989, FAINT = 0.966, DUST = 0.862;

/** Waypoints of the rocket's circuit, in screen fractions. */
const FLIGHT: [number, number][] = [
  [-0.14, 0.5],   // in from the middle left
  [0.16, 0.45],
  [0.5, 0.31],    // over the links
  [0.86, 0.36],
  [1.18, 0.44],   // away to the right
  [1.32, 0.58],
  [0.86, 0.69],   // back in from the right, lower
  [0.5, 0.73],    // under the links
  [0.3, 0.68],
  [0.22, 0.57],   // around their left end
  [0.26, 0.44],
  [0.42, 0.32],   // up over the top
  [0.72, 0.3],
  [1.06, 0.37],
  [1.32, 0.3],    // and away again
  [1.5, -0.3],    // off-stage, back round to the start
  [-0.5, -0.3],
];

/** Catmull-Rom through a closed ring of points. */
function spline(pts: [number, number][], t: number): { x: number; y: number } {
  const n = pts.length;
  const f = ((t % 1) + 1) % 1 * n;
  const i = Math.floor(f) % n;
  const u = f - Math.floor(f);
  const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
  const q = (a: number, b: number, c: number, d: number) =>
    0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u * u * u);
  return { x: q(p0[0], p1[0], p2[0], p3[0]), y: q(p0[1], p1[1], p2[1], p3[1]) };
}

const deepField: World = {
  id: "deep-field",
  dark: {
    bg: "#071a37",
    a: "#f4f0e6",
    b: "#ff2e9a",
    c: "#7b93d6",
    d: "#b24ddb",
    grid: "rgba(150,180,255,0.055)",
    muted: "#d7ad5a",
    ink: "#ffdf96",
  },
  light: {
    bg: "#eef1f6",
    a: "#17233c",
    b: "#c01f73",
    c: "#6d7d9e",
    d: "#8d3f9e",
    grid: "rgba(50,85,164,0.10)",
    muted: "#7d5d14",
    ink: "#4a3608",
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
    /* Two passes, flown as one closed loop:
         in from the middle left, up over the links, out to the right;
         back in from the right, under the links, around their left end,
         up over the top and away right again.
       The return leg between loops is routed off-screen above the frame. */
    {
      frames: ROCKET_FRAMES, fps: 10, x: 0, y: 0, speed: 1, seed: 3,
      tint: "b", glowTint: "a", bank: 0, maskFloor: 0.78,
      pathMs: 38_000,
      path: (t) => spline(FLIGHT, t),
    },
  ],
  comet: { every: 23_000, ms: 9_000, tail: 46, slot: "a", tailSlot: "b" },
};

export const WORLDS: World[] = [deepField];
export const WORLD = deepField;
