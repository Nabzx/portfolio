/**
 * Sprite art.
 *
 * Everything that must be recognisable is hand-drawn as a glyph grid, because
 * a procedural blob never reads as a *thing*. What is authored here is exactly
 * what gets drawn — no density ramp in between — so the silhouettes stay crisp.
 *
 * Authored facing right. The engine mirrors a sprite when it travels left, and
 * either banks it into its motion or spins it, depending on the spec.
 *
 * All designs are original.
 *
 *   .  empty   -  faint   =  edge   #  fill   @  bright   %  mid
 *   o  glow    O  hot glow   :  trim
 */

/** Every glyph the renderer can draw. Sprites index into this directly. */
export const ALPHABET = ".,:~;+*xo%#@-=O";
/** The first 12 are a density ramp, used for generated texture. */
export const RAMP_LEN = 12;

const GLYPH: Record<string, number> = {
  "-": 12, "=": 13, "#": 10, "@": 11, o: 8, O: 14, ":": 2, "+": 5, "%": 9, "*": 6, x: 7,
};
const ALPHA: Record<string, number> = {
  "-": 0.5, "=": 0.8, "#": 0.95, "@": 1, o: 0.75, O: 1, ":": 0.45, "+": 0.6, "%": 0.85, "*": 0.7, x: 0.8,
};
const SLOT: Record<string, number> = { o: 2, O: 2, ":": 3, "+": 3, "-": 3 };

export type Sprite = {
  w: number; h: number; ox: number; oy: number;
  g: Int8Array; // glyph index, -1 empty
  a: Float32Array;
  s: Uint8Array; // 1 hull, 2 glow, 3 trim
};

export function sprite(rows: string[], anchor?: [number, number]): Sprite {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const g = new Int8Array(w * h).fill(-1);
  const a = new Float32Array(w * h);
  const s = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const ch = rows[y][x];
      if (ch === "." || ch === " ") continue;
      const gi = GLYPH[ch];
      if (gi === undefined) continue;
      const i = y * w + x;
      g[i] = gi;
      a[i] = ALPHA[ch] ?? 0.8;
      s[i] = SLOT[ch] ?? 1;
    }
  }
  return { w, h, ox: anchor ? anchor[0] : (w - 1) / 2, oy: anchor ? anchor[1] : (h - 1) / 2, g, a, s };
}

/* ─────────────────────────────── the rocket ───────────────────────────── */

/**
 * A small finned rocket: pointed nose, porthole, swept fins at the tail and a
 * burning throat. Deliberately little — it should read as one small, brave
 * thing crossing a very large amount of nothing.
 */
export const ROCKET_A = sprite([
  "....==.............",
  "...=###=...........",
  "..=#####=..........",
  "oO@########========",
  "oO@###:############",
  "oO@########========",
  "..=#####=..........",
  "...=###=...........",
  "....==.............",
]);

export const ROCKET_B = sprite([
  "....==.............",
  "...=###=...........",
  "..=#####=..........",
  ".O@########========",
  ".O@###:############",
  ".O@########========",
  "..=#####=..........",
  "...=###=...........",
  "....==.............",
]);

export const ROCKET_C = sprite([
  "....==.............",
  "...=###=...........",
  "..=#####=..........",
  "oOO########========",
  "oOO###:############",
  "oOO########========",
  "..=#####=..........",
  "...=###=...........",
  "....==.............",
]);

export const ROCKET_FRAMES = [ROCKET_A, ROCKET_B, ROCKET_C, ROCKET_B];

/* ──────────────────────────────── the rocks ───────────────────────────── */

/** The comet nucleus. Its tail is drawn by the engine. */
export const COMET = sprite(["=#=", "#@#", "=#="]);

/* ──────────────────────────── the fresco world ────────────────────────── */

/** Mirror a sprite left-to-right, for figures that face each other. */
export function mirror(sp: Sprite): Sprite {
  const g = new Int8Array(sp.w * sp.h);
  const a = new Float32Array(sp.w * sp.h);
  const st = new Uint8Array(sp.w * sp.h);
  for (let y = 0; y < sp.h; y++)
    for (let x = 0; x < sp.w; x++) {
      const from = y * sp.w + (sp.w - 1 - x);
      const to = y * sp.w + x;
      g[to] = sp.g[from];
      a[to] = sp.a[from];
      st[to] = sp.s[from];
    }
  return { w: sp.w, h: sp.h, ox: sp.w - 1 - sp.ox, oy: sp.oy, g, a, s: st };
}

/**
 * An arm reaching right, index finger extended, the rest of the hand folded
 * under. Drawn heavy on the lit upper edge and dark underneath, the way a
 * fresco models a limb.
 */
export const ARM = sprite([
  "..............................................",
  ".......................................=====..",
  "..................................==@@@@@@@...",
  "..............................==@@@@@@@=......",
  "....................=====@@@@@@@@=............",
  "..........==========@@@@@@@@##................",
  "=====@@@@@@@@@@@@@@@@@@######%%...............",
  "@@@@@@@@@@@@@@@@@@@#######%%%%%%..............",
  "@@@@@@@@@@@@@@@@#######%%%%%%%%...............",
  "=====%%%%%%%%%%######%%%%%%%:.................",
  "..........%%%%%%####%%%%::....................",
  "...............%%%%%%::.......................",
  "..............................................",
]);

/** A putto: small winged figure, seen from the side. */
export const CHERUB_A = sprite([
  "..==......",
  ".=##=.....",
  "=####=.==.",
  "=####=###=",
  ".=##==###=",
  "..====#=..",
  "...=##=...",
  "...=..=...",
]);

export const CHERUB_B = sprite([
  "..==..==..",
  ".=##==##=.",
  "=####=###=",
  "=####==#=.",
  ".=##==....",
  "..====....",
  "...=##=...",
  "...=..=...",
]);

export const CHERUB_FRAMES = [CHERUB_A, CHERUB_B];
