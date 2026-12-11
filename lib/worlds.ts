/**
 * Four worlds.
 *
 * Each one is a palette pair (dark = the real night, light = the same scene as
 * a printed plate), a dense static backdrop, a few hand-drawn sprites that move
 * through it, and an ambient particle layer.
 *
 * The backdrops carry the recognition: a ringed planet, a layered treeline, a
 * lit skyline in the rain, light through blinds. The sprites give them life.
 */

import {
  BAT_A, BAT_B, BIRD_A, BIRD_B, BIRD_C, DEBRIS, FREIGHTER, GLASS, GLIDER,
  INTERCEPTOR, LAMP, WALKER, type Sprite,
} from "./sprites";

export type Slot = "a" | "b" | "c" | "foam";

export type Palette = {
  bg: string; a: string; b: string; c: string; foam: string;
  grid: string; muted: string; ink: string;
};

/** A sprite travelling through the frame. */
export type FlyerSpec = {
  frames: Sprite[];
  fps?: number;
  x: number; y: number;      // start, as fractions
  speed: number;             // px/s; negative travels left and mirrors the art
  bob?: number; bobHz?: number;
  drift?: number;            // slow vertical wander
  bank?: number;             // max tilt into its own motion, radians
  seed: number;
  follow?: number;           // index of the flyer to hunt
  gap?: number; lane?: number;
  band?: [number, number];   // vertical range it stays inside
};

/** Something genuinely formless — smoke. A chain of joints with a swish. */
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

/* ─────────────────────────── 1. deep field ──────────────────────────────
   A ringed planet low and right, a thick starfield, and a bulk hauler being
   run down by three interceptors.                                          */

const deepField: World = {
  id: "deep-field",
  dark: {
    bg: "#04060e", a: "#eae5d8", b: "#ff7a45", c: "#5b73b4", foam: "#9db0ff",
    grid: "rgba(150,170,255,0.05)", muted: "#8b93b5", ink: "#eef1f8",
  },
  light: {
    bg: "#eef0f3", a: "#16233a", b: "#b03c1d", c: "#71809c", foam: "#2f4a63",
    grid: "rgba(50,85,164,0.10)", muted: "#5c6675", ink: "#10192b",
  },
  flyers: [
    { frames: [FREIGHTER], x: 0.26, y: 0.3, speed: 26, bob: 7, bobHz: 0.1, drift: 16, bank: 0.1, seed: 3, band: [0.12, 0.44] },
    { frames: [INTERCEPTOR], x: 0.05, y: 0.33, speed: 26, bob: 5, bobHz: 0.5, drift: 40, bank: 0.3, seed: 11, follow: 0, gap: 230, lane: 34 },
    { frames: [INTERCEPTOR], x: 0.02, y: 0.24, speed: 26, bob: 5, bobHz: 0.62, drift: 44, bank: 0.3, seed: 17, follow: 0, gap: 300, lane: -40 },
    { frames: [INTERCEPTOR], x: 0.0, y: 0.38, speed: 26, bob: 5, bobHz: 0.44, drift: 36, bank: 0.3, seed: 23, follow: 0, gap: 370, lane: 10 },
    { frames: [DEBRIS], x: 0.72, y: 0.74, speed: -9, bob: 3, bobHz: 0.08, drift: 8, bank: 0.05, seed: 31, band: [0.6, 0.9] },
  ],
  spines: [],
  ambient: { count: 26, vx: -5, vy: 1, jitter: 0.2, trail: 0, slot: "c", glyph: DOT },
  field: ({ cols, rows, cw, ch }, put) => {
    // starfield
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const h = hash(c, r, 101);
        if (h > 0.9975) put(c, r, STAR, 0.95, "a");
        else if (h > 0.991) put(c, r, PLUS, 0.6, "a");
        else if (h > 0.972) put(c, r, COLON, 0.42, "c");
        else if (h > 0.93) put(c, r, DOT, 0.3, "c");
      }
    }
    // a ringed planet, low and to the right
    const cx = cols * 0.8 * cw;
    const cy = rows * 1.02 * ch;
    const R = rows * 0.62 * ch;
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
        // lit from the upper left, with banded cloud texture
        const lit = Math.max(0, -dx * 0.55 - dy * 0.84) * (1 - d * 0.35);
        const bands = 0.5 + 0.5 * Math.sin(dy * 9 + Math.sin(dx * 3) * 0.6);
        const v = lit * (0.55 + bands * 0.65);
        if (v < 0.07) continue;
        const g = v > 0.46 ? PCT : v > 0.3 ? EX : v > 0.18 ? COLON : DOT;
        if (hash(c, r, 7) > 0.12) put(c, r, g, Math.min(0.78, 0.2 + v), "c");
      }
    }
  },
};

