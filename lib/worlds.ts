/**
 * Four worlds, one mechanism.
 *
 * Every moving thing on this site is a "spine": a chain of joints that follows
 * its head, with a sine swish running down it. A freighter, a lantern caravan,
 * a gliding figure and a curl of cigar smoke are the same object with different
 * numbers. That is deliberate — it is why four worlds still feel like one site.
 *
 * All silhouettes are original. Nothing here reproduces a real film's ships,
 * logos or characters; each world is built from the genre's atmosphere.
 */

export const RAMP = ".,:~;+*xo%#@";

export type Slot = "a" | "b" | "c" | "foam";

export type Palette = {
  bg: string;
  a: string;
  b: string;
  c: string;
  foam: string;
  grid: string;
  muted: string;
  ink: string;
};

export type ActorSpec = {
  role: "lead" | "chase" | "drift";
  len: number;
  link: number;
  speed: number;
  wander: number;
  swish: number;
  swishHz: number;
  maxW: number;
  peak: number;
  slot: Slot;
  rise: number;
  homeY: number | null;
  homeX: number | null;
  homePull: number;
  follow: boolean;
  x: number;
  y: number;
  a: number;
  seed: number;
};

export type AmbientSpec = {
  count: number;
  vx: number;
  vy: number;
  jitter: number;
  trail: number;
  slot: Slot;
  glyph: number;
};

export type World = {
  id: string;
  dark: Palette;
  light: Palette;
  actors: ActorSpec[];
  ambient: AmbientSpec;
  field: FieldFn;
};

/**
 * Stamps the static layer. `strength` drives both the glyph (via the ramp) and
 * the alpha; pass `glyph` to pin a specific character instead — a star should
 * be a fine point, not whatever the density ramp happens to land on.
 */
export type Put = (col: number, row: number, strength: number, slot: Slot, glyph?: number) => void;
export type FieldFn = (cols: number, rows: number, cw: number, ch: number, put: Put) => void;

export function hash(x: number, y: number, s: number): number {
  let a =
    Math.imul(x | 0, 0x27d4eb2d) ^
    Math.imul((y | 0) + 0x165667b1, 0x85ebca6b) ^
    Math.imul((s | 0) + 0x3c6ef372, 0xc2b2ae35);
  a ^= a >>> 15;
  a = Math.imul(a, 0x2c1b3c6d);
  a ^= a >>> 12;
  a = Math.imul(a, 0x297a2d39);
  a ^= a >>> 15;
  return (a >>> 0) / 4294967296;
}

const lead = (o: Partial<ActorSpec>): ActorSpec => ({
  role: "lead",
  len: 16,
  link: 8.4,
  speed: 20,
  wander: 0.05,
  swish: 0.8,
  swishHz: 0.3,
  maxW: 3,
  peak: 0.3,
  slot: "a",
  rise: 0,
  homeY: null,
  homeX: null,
  homePull: 0,
  follow: false,
  x: 0.25,
  y: 0.3,
  a: 0.2,
  seed: 1,
  ...o,
});

/* ────────────────────────────── 1. deep field ─────────────────────────────
   A blunt freighter running for open space, three interceptors strung out
   behind it, never quite closing. Star lattice and two planet limbs behind.  */

