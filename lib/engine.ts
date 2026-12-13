/**
 * The ASCII engine.
 *
 * One full-screen canvas. Everything is drawn as monospace glyphs snapped to a
 * 6x9 character cell, so the art and the page type share one lattice.
 *
 * Each world's backdrop is baked once per depth layer, and each layer slides a
 * different amount under the cursor, which is what gives the scene its depth.
 *
 * Worlds change every 20s. The change arrives as a tide: a wavy edge sweeps
 * across the screen, the new world behind it and the old one ahead, with a
 * crest of dense glyphs breaking along the seam. The edge steps cell by cell,
 * so the two worlds always meet on the grid.
 */

import { ALPHABET, COMET, type Sprite } from "./sprites";
import { WORLDS, hash, type FlyerSpec, type Palette, type Slot } from "./worlds";

const STEP = 1000 / 30; // fixed 30fps: steadier, cheaper, and it reads as hand-drawn
const HOLD = 17_000;
const SWEEP = 3_000; // 20s a world, sweep included

type Theme = "light" | "dark";
type Flyer = { spec: FlyerSpec; x: number; y: number; vy: number; t: number; pt: number; ang: number };
type Streak = { x: number; y: number; vx: number; vy: number; life: number };
type Comet = { t: number; ms: number; x0: number; y0: number; x1: number; y1: number; bow: number; trail: { x: number; y: number }[] };

/** Everything that belongs to one world while it is on stage. */
type Runtime = {
  idx: number;
  layers: HTMLCanvasElement[];
  stars: { x: number; y: number }[];
  flyers: Flyer[];
  streaks: Streak[];
  comet: Comet | null;
  clock: number;
  streakAt: number;
  cometAt: number;
};

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const smooth = (t: number) => t * t * (3 - 2 * t);

export type EngineHandle = { destroy: () => void };