/* ──────────────────────────── 2. greenwood ──────────────────────────────
   Layered ridges falling back into haze, a pine treeline, a river catching
   the last light, and a lantern procession walking the near path.          */

const greenwood: World = {
  id: "greenwood",
  dark: {
    bg: "#060d08", a: "#f0dca6", b: "#8fc077", c: "#4f8a5a", foam: "#bfe0a8",
    grid: "rgba(150,255,180,0.045)", muted: "#8aa08c", ink: "#e7f0e2",
  },
  light: {
    bg: "#f1f0e3", a: "#6b4c18", b: "#3f6a2c", c: "#5f7a52", foam: "#2f4328",
    grid: "rgba(70,110,50,0.10)", muted: "#5f6b56", ink: "#222e1c",
  },
  flyers: [
    { frames: [WALKER], x: 0.2, y: 0.74, speed: 11, bob: 2.2, bobHz: 1.5, bank: 0, seed: 5, band: [0.72, 0.78] },
    { frames: [WALKER], x: 0.15, y: 0.75, speed: 11, bob: 2.2, bobHz: 1.7, bank: 0, seed: 15, band: [0.72, 0.78] },
    { frames: [WALKER], x: 0.1, y: 0.73, speed: 11, bob: 2.2, bobHz: 1.3, bank: 0, seed: 25, band: [0.72, 0.78] },
    { frames: [WALKER], x: 0.04, y: 0.75, speed: 11, bob: 2.2, bobHz: 1.6, bank: 0, seed: 35, band: [0.72, 0.78] },
    { frames: [BIRD_A, BIRD_B, BIRD_C, BIRD_B], fps: 7, x: 0.5, y: 0.2, speed: -34, bob: 9, bobHz: 0.3, drift: 30, bank: 0.3, seed: 19, band: [0.08, 0.36] },
    { frames: [BIRD_A, BIRD_B, BIRD_C, BIRD_B], fps: 8, x: 0.66, y: 0.14, speed: -38, bob: 11, bobHz: 0.38, drift: 34, bank: 0.3, seed: 29, band: [0.06, 0.3] },
    { frames: [BIRD_A, BIRD_B, BIRD_C, BIRD_B], fps: 6, x: 0.82, y: 0.26, speed: -30, bob: 8, bobHz: 0.26, drift: 26, bank: 0.3, seed: 41, band: [0.1, 0.4] },
  ],
  spines: [],
  ambient: { count: 34, vx: 4, vy: -8, jitter: 0.5, trail: 0, slot: "a", glyph: DOT },
  field: ({ cols, rows }, put) => {
    const ridge = (xf: number, k: number) =>
      Math.sin(xf * 2.3 + k) * 0.13 + Math.sin(xf * 5.1 + k * 2.1) * 0.055 + Math.sin(xf * 11.7 + k) * 0.02;

    // three ridges, nearest last and densest
    const layers = [
      { base: 0.34, k: 0.0, fill: 0.12, glyph: DOT, alpha: 0.34 },
      { base: 0.47, k: 1.7, fill: 0.26, glyph: COLON, alpha: 0.5 },
      { base: 0.6, k: 3.4, fill: 0.46, glyph: SEMI, alpha: 0.68 },
    ];
    for (const L of layers) {
      for (let c = 0; c < cols; c++) {
        const top = (L.base + ridge(c / cols, L.k)) * rows;
        put(c, Math.round(top), EQ, L.alpha + 0.15, "c");
        for (let r = Math.round(top) + 1; r < rows; r++) {
          const depth = (r - top) / Math.max(1, rows - top);
          if (hash(c, r, 211 + L.k * 100) < L.fill * (1 - depth * 0.55))
            put(c, r, L.glyph, L.alpha * (1 - depth * 0.3), "c");
        }
      }
    }

    // the river, catching light between the mid and near ridge
    for (let c = 0; c < cols; c++) {
      const y = (0.665 + Math.sin((c / cols) * 5.5) * 0.012 + Math.sin((c / cols) * 11) * 0.006) * rows;
      for (let k = 0; k < 4; k++) {
        if (hash(c, k, 777) > 0.18) put(c, Math.round(y) + k, k === 1 || k === 2 ? TILDE : DASH, 0.78 - k * 0.14, "foam");
      }
    }

    // pine treeline across the foreground
    for (let i = 0; i < cols; i += 2) {
      const c = i + Math.floor(hash(i, 2, 303) * 2);
      const hgt = 5 + Math.floor(hash(i, 5, 307) * 9);
      const baseY = Math.round(rows * (0.79 + hash(i, 7, 311) * 0.16));
      for (let k = 0; k < hgt; k++) {
        const y = baseY - k;
        const half = Math.floor((k / hgt) * 2.2);
        for (let d = -half; d <= half; d++) put(c + d, y, k < 2 ? HASH : d === 0 ? EX : COLON, 0.72 - (k / hgt) * 0.25, "c");
      }
    }

    // a watchtower on the far ridge
    const tc = Math.round(cols * 0.74);
    const ty = Math.round((0.5 + ridge(0.74, 1.7)) * rows);
    for (let r = ty - 13; r < ty; r++) {
      const w = r > ty - 4 ? 3 : 2;
      for (let d = -w; d <= w; d++) put(tc + d, r, Math.abs(d) === w ? EQ : HASH, 0.6, "c");
    }
    put(tc, ty - 14, AT, 0.9, "foam");
  },
};

