/**
 * Sprite art.
 *
 * Everything that must be recognisable is hand-drawn as a glyph grid, because
 * a procedural blob never reads as a *thing*. What is authored here is exactly
 * what gets drawn — no density ramp in between — so the silhouettes stay crisp.
 *
 * Authored facing right. The engine mirrors a sprite when it travels left and
 * banks it a few degrees into its own motion.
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
  w: number;
  h: number;
  ox: number;
  oy: number;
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

/* ───────────────────────────── deep field ─────────────────────────────── */

/**
 * Bulk hauler. Tail fin at the rear, raised bridge forward, a slung cargo pod
 * under the spine, twin engine bells burning at the back.
 */
export const FREIGHTER = sprite([
  "..................=====.....................",
  "................=#######=...................",
  "...............=#########=..................",    
  "................=#######=...................",
  "..........=======###=###=...................",
  ".......===###################=..............",
  "OOo==###############################=.......",
  "O@#################################====.....",
  "O@#####::::::::####################=####=...",
  "O@###################################==#@#=.",
  "O@#####::::::::####################=####=...",
  "O@#################################====.....",
  "OOo==###############################=.......",
  ".......===###################=..............",
  "..........=======#########=.................",
  "..................=======...................",
])

/** Interceptor: swept wings raked back from a hot nose. */
export const INTERCEPTOR = sprite([
  "=##=.........",
  ".=###=.......",
  "..=###=......",
  "...=####=....",
  "oO@#########=",
  "...=####=....",
  "..=###=......",
  ".=###=.......",
  "=##=.........",
]);

/** A tumbling hull, far off. */
export const DEBRIS = sprite(["..=##=..", ".=####=.", "=##%%##=", ".=####=.", "..=##=.."]);

/* ────────────────────────────── greenwood ─────────────────────────────── */

/** Hooded walker with a lantern held out. */
export const WALKER = sprite([
  "..==..",
  ".=##=.",
  "=####=",
  "=####o",
  "=####O",
  ".=##=.",
  ".#..#.",
  ".#..#.",
]);

/** Bird: wings up, level, down. */
export const BIRD_A = sprite(["=#=....=#=", ".=#=..=#=.", "..=#==#=..", "...=##=..."]);
export const BIRD_B = sprite(["..........", "=##=..=##=", ".=#=##=#=.", "...=##=..."]);
export const BIRD_C = sprite(["..=#==#=..", ".=#=..=#=.", "=#=....=#=", "...=##=..."]);

/* ────────────────────────────── noir city ─────────────────────────────── */

/**
 * Caped figure in a glide, seen from above: cape spread into two scalloped
 * wings, shoulders and head picked out bright at the centre.
 */
export const GLIDER = sprite([
  "...=.............=...",
  "..=#=...........=#=..",
  ".=###=.........=###=.",
  "=#####=.......=#####=",
  "=######=.....=######=",
  ".=######=...=######=.",
  "..=#######=#######=..",
  "...=####=@@@=####=...",
  "....=###=@@@=###=....",
  ".....=##==@==##=.....",
  "......=#==@==#=......",
  ".......===@===.......",
  "..........@..........",
]);

/** Bat: wings up / down. */
export const BAT_A = sprite(["=#=..=#=", ".=#==#=.", "..=##=..", "...==..."]);
export const BAT_B = sprite(["........", "=##==##=", ".=#==#=.", "...==..."]);

/* ────────────────────────────── sepia room ────────────────────────────── */

/** Desk lamp throwing light across the room. */
export const LAMP = sprite([
  "....=====....",
  "...=#####=...",
  "..=#######=..",
  ".=####O####=.",
  "......@......",
  "......#......",
  "......#......",
  "....=====....",
  "...=######=..",
]);

/** A tumbler on the desk. */
export const GLASS = sprite(["=#####=", "=%%%%%=", "=%%%%%=", "=#####=", ".=====."]);