const deepField: World = {
  id: "deep-field",
  dark: {
    bg: "#04060e",
    a: "#ece7db",
    b: "#e2674a",
    c: "#5e74ad",
    foam: "#9db0ff",
    grid: "rgba(150,170,255,0.05)",
    muted: "#8b93b5",
    ink: "#eef1f8",
  },
  light: {
    bg: "#eef0f3",
    a: "#16233a",
    b: "#a8381f",
    c: "#6d7b96",
    foam: "#2f4a63",
    grid: "rgba(50,85,164,0.10)",
    muted: "#5c6675",
    ink: "#10192b",
  },
  actors: [
    lead({ len: 18, speed: 23, maxW: 2.9, peak: 0.2, swish: 0.9, swishHz: 0.26, x: 0.22, y: 0.3, a: 0.22, seed: 3 }),
    lead({ role: "chase", len: 9, link: 6.2, speed: 27, wander: 0.11, swish: 1.1, swishHz: 0.55, maxW: 1.05, peak: 0.32, slot: "b", follow: true, x: 0.08, y: 0.42, a: 0.1, seed: 11 }),
    lead({ role: "chase", len: 8, link: 6.2, speed: 26, wander: 0.13, swish: 1.2, swishHz: 0.62, maxW: 1.0, peak: 0.32, slot: "b", follow: true, x: 0.04, y: 0.22, a: 0.3, seed: 17 }),
    lead({ role: "chase", len: 8, link: 6.2, speed: 28, wander: 0.1, swish: 1.0, swishHz: 0.5, maxW: 1.0, peak: 0.32, slot: "b", follow: true, x: 0.1, y: 0.62, a: -0.1, seed: 23 }),
    lead({ role: "drift", len: 4, link: 8, speed: 6, wander: 0.04, swish: 0.3, swishHz: 0.1, maxW: 1.3, peak: 0.5, slot: "c", x: 0.78, y: 0.78, a: Math.PI + 0.2, seed: 31 }),
    lead({ role: "drift", len: 3, link: 8, speed: 5, wander: 0.04, swish: 0.3, swishHz: 0.1, maxW: 1.1, peak: 0.5, slot: "c", x: 0.9, y: 0.16, a: Math.PI - 0.4, seed: 37 }),
  ],
  ambient: { count: 30, vx: -4, vy: 1, jitter: 0.2, trail: 0, slot: "c", glyph: 0 },
  field: (cols, rows, cw, ch, put) => {
    // stars in three tiers, each pinned to a fine glyph so none of them blob
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const h = hash(c, r, 101);
        if (h > 0.9988) put(c, r, 0.9, "a", 6); // *
        else if (h > 0.991) put(c, r, 0.55, "c", 2); // :
        else if (h > 0.962) put(c, r, 0.3, "c", 0); // .
      }
    }
    // a single planet limb low and to the right: a thin ring, barely filled
    const ccx = cols * cw * 0.88;
    const ccy = rows * ch * 1.5;
    const rad = Math.min(cols * cw, rows * ch) * 0.85;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const dx = (c * cw - ccx) / rad;
        const dy = (r * ch - ccy) / rad;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (Math.abs(d - 1) < 0.006) put(c, r, 0.6, "c", 2);
        else if (d < 1) {
          const lit = Math.max(0, -dx * 0.6 - dy * 0.8) * (1 - d * 0.6);
          if (lit > 0.1 && hash(c, r, 7) > 0.88) put(c, r, 0.3, "c", 0);
        }
      }
    }
  },
};

/* ────────────────────────────── 2. greenwood ──────────────────────────────
   A ridgeline at dusk. A long caravan of lantern-carriers walks the path;
   birds break off it and lift. The caravan is one spine, twenty joints.      */

const RIDGE = (xFrac: number) =>
  0.52 +
  Math.sin(xFrac * 4.1) * 0.07 +
  Math.sin(xFrac * 9.3 + 1.1) * 0.035 +
  Math.sin(xFrac * 17.7 + 2.3) * 0.016;

const greenwood: World = {
  id: "greenwood",
  dark: {
    bg: "#060c07",
    a: "#e8d49a",
    b: "#8fc077",
    c: "#58905e",
    foam: "#bfe0a8",
    grid: "rgba(150,255,180,0.045)",
    muted: "#8aa08c",
    ink: "#e7f0e2",
  },
  light: {
    bg: "#f1f0e3",
    a: "#5a4420",
    b: "#44682f",
    c: "#7e8a6a",
    foam: "#2f4328",
    grid: "rgba(70,110,50,0.10)",
    muted: "#5f6b56",
    ink: "#222e1c",
  },
  actors: [
    lead({ len: 16, link: 7.2, speed: 15, wander: 0.025, swish: 0.3, swishHz: 0.14, maxW: 1.0, peak: 0.5, homeY: 0.62, homePull: 0.055, x: 0.35, y: 0.62, a: 0.05, seed: 5 }),
    lead({ role: "chase", len: 5, link: 7, speed: 31, wander: 0.24, swish: 1.7, swishHz: 0.95, maxW: 0.8, peak: 0.35, slot: "b", rise: -3.5, x: 0.4, y: 0.5, a: -0.6, seed: 19 }),
    lead({ role: "chase", len: 4, link: 7, speed: 29, wander: 0.27, swish: 1.8, swishHz: 1.1, maxW: 0.75, peak: 0.35, slot: "b", rise: -4, x: 0.55, y: 0.44, a: -1.1, seed: 29 }),
    lead({ role: "chase", len: 4, link: 7, speed: 33, wander: 0.22, swish: 1.6, swishHz: 0.85, maxW: 0.75, peak: 0.35, slot: "b", rise: -2.5, x: 0.68, y: 0.36, a: -0.3, seed: 41 }),
    lead({ role: "drift", len: 3, link: 8, speed: 4, wander: 0.08, swish: 0.4, swishHz: 0.2, maxW: 0.9, peak: 0.5, slot: "a", rise: -2.2, x: 0.3, y: 0.8, a: -1.4, seed: 43 }),
    lead({ role: "drift", len: 3, link: 8, speed: 4, wander: 0.08, swish: 0.4, swishHz: 0.2, maxW: 0.9, peak: 0.5, slot: "a", rise: -2, x: 0.74, y: 0.86, a: -1.7, seed: 47 }),
  ],
  ambient: { count: 40, vx: 3, vy: -7, jitter: 0.5, trail: 0, slot: "a", glyph: 0 },
  field: (cols, rows, cw, ch, put) => {
    for (let c = 0; c < cols; c++) {
      const ridge = RIDGE(c / cols) * rows;
      // the crest reads as a soft treeline, not a rule
      put(c, Math.round(ridge), 0.7, "c", hash(c, 0, 97) > 0.5 ? 3 : 1);
      for (let r = Math.round(ridge) + 1; r < rows; r++) {
        const depth = (r - ridge) / Math.max(1, rows - ridge);
        // dense just under the skyline, opening up as the ground comes forward
        const chance = 0.3 * (1 - depth) + 0.03;
        if (hash(c, r, 211) < chance) put(c, r, 0.5 - depth * 0.24, "c", hash(c, r, 5) > 0.8 ? 2 : 0);
      }
    }
    // a handful of trunks breaking the skyline
    for (let i = 0; i < 7; i++) {
      const c = Math.floor(hash(i, 3, 307) * cols);
      const base = RIDGE(c / cols) * rows;
      const top = base - 2 - hash(i, 9, 311) * 4;
      for (let r = Math.floor(top); r < base; r++) put(c, r, 0.6, "c", 1);
    }
  },
};