/* ─────────────────────────── 3. noir city ───────────────────────────────
   A lit skyline in heavy rain under a low moon, a searchlight raking the
   cloud, and a caped figure gliding between the rooftops.                  */

const noirCity: World = {
  id: "noir-city",
  dark: {
    bg: "#080a0f", a: "#d6dce6", b: "#9aa3b4", c: "#39435a", foam: "#f0cf72",
    grid: "rgba(190,205,230,0.045)", muted: "#8a93a3", ink: "#e8ecf2",
  },
  light: {
    bg: "#eceae7", a: "#15181d", b: "#46525f", c: "#79828e", foam: "#8d6c1e",
    grid: "rgba(26,29,34,0.09)", muted: "#5a6069", ink: "#15181c",
  },
  flyers: [
    { frames: [GLIDER], x: 0.22, y: 0.3, speed: 30, bob: 10, bobHz: 0.22, drift: 34, bank: 0.26, seed: 7, band: [0.12, 0.42] },
    { frames: [BAT_A, BAT_B], fps: 11, x: 0.08, y: 0.26, speed: 30, bob: 7, bobHz: 1.1, drift: 60, bank: 0.4, seed: 53, follow: 0, gap: 120, lane: -30 },
    { frames: [BAT_A, BAT_B], fps: 13, x: 0.04, y: 0.36, speed: 30, bob: 7, bobHz: 1.3, drift: 66, bank: 0.4, seed: 59, follow: 0, gap: 170, lane: 26 },
    { frames: [BAT_A, BAT_B], fps: 9, x: 0.0, y: 0.22, speed: 30, bob: 7, bobHz: 0.9, drift: 54, bank: 0.4, seed: 61, follow: 0, gap: 215, lane: -8 },
  ],
  spines: [],
  ambient: { count: 190, vx: -16, vy: 150, jitter: 0.1, trail: 2, slot: "b", glyph: COLON },
  field: ({ cols, rows, cw, ch }, put) => {
    // low moon, upper right
    const mx = cols * 0.8 * cw, my = rows * 0.2 * ch, mr = Math.min(cols * cw, rows * ch) * 0.1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const d = Math.hypot(c * cw - mx, r * ch - my) / mr;
        if (d > 1) continue;
        if (Math.abs(d - 1) < 0.05) put(c, r, EQ, 0.55, "foam");
        else if (hash(c, r, 9) > 0.25) put(c, r, d > 0.7 ? COLON : hash(c, r, 11) > 0.85 ? PCT : SEMI, 0.4 - d * 0.12, "foam");
      }
    }

    // searchlight raking up from a rooftop
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const u = c / cols - 0.3, v = 1 - r / rows;
        const along = u * 0.5 + v * 0.87, across = Math.abs(u * 0.87 - v * 0.5);
        const half = 0.03 + along * 0.1;
        if (along > 0 && across < half) {
          const fall = (1 - across / half) * (1 - along * 0.6);
          if (fall > 0.08 && hash(c, r, 401) > 0.72) put(c, r, fall > 0.5 ? COLON : DOT, fall * 0.55, "foam");
        }
      }
    }

    // skyline: a deep back rank and a tall front rank, both well lit
    const rank = (seed: number, lo: number, hi: number, alpha: number, lit: number, slot: Slot) => {
      let c = -3, i = 0;
      while (c < cols + 3) {
        const w = 5 + Math.floor(hash(i, 1, seed) * 12);
        const top = Math.round(rows * (lo + hash(i, 2, seed) * (hi - lo)));
        for (let cc = c; cc < c + w; cc++) {
          if (cc < 0 || cc >= cols) continue;
          const edge = cc === c || cc === c + w - 1;
          for (let r = top; r < rows; r++) {
            if (edge || r === top) { put(cc, r, EQ, alpha + 0.35, slot); continue; }
            // windows sit on a grid; only some are lit, and the rest read as dark glass
            const onGrid = (cc - c) % 3 === 1 && (r - top) % 3 === 2;
            if (onGrid && hash(cc, r, seed + i * 7) > lit) put(cc, r, HASH, 0.9, "foam");
            else if (onGrid) put(cc, r, COLON, alpha * 0.55, slot);
            else if (hash(cc, r, seed + 99 + i) > 0.86) put(cc, r, DOT, alpha * 0.4, slot);
          }
          // aerial masts
          if (cc === c + Math.floor(w / 2) && hash(i, 4, seed) > 0.6)
            for (let r = top - 1 - Math.floor(hash(i, 5, seed) * 5); r < top; r++) put(cc, r, COLON, 0.5, slot);
        }
        c += w + 1;
        i++;
      }
    };
    rank(503, 0.4, 0.58, 0.32, 0.52, "c");
    rank(907, 0.56, 0.74, 0.52, 0.44, "c");
  },
};