export function startEngine(
  canvas: HTMLCanvasElement,
  opts: { avoid: string; onWorld: (palette: Palette, theme: Theme) => void },
): EngineHandle {
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return { destroy: () => {} };

  const mqDark = matchMedia("(prefers-color-scheme: dark)");
  const mqReduce = matchMedia("(prefers-reduced-motion: reduce)");
  const mqFine = matchMedia("(hover: hover) and (pointer: fine)");

  /* Debug params: ?w=0..n starts on a world, ?hold=1 stays there,
     ?theme=dark|light forces a theme, ?still=1 draws a single frame. */
  const qs = new URLSearchParams(location.search);
  const qTheme = qs.get("theme");
  const qWorld = Number(qs.get("w"));
  const holdForever = qs.get("hold") === "1";
  const stillOnly = qs.get("still") === "1";

  let theme: Theme = qTheme === "dark" || qTheme === "light" ? qTheme : mqDark.matches ? "dark" : "light";
  let W = 0, H = 0, cw = 6, chh = 9, cols = 0, rows = 0, dpr = 1;
  let padC = 0, padR = 0;
  let fontStack = "ui-monospace, monospace";

  const atlas = new Map<string, HTMLCanvasElement>();

  const startIdx = Number.isInteger(qWorld) && qWorld >= 0 && qWorld < WORLDS.length ? qWorld : 0;
  let cur: Runtime;
  let nxt: Runtime | null = null;
  let sweeping = false;
  let phaseT = 0;
  let dir = 1;
  let wavePhase = 0;
  let bcol = new Int16Array(0);

  let px = -1e4, py = -1e4;
  let parX = 0, parY = 0;
  let avoidRects: { x: number; y: number; w: number; h: number }[] = [];

  const pal = (i: number): Palette => (theme === "dark" ? WORLDS[i].dark : WORLDS[i].light);
  const slotColor = (p: Palette, s: Slot | string) =>
    typeof s === "string" && s.charCodeAt(0) === 35 // a literal "#rrggbb"
      ? s
      : s === "a" ? p.a : s === "b" ? p.b : s === "c" ? p.c : s === "d" ? p.d : p.foam;

  function maskPx(x: number, y: number): number {
    if (avoidRects.length === 0) return 1;
    let m = 1;
    for (const r of avoidRects) {
      const dx = Math.max(Math.abs(x - (r.x + r.w / 2)) - r.w / 2, 0);
      const dy = Math.max(Math.abs(y - (r.y + r.h / 2)) - r.h / 2, 0);
      const d = Math.sqrt(dx * dx + dy * dy);
      const v = d <= 14 ? 0 : d >= 64 ? 1 : smooth((d - 14) / 50);
      if (v < m) m = v;
    }
    return m;
  }

  /** The clearing: [data-avoid] elements fade whatever would cross them. */
  function maskAt(col: number, row: number): number {
    return maskPx(col * cw + cw / 2, row * chh + chh / 2);
  }

  /* ───────────────────────────── glyph atlas ───────────────────────────── */

  function atlasFor(color: string, aw: number, ah: number): HTMLCanvasElement {
    const key = `${color}|${dpr}|${aw.toFixed(2)}x${ah.toFixed(2)}`;
    const hit = atlas.get(key);
    if (hit) return hit;
    const a = document.createElement("canvas");
    a.width = Math.ceil(ALPHABET.length * aw * dpr);
    a.height = Math.ceil(ah * dpr);
    const g = a.getContext("2d");
    if (g) {
      g.scale(dpr, dpr);
      // below about 5px the glyphs stop being letters and become a halftone,
      // which is exactly what a painted surface wants
      g.font = `500 ${Math.max(3.5, ah - 1)}px ${fontStack}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = color;
      for (let i = 0; i < ALPHABET.length; i++) g.fillText(ALPHABET[i], i * aw + aw / 2, ah / 2 + 0.5);
    }
    atlas.set(key, a);
    return a;
  }

  function stampAt(t: CanvasRenderingContext2D, color: string, gi: number, col: number, row: number, alpha: number, aw: number, ah: number) {
    if (alpha <= 0.02) return;
    t.globalAlpha = alpha > 1 ? 1 : alpha;
    t.drawImage(atlasFor(color, aw, ah), gi * aw * dpr, 0, aw * dpr, ah * dpr, col * aw, row * ah, aw, ah);
  }

  /** Stamp on the main grid. */
  function stamp(t: CanvasRenderingContext2D, color: string, gi: number, col: number, row: number, alpha: number) {
    stampAt(t, color, gi, col, row, alpha, cw, chh);
  }

  /* ───────────────────────── a world, brought on stage ─────────────────── */

  function makeRuntime(idx: number): Runtime {
    const world = WORLDS[idx];
    const p = pal(idx);
    // a world may bake its backdrop on a finer grid than the page uses; the
    // layer is still one image at the same pixel size, so nothing else changes
    const sc = world.cellScale ?? 1;
    const lcw = cw * sc, lch = chh * sc;
    const gc = Math.ceil((cols + padC * 2) / sc);
    const gr = Math.ceil((rows + padR * 2) / sc);
    const offX = padC * cw, offY = padR * chh;

    const layers = world.layers.map((layer) => {
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.ceil(gc * lcw * dpr));
      c.height = Math.max(1, Math.ceil(gr * lch * dpr));
      const g = c.getContext("2d");
      if (g) {
        g.scale(dpr, dpr);
        const put = (col: number, row: number, glyph: number, alpha: number, s: Slot | string) => {
          if (col < 0 || row < 0 || col >= gc || row >= gr) return;
          const m = maskPx(col * lcw + lcw / 2 - offX, row * lch + lch / 2 - offY);
          if (m <= 0.03) return;
          stampAt(g, slotColor(p, s), clamp(glyph, 0, ALPHABET.length - 1), col, row, alpha * m, lcw, lch);
        };
        const blit = (sp: Sprite, col: number, row: number, tint: Slot, glow: Slot, aScale = 1) => {
          for (let r = 0; r < sp.h; r++)
            for (let c2 = 0; c2 < sp.w; c2++) {
              const i = r * sp.w + c2;
              if (sp.g[i] < 0) continue;
              const useSlot: Slot = sp.s[i] === 2 ? glow : sp.s[i] === 3 ? "c" : tint;
              put(col + c2, row + r, sp.g[i], sp.a[i] * aScale, useSlot);
            }
        };
        layer.draw({ cols: gc, rows: gr, cw: lcw, ch: lch, dark: theme === "dark" }, put, blit);
        g.globalAlpha = 1;
      }
      return c;
    });

    return {
      idx,
      layers,
      stars: (world.stars?.(gc, gr) ?? []).map((s) => ({
        x: s.c * lcw + lcw / 2 - offX,
        y: s.r * lch + lch / 2 - offY,
      })),
      flyers: world.flyers.map((spec) => ({
        spec,
        x: spec.x * W,
        y: spec.y * H,
        vy: 0,
        t: hash(spec.seed, 3, 9) * 3000,
        pt: hash(spec.seed, 5, 11),
        ang: 0,
      })),
      streaks: [],
      comet: null,
      clock: 0,
      streakAt: 1200,
      cometAt: 7000,
    };
  }

  /* ──────────────────────────────── motion ─────────────────────────────── */

  function stepFlyers(rt: Runtime, dt: number) {
    const sec = dt / 1000;
    for (const f of rt.flyers) {
      const s = f.spec;
      f.t += dt;

      if (s.path && s.pathMs) {
        f.pt = (f.pt + dt / s.pathMs) % 1;
        const at = s.path(f.pt);
        const ahead = s.path(Math.min(1, f.pt + 0.004));
        f.x = at.x * W;
        f.y = at.y * H;
        f.ang = Math.atan2((ahead.y - at.y) * H, (ahead.x - at.x) * W);
        continue;
      }

      f.x += s.speed * sec;

      const drift = (hash(Math.floor(f.t / 700), s.seed, 17) - 0.5) * (s.drift ?? 0);
      f.vy += (drift - f.vy) * Math.min(1, sec * 1.4);
      const bobbed = Math.sin((f.t / 1000) * (s.bobHz ?? 0.25) * Math.PI * 2) * (s.bob ?? 0);
      f.y += (f.vy + bobbed * (s.bobHz ?? 0.25) * 6) * sec;

      for (const r of avoidRects) {
        const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
        if (Math.abs(f.x - cx) < r.w / 2 + 150 && Math.abs(f.y - cy) < r.h / 2 + 90)
          f.y += Math.sign(f.y - cy || 1) * 70 * sec;
      }

      const dx = f.x - px, dy = f.y - py;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 150) f.y += (dy / (d || 1)) * (1 - d / 150) * 110 * sec;

      if (s.band) f.y = clamp(f.y, s.band[0] * H, s.band[1] * H);
      else f.y = clamp(f.y, 40, H - 40);

      const margin = 60 + (s.frames[0].w * cw) / 2;
      const reseed = () =>
        (s.band ? s.band[0] + hash(Math.floor(f.t), s.seed, 5) * (s.band[1] - s.band[0]) : 0.15 + hash(Math.floor(f.t), s.seed, 5) * 0.7) * H;
      if (s.speed > 0 && f.x > W + margin) { f.x = -margin; f.y = reseed(); }
      if (s.speed < 0 && f.x < -margin) { f.x = W + margin; f.y = reseed(); }
    }
  }

  function stepStreaks(rt: Runtime, dt: number) {
    const spec = WORLDS[rt.idx].streaks;
    if (!spec) return;
    if (rt.clock > rt.streakAt) {
      const n = Math.floor(rt.clock / 97);
      const fromLeft = hash(n, 1, 311) > 0.5;
      rt.streaks.push({
        x: fromLeft ? -40 : W + 40,
        y: hash(n, 2, 313) * H * 0.8,
        vx: (fromLeft ? 1 : -1) * spec.speed * (0.7 + hash(n, 3, 317) * 0.6),
        vy: spec.speed * 0.34 * (0.5 + hash(n, 4, 319) * 0.8),
        life: 1,
      });
      rt.streakAt = rt.clock + spec.every * (0.5 + hash(n, 5, 323) * 1.1);
    }
    const sec = dt / 1000;
    for (const st of rt.streaks) { st.x += st.vx * sec; st.y += st.vy * sec; st.life -= sec * 1.5; }
    rt.streaks = rt.streaks.filter((st) => st.life > 0 && st.x > -220 && st.x < W + 220 && st.y < H + 120);
  }

  function stepComet(rt: Runtime, dt: number) {
    const spec = WORLDS[rt.idx].comet;
    if (!spec) return;
    if (!rt.comet && rt.clock > rt.cometAt) {
      const n = Math.floor(rt.clock / 1000);
      const down = hash(n, 1, 401) > 0.5;
      rt.comet = {
        t: 0, ms: spec.ms,
        x0: -0.15 * W, y0: (down ? 0.08 : 0.72) * H,
        x1: 1.15 * W, y1: (down ? 0.78 : 0.12) * H,
        bow: (down ? 1 : -1) * (0.08 + hash(n, 2, 403) * 0.1) * H,
        trail: [],
      };
      rt.cometAt = rt.clock + spec.every * (0.7 + hash(n, 3, 407) * 0.8);
    }
    const cm = rt.comet;
    if (!cm) return;
    cm.t += dt;
    const u = cm.t / cm.ms;
    if (u >= 1) { rt.comet = null; return; }
    cm.trail.push({
      x: cm.x0 + (cm.x1 - cm.x0) * u,
      y: cm.y0 + (cm.y1 - cm.y0) * u + Math.sin(u * Math.PI) * cm.bow,
    });
    if (cm.trail.length > spec.tail) cm.trail.shift();
  }

  function stepRuntime(rt: Runtime, dt: number) {
    rt.clock += dt;
    stepFlyers(rt, dt);
    stepStreaks(rt, dt);
    stepComet(rt, dt);
  }

  /* ─────────────────────────────── drawing ─────────────────────────────── */

  /** Which side of the tide owns this cell? */
  function owns(col: number, row: number, isNext: boolean): boolean {
    if (!sweeping) return !isNext;
    const behind = dir > 0 ? col < bcol[row] : col > bcol[row];
    return isNext ? behind : !behind;
  }

  function drawSprite(
    sp: Sprite, x: number, y: number, ang: number, flip: boolean,
    p: Palette, aScale: number, tint: Slot, glow: Slot, maskFloor: number, isNext: boolean,
  ) {
    const cos = Math.cos(-ang), sin = Math.sin(-ang);
    const rad = Math.ceil(Math.hypot(sp.w, sp.h) / 2) + 2;
    const c0 = Math.round(x / cw), r0 = Math.round(y / chh);
    for (let dc = -rad; dc <= rad; dc++) {
      const cc = c0 + dc;
      if (cc < 0 || cc >= cols) continue;
      for (let dr = -rad; dr <= rad; dr++) {
        const rr = r0 + dr;
        if (rr < 0 || rr >= rows) continue;
        if (!owns(cc, rr, isNext)) continue;
        const ox = cc * cw + cw / 2 - x, oy = rr * chh + chh / 2 - y;
        const ux = ox * cos - oy * sin, uy = ox * sin + oy * cos;
        let sx = Math.round(ux / cw + sp.ox);
        const sy = Math.round(uy / chh + sp.oy);
        if (flip) sx = sp.w - 1 - sx;
        if (sx < 0 || sy < 0 || sx >= sp.w || sy >= sp.h) continue;
        const i = sy * sp.w + sx;
        const gi = sp.g[i];
        if (gi < 0) continue;
        const m = maskFloor + (1 - maskFloor) * maskAt(cc, rr);
        if (m <= 0.04) continue;
        const color = sp.s[i] === 2 ? slotColor(p, glow) : sp.s[i] === 3 ? p.c : slotColor(p, tint);
        stamp(ctx!, color, gi, cc, rr, sp.a[i] * m * aScale);
      }
    }
  }

  function drawFlyers(rt: Runtime, p: Palette, isNext: boolean) {
    for (const f of rt.flyers) {
      const s = f.spec;
      const frame = s.frames.length === 1 ? s.frames[0] : s.frames[Math.floor(f.t / (1000 / (s.fps ?? 6))) % s.frames.length];
      const ang = s.path
        ? f.ang
        : s.spin
          ? (f.t / 1000) * s.spin
          : (s.speed < 0 ? -1 : 1) * clamp(f.vy / 90, -1, 1) * (s.bank ?? 0.18);
      drawSprite(frame, f.x, f.y, ang, !s.path && s.speed < 0 && !s.spin, p, s.alpha ?? 1, s.tint ?? "a", s.glowTint ?? "b", s.maskFloor ?? 0, isNext);
    }
  }

  function drawStreaks(rt: Runtime, p: Palette, isNext: boolean) {
    const spec = WORLDS[rt.idx].streaks;
    if (!spec) return;
    const color = slotColor(p, spec.slot);
    for (const st of rt.streaks)
      for (let t = 0; t < spec.len; t++) {
        const c = Math.floor((st.x - (st.vx / 60) * t * 0.5) / cw);
        const r = Math.floor((st.y - (st.vy / 60) * t * 0.5) / chh);
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        if (!owns(c, r, isNext)) continue;
        const m = maskAt(c, r);
        if (m <= 0.04) continue;
        stamp(ctx!, color, t === 0 ? 11 : t < 3 ? 8 : t < 6 ? 5 : 0, c, r, (1 - t / spec.len) * Math.min(1, st.life * 1.6) * m);
      }
  }

  function drawComet(rt: Runtime, p: Palette, isNext: boolean) {
    const spec = WORLDS[rt.idx].comet;
    const cm = rt.comet;
    if (!spec || !cm) return;
    const tailColor = slotColor(p, spec.tailSlot);
    const n = cm.trail.length;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const pt = cm.trail[i];
      const spread = (1 - u) * 3.2;
      for (let k = -Math.round(spread); k <= Math.round(spread); k++) {
        const c = Math.floor(pt.x / cw);
        const r = Math.floor(pt.y / chh) + k;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        if (!owns(c, r, isNext)) continue;
        const m = maskAt(c, r);
        if (m <= 0.04) continue;
        const edge = 1 - Math.abs(k) / (spread + 0.8);
        stamp(ctx!, tailColor, u > 0.85 ? 9 : u > 0.6 ? 5 : u > 0.3 ? 2 : 0, c, r, u * edge * 0.75 * m);
      }
    }
    const head = cm.trail[n - 1];
    if (head) drawSprite(COMET, head.x, head.y, 0, false, p, 1, spec.slot, spec.slot, 0, isNext);
  }

  /** Faint lines joining whatever points the world nearest the cursor. */
  function drawConstellations(rt: Runtime, p: Palette, isNext: boolean) {
    if (px < -1000 || rt.stars.length === 0) return;
    const depth = WORLDS[rt.idx].layers[WORLDS[rt.idx].layers.length - 1].depth;
    const ox = parX * depth, oy = parY * depth * 0.6;
    const R = 190;
    const near: { x: number; y: number; d: number }[] = [];
    for (const s of rt.stars) {
      const x = s.x + ox, y = s.y + oy;
      const d = Math.hypot(x - px, y - py);
      if (d < R) near.push({ x, y, d });
    }
    if (near.length < 2) return;
    near.sort((a, b) => a.d - b.d);
    const take = near.slice(0, 7);
    for (let i = 0; i < take.length - 1; i++) {
      const A = take[i], B = take[i + 1];
      const len = Math.hypot(B.x - A.x, B.y - A.y);
      if (len > 170) continue;
      const steps = Math.ceil(len / Math.min(cw, chh));
      const fade = (1 - A.d / R) * 0.5;
      for (let k = 0; k <= steps; k++) {
        const c = Math.floor((A.x + ((B.x - A.x) * k) / steps) / cw);
        const r = Math.floor((A.y + ((B.y - A.y) * k) / steps) / chh);
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        if (!owns(c, r, isNext)) continue;
        const m = maskAt(c, r);
        if (m <= 0.04) continue;
        stamp(ctx!, p.c, 0, c, r, fade * m);
      }
    }
  }

  function regionPath(toNext: boolean) {
    const g = ctx!;
    g.beginPath();
    const anchor = dir > 0 ? (toNext ? 0 : W) : toNext ? W : 0;
    g.moveTo(anchor, 0);
    for (let r = 0; r < rows; r++) {
      const x = clamp(bcol[r], -3, cols + 3) * cw;
      g.lineTo(x, r * chh);
      g.lineTo(x, (r + 1) * chh);
    }
    g.lineTo(anchor, H);
    g.closePath();
  }

  function drawFoam(p: Palette, prog: number) {
    const fade = Math.min(1, Math.sin(clamp(prog, 0, 1) * Math.PI) * 2.2);
    for (let r = 0; r < rows; r++) {
      const b = bcol[r];
      for (let o = -4; o <= 4; o++) {
        const c = b + (dir > 0 ? o : -o);
        if (c < 0 || c >= cols) continue;
        const dist = Math.abs(o);
        if (dist > 1 && hash(c, r + Math.floor(prog * 40), 991) < 0.3 + dist * 0.11) continue;
        const m = maskAt(c, r);
        if (m <= 0.04) continue;
        stamp(ctx!, p.foam, clamp(11 - dist * 2, 0, 11), c, r, clamp((1 - dist * 0.21) * fade * m, 0, 1));
      }
    }
  }

  function drawLayers(rt: Runtime) {
    const g = ctx!;
    for (let i = 0; i < rt.layers.length; i++) {
      const depth = WORLDS[rt.idx].layers[i].depth;
      g.globalAlpha = 1;
      g.drawImage(
        rt.layers[i],
        -padC * cw + parX * depth,
        -padR * chh + parY * depth * 0.6,
        (cols + padC * 2) * cw,
        (rows + padR * 2) * chh,
      );
    }
  }

  function drawWorld(rt: Runtime, p: Palette, isNext: boolean) {
    drawConstellations(rt, p, isNext);
    drawStreaks(rt, p, isNext);
    drawComet(rt, p, isNext);
    drawFlyers(rt, p, isNext);
  }

  /* ──────────────────────────────── frame ──────────────────────────────── */

  function measureAvoid() {
    const r = canvas.getBoundingClientRect();
    const next = Array.from(document.querySelectorAll<HTMLElement>(opts.avoid)).map((el) => {
      const b = el.getBoundingClientRect();
      return { x: b.left - r.left, y: b.top - r.top, w: b.width, h: b.height };
    });
    if (JSON.stringify(next) !== JSON.stringify(avoidRects)) {
      avoidRects = next;
      rebuild();
    }
  }

  function computeBoundary(prog: number) {
    const p = smooth(clamp(prog, 0, 1));
    const amp = Math.min(W * 0.075, 86);
    const travel = W + amp * 3;
    for (let r = 0; r < rows; r++) {
      const v = (r * chh) / Math.max(1, H);
      const wob =
        Math.sin(v * Math.PI * 2 * 1.6 + wavePhase) * amp +
        Math.sin(v * Math.PI * 2 * 3.7 + wavePhase * 1.7 + 1.3) * amp * 0.4;
      const base = p * travel - amp * 1.5;
      bcol[r] = Math.round((dir > 0 ? base + wob : W - base + wob) / cw);
    }
  }

  function frame(dt: number) {
    const g = ctx!;

    if (dt > 0) {
      phaseT += dt;
      if (!sweeping && phaseT >= HOLD && !holdForever && WORLDS.length > 1) {
        sweeping = true;
        phaseT = 0;
        dir = Math.random() < 0.5 ? 1 : -1;
        wavePhase = Math.random() * Math.PI * 2;
        nxt = makeRuntime((cur.idx + 1) % WORLDS.length);
      } else if (sweeping && phaseT >= SWEEP) {
        sweeping = false;
        phaseT = 0;
        if (nxt) cur = nxt;
        nxt = null;
        opts.onWorld(pal(cur.idx), theme);
      }

      stepRuntime(cur, dt);
      if (nxt) stepRuntime(nxt, dt);

      const tx = px < -1000 ? 0 : -(px / W - 0.5) * 2;
      const ty = py < -1000 ? 0 : -(py / H - 0.5) * 2;
      parX += (tx - parX) * Math.min(1, (dt / 1000) * 2.6);
      parY += (ty - parY) * Math.min(1, (dt / 1000) * 2.6);
    }

    const prog = sweeping ? phaseT / SWEEP : 0;
    if (sweeping) computeBoundary(prog);

    const pc = pal(cur.idx);
    const pn = nxt ? pal(nxt.idx) : pc;

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    g.fillStyle = pc.bg;
    g.fillRect(0, 0, W, H);
    if (sweeping && nxt) {
      g.save();
      regionPath(true);
      g.clip();
      g.fillStyle = pn.bg;
      g.fillRect(0, 0, W, H);
      g.restore();
    }

    // ink on paper in light, light in the dark in dark
    g.globalCompositeOperation = theme === "dark" ? "lighter" : "multiply";

    if (sweeping && nxt) {
      g.save(); regionPath(false); g.clip(); drawLayers(cur); g.restore();
      g.save(); regionPath(true); g.clip(); drawLayers(nxt); g.restore();
    } else {
      drawLayers(cur);
    }

    drawWorld(cur, pc, false);
    if (sweeping && nxt) {
      drawWorld(nxt, pn, true);
      drawFoam(pn, prog);
    }

    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }

  /* ──────────────────────────── lifecycle ─────────────────────────────── */

  function rebuild() {
    cur = makeRuntime(cur ? cur.idx : startIdx);
    if (nxt) nxt = makeRuntime(nxt.idx);
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.round(r.width);
    H = Math.round(r.height);
    const small = W < 640;
    cw = small ? 5 : 6;
    chh = small ? 7 : 9;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    cols = Math.ceil(W / cw) + 1;
    rows = Math.ceil(H / chh) + 1;
    padC = Math.ceil(30 / cw) + 1;
    padR = Math.ceil(30 / chh) + 1;
    bcol = new Int16Array(rows);
    fontStack = getComputedStyle(canvas).fontFamily || fontStack;
    atlas.clear();
    measureAvoid();
    rebuild();
    frame(0);
  }

  let running = false, visible = true, last = 0, acc = 0, raf = 0;

  function loop(ts: number) {
    if (!running) return;
    if (!last) last = ts;
    acc += Math.min(ts - last, 140);
    last = ts;
    if (acc >= STEP) {
      const steps = Math.min(3, Math.floor(acc / STEP));
      frame(STEP * steps);
      acc -= STEP * steps;
    }
    raf = requestAnimationFrame(loop);
  }

  function start() {
    if (running || mqReduce.matches || stillOnly || !visible || document.hidden) return;
    running = true; last = 0; acc = 0;
    raf = requestAnimationFrame(loop);
  }
  function stop() { running = false; cancelAnimationFrame(raf); }

  const onResize = () => resize();
  const onVis = () => (document.hidden ? stop() : start());
  const onTheme = () => {
    if (qTheme === "dark" || qTheme === "light") return;
    theme = mqDark.matches ? "dark" : "light";
    rebuild();
    opts.onWorld(pal(cur.idx), theme);
    frame(0);
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType && e.pointerType !== "mouse") return;
    const r = canvas.getBoundingClientRect();
    px = e.clientX - r.left;
    py = e.clientY - r.top;
  };
  const onLeave = () => { px = -1e4; py = -1e4; };

  window.addEventListener("resize", onResize, { passive: true });
  document.addEventListener("visibilitychange", onVis);
  window.addEventListener("blur", stop);
  window.addEventListener("focus", start);
  mqDark.addEventListener("change", onTheme);
  if (mqFine.matches) {
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerleave", onLeave);
  }

  const io = "IntersectionObserver" in window
    ? new IntersectionObserver((es) => { visible = es[0]?.isIntersecting ?? true; if (visible) start(); else stop(); }, { threshold: 0 })
    : null;
  io?.observe(canvas);
  const ro = "ResizeObserver" in window ? new ResizeObserver(() => resize()) : null;
  ro?.observe(canvas);

  setTimeout(() => { measureAvoid(); frame(0); }, 900);

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      fontStack = getComputedStyle(canvas).fontFamily || fontStack;
      atlas.clear();
      measureAvoid();
      rebuild();
      frame(0);
    });
  }

  resize();
  opts.onWorld(pal(startIdx), theme);
  if (mqReduce.matches || stillOnly) frame(0);
  else start();

  return {
    destroy() {
      stop();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", stop);
      window.removeEventListener("focus", start);
      mqDark.removeEventListener("change", onTheme);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
      io?.disconnect();
      ro?.disconnect();
    },
  };
}