/* ────────────────────────────── 3. noir city ──────────────────────────────
   Rain as falling glyphs, a skyline with lit windows, a searchlight wedge,
   and an original caped figure gliding roof to roof with bats behind it.     */

const noirCity: World = {
  id: "noir-city",
  dark: {
    bg: "#080a0d",
    a: "#cfd6e0",
    b: "#8e97a8",
    c: "#3c4654",
    foam: "#e6c66a",
    grid: "rgba(190,205,230,0.045)",
    muted: "#8a93a3",
    ink: "#e8ecf2",
  },
  light: {
    bg: "#eceae7",
    a: "#1a1d22",
    b: "#4a5663",
    c: "#7c848f",
    foam: "#9c7a28",
    grid: "rgba(26,29,34,0.09)",
    muted: "#5a6069",
    ink: "#15181c",
  },
  actors: [
    lead({ len: 15, link: 7.6, speed: 27, wander: 0.07, swish: 0.7, swishHz: 0.24, maxW: 2.2, peak: 0.18, x: 0.18, y: 0.34, a: 0.18, seed: 7 }),
    lead({ role: "chase", len: 4, link: 6.6, speed: 31, wander: 0.32, swish: 2.1, swishHz: 1.5, maxW: 0.7, peak: 0.35, slot: "b", follow: true, x: 0.06, y: 0.3, a: 0.2, seed: 53 }),
    lead({ role: "chase", len: 4, link: 6.6, speed: 30, wander: 0.35, swish: 2.2, swishHz: 1.6, maxW: 0.68, peak: 0.35, slot: "b", follow: true, x: 0.03, y: 0.44, a: 0.05, seed: 59 }),
    lead({ role: "chase", len: 3, link: 6.6, speed: 32, wander: 0.3, swish: 2, swishHz: 1.4, maxW: 0.65, peak: 0.35, slot: "b", follow: true, x: 0.1, y: 0.2, a: 0.35, seed: 61 }),
    lead({ role: "drift", len: 6, link: 7.2, speed: 5, wander: 0.06, swish: 0.5, swishHz: 0.18, maxW: 1.4, peak: 0.7, slot: "c", rise: -8, x: 0.44, y: 0.9, a: -1.5, seed: 67 }),
    lead({ role: "drift", len: 5, link: 7.2, speed: 5, wander: 0.06, swish: 0.5, swishHz: 0.18, maxW: 1.3, peak: 0.7, slot: "c", rise: -7, x: 0.82, y: 0.92, a: -1.6, seed: 71 }),
  ],
  ambient: { count: 105, vx: -11, vy: 96, jitter: 0.1, trail: 2, slot: "b", glyph: 2 },
  field: (cols, rows, cw, ch, put) => {
    // one searchlight beam, thin and grainy
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const u = c / cols - 0.26;
        const v = 1 - r / rows;
        const along = u * 0.55 + v * 0.84;
        const across = Math.abs(u * 0.84 - v * 0.55);
        const halfWidth = 0.045 + along * 0.075;
        if (along > 0 && across < halfWidth) {
          const fall = (1 - across / halfWidth) * (1 - along * 0.55);
          if (fall > 0.08 && hash(c, r, 401) > 0.84) put(c, r, fall * 0.85, "foam", hash(c, r, 3) > 0.7 ? 2 : 0);
        }
      }
    }
    // skyline: seeded blocks, edges picked out, interiors mostly empty
    let c = -2;
    let i = 0;
    while (c < cols + 2) {
      const w = 5 + Math.floor(hash(i, 1, 503) * 10);
      const top = Math.floor(rows * (0.6 + hash(i, 2, 509) * 0.26));
      for (let cc = c; cc < c + w && cc < cols; cc++) {
        if (cc < 0) continue;
        const sideEdge = cc === c || cc === c + w - 1;
        for (let r = top; r < rows; r++) {
          if (sideEdge || r === top) put(cc, r, r === top ? 0.7 : 0.55, "c", 2);
          else if (hash(cc, r, 521 + i) > 0.962) put(cc, r, 0.9, "foam", 4);
          else if (hash(cc, r, 733 + i) > 0.84) put(cc, r, 0.22, "c", 0);
        }
      }
      c += w + 1;
      i++;
    }
  },
};