/* ────────────────────────── 4. sepia room ───────────────────────────────
   Light through venetian blinds, a desk with a lamp and a glass, dust in the
   beam, and one long curl of cigar smoke climbing the frame.               */

const sepiaRoom: World = {
  id: "sepia-room",
  dark: {
    bg: "#0d0906", a: "#f0e2c8", b: "#d0944f", c: "#5a4027", foam: "#f5c87f",
    grid: "rgba(240,200,150,0.04)", muted: "#9c8a74", ink: "#f0e6d6",
  },
  light: {
    bg: "#f2ece0", a: "#3a2a1c", b: "#8a5a2b", c: "#9c8468", foam: "#6b4a22",
    grid: "rgba(90,60,30,0.10)", muted: "#6b5c4a", ink: "#2a1c12",
  },
  flyers: [],
  spines: [
    { len: 30, link: 5.2, speed: 9, wander: 0.09, swish: 1.1, swishHz: 0.14, maxW: 1.3, peak: 0.85, slot: "a", rise: -15, homeX: 0.63, homePull: 0.02, x: 0.63, y: 0.88, a: -Math.PI / 2, seed: 2 },
  ],
  ambient: { count: 70, vx: 3, vy: -4, jitter: 0.9, trail: 0, slot: "b", glyph: DOT },
  field: ({ cols, rows }, put, blit) => {
    // light through the blinds: bold slats, slanting, dying across the room
    const thick = Math.max(4, Math.round(rows * 0.055));
    for (let i = 0; i < 6; i++) {
      const y0 = rows * (-0.02 + i * 0.155);
      for (let c = 0; c < cols; c++) {
        const slant = (c / cols) * rows * 0.15;
        // the light only reaches so far into the room before it gives out
        const reach = 1 - Math.max(0, (c / cols - 0.02) / 0.58);
        if (reach <= 0.03) continue;
        for (let k = 0; k < thick; k++) {
          const r = Math.round(y0 + slant + k);
          if (r < 0 || r >= rows) continue;
          const core = k > 0 && k < thick - 1;
          if (hash(c, r, 601) > (core ? 0.14 : 0.48))
            put(c, r, core ? PCT : SEMI, reach * (core ? 0.9 : 0.45), "foam");
        }
      }
    }

    // the desk, running the full width
    const deskY = Math.round(rows * 0.8);
    for (let c = 0; c < cols; c++) {
      put(c, deskY, EQ, 0.9, "c");
      put(c, deskY + 1, EQ, 0.6, "c");
      put(c, deskY + 2, DASH, 0.35, "c");
      for (let r = deskY + 2; r < rows; r++) if (hash(c, r, 607) > 0.72) put(c, r, DOT, 0.22, "c");
    }

    // what is on the desk: a lamp throwing the light, and a glass beside it
    blit(LAMP, Math.round(cols * 0.14), deskY - LAMP.h, "c");
    blit(GLASS, Math.round(cols * 0.58), deskY - GLASS.h, "c");
  },
};

export const WORLDS: World[] = [deepField, greenwood, noirCity, sepiaRoom];