/* ───────────────────────────── 4. sepia room ──────────────────────────────
   Light through venetian blinds, dust in the beam, and one long curl of
   cigar smoke climbing the frame. This world's move is that it barely moves. */

const sepiaRoom: World = {
  id: "sepia-room",
  dark: {
    bg: "#0d0906",
    a: "#e8d9c0",
    b: "#c68a4a",
    c: "#4a3524",
    foam: "#f0c07a",
    grid: "rgba(240,200,150,0.04)",
    muted: "#9c8a74",
    ink: "#f0e6d6",
  },
  light: {
    bg: "#f2ece0",
    a: "#3a2a1c",
    b: "#8a5a2b",
    c: "#a08d74",
    foam: "#6b4a22",
    grid: "rgba(90,60,30,0.10)",
    muted: "#6b5c4a",
    ink: "#2a1c12",
  },
  actors: [
    lead({ len: 24, link: 7.2, speed: 10, wander: 0.03, swish: 0.55, swishHz: 0.1, maxW: 2.1, peak: 0.78, rise: -11, homeX: 0.3, homePull: 0.03, x: 0.3, y: 0.92, a: -Math.PI / 2, seed: 2 }),
    lead({ role: "chase", len: 2, link: 7, speed: 3.5, wander: 0.5, swish: 0.3, swishHz: 0.3, maxW: 0.8, peak: 0.5, slot: "b", rise: -0.6, x: 0.62, y: 0.4, a: 0.4, seed: 73 }),
    lead({ role: "chase", len: 2, link: 7, speed: 3, wander: 0.55, swish: 0.3, swishHz: 0.3, maxW: 0.75, peak: 0.5, slot: "b", rise: -0.5, x: 0.7, y: 0.56, a: 2.2, seed: 79 }),
    lead({ role: "chase", len: 2, link: 7, speed: 3.2, wander: 0.52, swish: 0.3, swishHz: 0.3, maxW: 0.75, peak: 0.5, slot: "b", rise: -0.7, x: 0.56, y: 0.66, a: -1.2, seed: 83 }),
    lead({ role: "drift", len: 3, link: 7.4, speed: 2.5, wander: 0.1, swish: 0.4, swishHz: 0.12, maxW: 0.9, peak: 0.6, slot: "c", rise: -1.5, x: 0.86, y: 0.74, a: -1.6, seed: 89 }),
    lead({ role: "drift", len: 3, link: 7.4, speed: 2.2, wander: 0.1, swish: 0.4, swishHz: 0.12, maxW: 0.9, peak: 0.6, slot: "c", rise: -1.2, x: 0.14, y: 0.5, a: -1.5, seed: 97 }),
  ],
  ambient: { count: 52, vx: 2.5, vy: -3, jitter: 0.8, trail: 0, slot: "b", glyph: 0 },
  field: (cols, rows, cw, ch, put) => {
    // light through blinds: five slats, slanted, falling off across the room
    const SLATS = 5;
    for (let i = 0; i < SLATS; i++) {
      const y0 = rows * (0.1 + i * 0.165);
      for (let c = 0; c < cols; c++) {
        const slant = (c / cols) * rows * 0.1;
        const reach = 1 - Math.max(0, (c / cols - 0.05) / 0.62);
        if (reach <= 0) continue;
        for (let k = 0; k < 3; k++) {
          const r = Math.round(y0 + slant + k);
          if (r < 0 || r >= rows) continue;
          const d = reach * (k === 1 ? 0.85 : 0.5);
          if (hash(c, r, 601) > 0.52) put(c, r, d, "foam", k === 1 ? 3 : 1);
        }
      }
    }
    // the desk edge, so the room has a floor to sit on
    const deskY = Math.round(rows * 0.86);
    for (let c = 0; c < cols; c++) if (hash(c, 1, 607) > 0.2) put(c, deskY, 0.52, "c", 3);
  },
};

export const WORLDS: World[] = [deepField, greenwood, noirCity, sepiaRoom];
