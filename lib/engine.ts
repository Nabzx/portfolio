/**
 * The ASCII engine.
 *
 * One full-screen canvas. Everything is drawn as monospace glyphs snapped to a
 * 6x9 character cell, so the art and the page type share one lattice.
 *
 * Worlds change every 20s. The change arrives as a tide: a wavy edge sweeps
 * across the screen, the new world behind it, the old one ahead, with a crest
 * of dense glyphs breaking along the seam. The edge steps cell by cell, so the
 * two worlds meet on the grid rather than across a smooth diagonal.
 *
 * Recognisable things are hand-drawn sprites (see sprites.ts) blitted with a
 * little bank into their own motion. Only genuinely formless things — smoke —
 * use the spine system.
 */

import { ALPHABET, type Sprite } from "./sprites";
import { WORLDS, hash, type FlyerSpec, type Palette, type Slot, type SpineSpec, type World } from "./worlds";

type Streak = { x: number; y: number; vx: number; vy: number; life: number };

const STEP = 1000 / 30; // fixed 30fps: steadier, cheaper, and it reads as hand-drawn
const HOLD = 17_500;
const SWEEP = 2_500; // 20s per world, sweep included

type Theme = "light" | "dark";
type Joint = { x: number; y: number };
type Spine = { spec: SpineSpec; a: number; t: number; j: Joint[] };
type Flyer = { spec: FlyerSpec; x: number; y: number; vy: number; t: number };
type Mote = { x: number; y: number; vx: number; vy: number };

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const smooth = (t: number) => t * t * (3 - 2 * t);

function angTo(from: number, to: number): number {
  let d = (to - from + Math.PI) % (Math.PI * 2);
  if (d < 0) d += Math.PI * 2;
  return d - Math.PI;
}

function widthAt(u: number, peak: number): number {
  if (u <= peak) return 0.45 + (u / Math.max(0.001, peak)) * 0.55;
  return Math.max(0.1, 1 - ((u - peak) / Math.max(0.001, 1 - peak)) * 0.92);
}

export type EngineHandle = { destroy: () => void };

export function startEngine(
  canvas: HTMLCanvasElement,
  opts: { avoid: string; onWorld: (world: World, palette: Palette, theme: Theme) => void },
): EngineHandle {
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return { destroy: () => {} };

  const mqDark = matchMedia("(prefers-color-scheme: dark)");
  const mqReduce = matchMedia("(prefers-reduced-motion: reduce)");
  const mqFine = matchMedia("(hover: hover) and (pointer: fine)");

  /* Debug params, handy for screenshots and for recording the OG loop:
     ?w=0..3 start on a given world · ?hold=1 never advance · ?theme=dark|light
     ?still=1 draw a single frame and stop. */
  const qs = new URLSearchParams(location.search);
  const qTheme = qs.get("theme");
  const qWorld = Number(qs.get("w"));
  const holdForever = qs.get("hold") === "1";
  const stillOnly = qs.get("still") === "1";

  let theme: Theme = qTheme === "dark" || qTheme === "light" ? qTheme : mqDark.matches ? "dark" : "light";
  let W = 0;
  let H = 0;
  let cw = 6;
  let chh = 9;
  let cols = 0;
  let rows = 0;
  let dpr = 1;
  let fontStack = "ui-monospace, monospace";

  let dens = new Float32Array(0);
  let slots = new Uint8Array(0);
  let bcol = new Int16Array(0);

  const atlas = new Map<string, HTMLCanvasElement>();
  const fields = new Map<string, HTMLCanvasElement>();

  let cur = Number.isInteger(qWorld) && qWorld >= 0 && qWorld < WORLDS.length
    ? qWorld
    : Math.floor(Math.random() * WORLDS.length);
  let next = (cur + 1) % WORLDS.length;
  let sweeping = false;
  let phaseT = 0;
  let dir = 1;
  let wavePhase = 0;

  let curSpines: Spine[] = [];
  let nextSpines: Spine[] = [];
  let curFlyers: Flyer[] = [];
  let nextFlyers: Flyer[] = [];
  let curMotes: Mote[] = [];
  let nextMotes: Mote[] = [];

  let streaks: Streak[] = [];
  let streakAt = 2600;
  let clock = 0;

  let px = -1e4;
  let py = -1e4;
  let avoidRects: { x: number; y: number; w: number; h: number }[] = [];
  let maskVersion = 0;

  const pal = (w: number): Palette => (theme === "dark" ? WORLDS[w].dark : WORLDS[w].light);
  const slotColor = (p: Palette, s: Slot) =>
    s === "a" ? p.a : s === "b" ? p.b : s === "c" ? p.c : s === "d" ? p.d : p.foam;

  /**
   * The clearing. Anything marked [data-avoid] pushes the art away, and this
   * fades whatever is left so the links always sit in clean space.
   */
  function maskAt(col: number, row: number): number {
    if (avoidRects.length === 0) return 1;
    const x = col * cw + cw / 2;
    const y = row * chh + chh / 2;
    let m = 1;
    for (const r of avoidRects) {
      const dx = Math.max(Math.abs(x - (r.x + r.w / 2)) - r.w / 2, 0);
      const dy = Math.max(Math.abs(y - (r.y + r.h / 2)) - r.h / 2, 0);
      const d = Math.sqrt(dx * dx + dy * dy);
      const v = d <= 20 ? 0 : d >= 104 ? 1 : smooth((d - 20) / 84);
      if (v < m) m = v;
    }
    return m;
  }

  /* ───────────────────────────── glyph atlas ───────────────────────────── */

  function atlasFor(color: string): HTMLCanvasElement {
    const key = `${color}|${dpr}|${cw}x${chh}`;
    const hit = atlas.get(key);
    if (hit) return hit;
    const a = document.createElement("canvas");
    a.width = Math.ceil(ALPHABET.length * cw * dpr);
    a.height = Math.ceil(chh * dpr);
    const g = a.getContext("2d");
    if (g) {
      g.scale(dpr, dpr);
      g.font = `500 ${Math.max(7, chh - 1)}px ${fontStack}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = color;
      for (let i = 0; i < ALPHABET.length; i++) g.fillText(ALPHABET[i], i * cw + cw / 2, chh / 2 + 0.5);
    }
    atlas.set(key, a);
    return a;
  }

  function stamp(t: CanvasRenderingContext2D, color: string, gi: number, col: number, row: number, alpha: number) {
    if (alpha <= 0.02) return;
    t.globalAlpha = alpha;
    t.drawImage(atlasFor(color), gi * cw * dpr, 0, cw * dpr, chh * dpr, col * cw, row * chh, cw, chh);
  }

  /* ───────────────────────────── static fields ─────────────────────────── */

  function fieldFor(w: number): HTMLCanvasElement {
    const key = `${WORLDS[w].id}|${theme}|${cols}x${rows}|${dpr}|${maskVersion}`;
    const hit = fields.get(key);
    if (hit) return hit;
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(W * dpr));
    c.height = Math.max(1, Math.ceil(H * dpr));
    const g = c.getContext("2d");
    if (g) {
      g.scale(dpr, dpr);
      const p = pal(w);
      const put = (col: number, row: number, glyph: number, alpha: number, s: Slot) => {
        if (col < 0 || row < 0 || col >= cols || row >= rows) return;
        const m = maskAt(col, row);
        if (m <= 0.03) return;
        stamp(g, slotColor(p, s), clamp(glyph, 0, ALPHABET.length - 1), col, row, alpha * m);
      };
      const blit = (sp: Sprite, col: number, row: number, s: Slot = "c", aScale = 1) => {
        for (let r = 0; r < sp.h; r++) {
          for (let cc = 0; cc < sp.w; cc++) {
            const i = r * sp.w + cc;
            if (sp.g[i] < 0) continue;
            const useSlot: Slot = sp.s[i] === 2 ? "foam" : s;
            put(col + cc, row + r, sp.g[i], sp.a[i] * aScale, useSlot);
          }
        }
      };
      WORLDS[w].field({ cols, rows, cw, ch: chh }, put, blit);
      g.globalAlpha = 1;
    }
    fields.set(key, c);
    return c;
  }

  /* ─────────────────────────────── spawning ────────────────────────────── */

  function spawnSpines(specs: SpineSpec[]): Spine[] {
    return specs.map((spec) => {
      const hx = spec.x * W;
      const hy = spec.y * H;
      const j: Joint[] = [];
      for (let i = 0; i < spec.len; i++) {
        j.push({ x: hx - Math.cos(spec.a) * i * spec.link, y: hy - Math.sin(spec.a) * i * spec.link });
      }
      return { spec, a: spec.a, t: hash(spec.seed, 7, 1) * 4000, j };
    });
  }

  function spawnFlyers(specs: FlyerSpec[]): Flyer[] {
    return specs.map((spec) => ({
      spec,
      x: spec.x * W,
      y: spec.y * H,
      vy: 0,
      t: hash(spec.seed, 3, 9) * 3000,
    }));
  }

  function motesFor(w: number): Mote[] {
    const am = WORLDS[w].ambient;
    const out: Mote[] = [];
    for (let i = 0; i < am.count; i++) {
      out.push({
        x: hash(i, 1, 900 + w) * W,
        y: hash(i, 2, 900 + w) * H,
        vx: am.vx * (0.6 + hash(i, 3, 900 + w) * 0.8),
        vy: am.vy * (0.6 + hash(i, 4, 900 + w) * 0.8),
      });
    }
    return out;
  }

  /* ──────────────────────────────── motion ─────────────────────────────── */

  function stepFlyers(list: Flyer[], dt: number) {
    const sec = dt / 1000;
    for (const f of list) {
      const s = f.spec;
      f.t += dt;

      f.x += s.speed * sec;

      // gentle vertical drift, deterministic so it never jitters
      const drift = (hash(Math.floor(f.t / 700), s.seed, 17) - 0.5) * (s.drift ?? 0);
      f.vy += (drift - f.vy) * Math.min(1, sec * 1.4);
      const bobbed = Math.sin((f.t / 1000) * (s.bobHz ?? 0.25) * Math.PI * 2) * (s.bob ?? 0);
      f.y += (f.vy + bobbed * (s.bobHz ?? 0.25) * 6) * sec;

      // keep clear of the links
      for (const r of avoidRects) {
        const cx = r.x + r.w / 2;
        const cy = r.y + r.h / 2;
        if (Math.abs(f.x - cx) < r.w / 2 + 150 && Math.abs(f.y - cy) < r.h / 2 + 90) {
          f.y += Math.sign(f.y - cy || 1) * 70 * sec;
        }
      }

      // shy away from the cursor
      const dx = f.x - px;
      const dy = f.y - py;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 150) f.y += (dy / (d || 1)) * (1 - d / 150) * 110 * sec;

      if (s.band) f.y = clamp(f.y, s.band[0] * H, s.band[1] * H);
      else f.y = clamp(f.y, 40, H - 40);

      // wrap once fully clear of the frame
      const margin = 60 + (s.frames[0].w * cw) / 2;
      if (s.speed > 0 && f.x > W + margin) {
        f.x = -margin;
        f.y = (s.band ? s.band[0] + hash(Math.floor(f.t), s.seed, 5) * (s.band[1] - s.band[0]) : 0.15 + hash(Math.floor(f.t), s.seed, 5) * 0.7) * H;
      }
      if (s.speed < 0 && f.x < -margin) {
        f.x = W + margin;
        f.y = (s.band ? s.band[0] + hash(Math.floor(f.t), s.seed, 5) * (s.band[1] - s.band[0]) : 0.15 + hash(Math.floor(f.t), s.seed, 5) * 0.7) * H;
      }
    }
  }

  function stepSpines(list: Spine[], dt: number) {
    for (const f of list) {
      const s = f.spec;
      const head = f.j[0];
      f.t += dt;
      f.a += (hash(Math.floor(f.t / 420), s.seed, 5) - 0.5) * s.wander * 2;

      if (s.homeX !== null)
        f.a += angTo(f.a, s.homeX * W > head.x ? 0 : Math.PI) * s.homePull * Math.min(1, Math.abs(s.homeX * W - head.x) / 90);

      const sec = dt / 1000;
      head.x += Math.cos(f.a) * s.speed * sec;
      head.y += Math.sin(f.a) * s.speed * sec + s.rise * sec;

      if (head.y < -40) {
        const nx = (s.homeX ?? hash(Math.floor(f.t), s.seed, 77)) * W;
        head.x = nx;
        head.y = H + 24;
        f.a = -Math.PI / 2;
        for (let i = 1; i < f.j.length; i++) {
          f.j[i].x = nx;
          f.j[i].y = H + 24 + i * s.link;
        }
        continue;
      }

      for (let i = 1; i < f.j.length; i++) {
        const p = f.j[i - 1];
        const q = f.j[i];
        let dx = q.x - p.x;
        let dy = q.y - p.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        dx /= d;
        dy /= d;
        q.x = p.x + dx * s.link;
        q.y = p.y + dy * s.link;
        const sw = Math.sin((f.t / 1000) * s.swishHz * Math.PI * 2 - i * 0.55) * s.swish * (i / f.j.length);
        q.x += -dy * sw;
        q.y += dx * sw;
      }
    }
  }

  function stepStreaks(dt: number) {
    const spec = WORLDS[cur].streaks;
    if (!spec) return;
    clock += dt;
    if (clock > streakAt) {
      // a shooting star, raked down and across, gone in under a second
      const n = Math.floor(clock / 1000);
      const fromLeft = hash(n, 1, 311) > 0.5;
      streaks.push({
        x: fromLeft ? -40 : W + 40,
        y: hash(n, 2, 313) * H * 0.7,
        vx: (fromLeft ? 1 : -1) * spec.speed * (0.7 + hash(n, 3, 317) * 0.6),
        vy: spec.speed * 0.34 * (0.5 + hash(n, 4, 319) * 0.8),
        life: 1,
      });
      streakAt = clock + spec.every * (0.55 + hash(n, 5, 323) * 0.9);
    }
    const sec = dt / 1000;
    for (const st of streaks) {
      st.x += st.vx * sec;
      st.y += st.vy * sec;
      st.life -= sec * 1.5;
    }
    streaks = streaks.filter((st) => st.life > 0 && st.x > -200 && st.x < W + 200 && st.y < H + 100);
  }

  function drawStreaks(p: Palette) {
    const spec = WORLDS[cur].streaks;
    if (!spec) return;
    const color = slotColor(p, spec.slot);
    for (const st of streaks) {
      for (let t = 0; t < spec.len; t++) {
        const x = st.x - (st.vx / 60) * t * 0.5;
        const y = st.y - (st.vy / 60) * t * 0.5;
        const c = Math.floor(x / cw);
        const r = Math.floor(y / chh);
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        if (!ownsCell(c, r, false)) continue;
        const m = maskAt(c, r);
        if (m <= 0.04) continue;
        const fade = (1 - t / spec.len) * Math.min(1, st.life * 1.6);
        stamp(ctx!, color, t === 0 ? 11 : t < 3 ? 8 : t < 6 ? 5 : 0, c, r, fade * m);
      }
    }
  }

  function stepMotes(list: Mote[], am: World["ambient"], dt: number) {
    const sec = dt / 1000;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      m.x += (m.vx + (hash(Math.floor(m.y), i, 31) - 0.5) * am.jitter * 20) * sec;
      m.y += m.vy * sec;
      if (m.x < -20) m.x = W + 20;
      if (m.x > W + 20) m.x = -20;
      if (m.y < -20) m.y = H + 20;
      if (m.y > H + 20) m.y = -20;
    }
  }

  /* ─────────────────────────────── drawing ─────────────────────────────── */

  function ownsCell(col: number, row: number, isNext: boolean): boolean {
    if (!sweeping) return !isNext;
    const b = bcol[row];
    const behind = dir > 0 ? col < b : col > b;
    return isNext ? behind : !behind;
  }

  function drawSprite(
    sp: Sprite, x: number, y: number, ang: number, flip: boolean,
    p: Palette, isNext: boolean, aScale = 1, tint: Slot = "a",
  ) {
    const cos = Math.cos(-ang);
    const sin = Math.sin(-ang);
    const rad = Math.ceil(Math.hypot(sp.w, sp.h) / 2) + 2;
    const c0 = Math.round(x / cw);
    const r0 = Math.round(y / chh);
    for (let dc = -rad; dc <= rad; dc++) {
      const cc = c0 + dc;
      if (cc < 0 || cc >= cols) continue;
      for (let dr = -rad; dr <= rad; dr++) {
        const rr = r0 + dr;
        if (rr < 0 || rr >= rows) continue;
        if (!ownsCell(cc, rr, isNext)) continue;
        const ox = cc * cw + cw / 2 - x;
        const oy = rr * chh + chh / 2 - y;
        const ux = ox * cos - oy * sin;
        const uy = ox * sin + oy * cos;
        let sx = Math.round(ux / cw + sp.ox);
        const sy = Math.round(uy / chh + sp.oy);
        if (flip) sx = sp.w - 1 - sx;
        if (sx < 0 || sy < 0 || sx >= sp.w || sy >= sp.h) continue;
        const i = sy * sp.w + sx;
        const gi = sp.g[i];
        if (gi < 0) continue;
        const m = maskAt(cc, rr);
        if (m <= 0.04) continue;
        const color = sp.s[i] === 2 ? p.b : sp.s[i] === 3 ? p.c : slotColor(p, tint);
        stamp(ctx!, color, gi, cc, rr, sp.a[i] * m * aScale);
      }
    }
  }

  function drawFlyers(list: Flyer[], p: Palette, isNext: boolean) {
    for (const f of list) {
      const s = f.spec;
      const frame = s.frames.length === 1 ? s.frames[0] : s.frames[Math.floor(f.t / (1000 / (s.fps ?? 6))) % s.frames.length];
      const ang = s.spin
        ? (f.t / 1000) * s.spin
        : (s.speed < 0 ? -1 : 1) * clamp(f.vy / 90, -1, 1) * (s.bank ?? 0.18);
      drawSprite(frame, f.x, f.y, ang, s.speed < 0 && !s.spin, p, isNext, s.alpha ?? 1, s.tint ?? "a");
    }
  }

  function clearDens() {
    dens.fill(0);
    slots.fill(0);
  }

  function stampSpines(list: Spine[]) {
    for (const f of list) {
      const s = f.spec;
      const n = f.j.length;
      const sv: number = s.slot === "a" ? 1 : s.slot === "b" ? 2 : s.slot === "c" ? 3 : 4;
      for (let i = 0; i < n; i++) {
        const j = f.j[i];
        const u = n === 1 ? 0 : i / (n - 1);
        const rad = 0.9 + widthAt(u, s.peak) * s.maxW;
        const c0 = Math.floor(j.x / cw);
        const r0 = Math.floor(j.y / chh);
        const span = Math.ceil(rad) + 1;
        for (let dc = -span; dc <= span; dc++) {
          const cc = c0 + dc;
          if (cc < 0 || cc >= cols) continue;
          for (let dr = -span; dr <= span; dr++) {
            const rr = r0 + dr;
            if (rr < 0 || rr >= rows) continue;
            const ex = (cc * cw + cw / 2 - j.x) / (rad * cw * 0.62);
            const ey = (rr * chh + chh / 2 - j.y) / (rad * chh * 0.52);
            const g = Math.exp(-(ex * ex + ey * ey) * 1.3);
            if (g < 0.025) continue;
            const ix = rr * cols + cc;
            dens[ix] += g * (1 - u * 0.22);
            if (g > 0.17) slots[ix] = sv;
          }
        }
      }
    }
  }

  function drawDens(p: Palette, isNext: boolean) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const ix = r * cols + c;
        const d = dens[ix];
        if (d < 0.1) continue;
        if (!ownsCell(c, r, isNext)) continue;
        const m = maskAt(c, r);
        if (m <= 0.04) continue;
        const gi = clamp(Math.floor(Math.pow(Math.min(d, 1), 0.8) * 12), 0, 11);
        const sv = slots[ix];
        const col = sv === 2 ? p.b : sv === 3 ? p.c : sv === 4 ? p.foam : p.a;
        stamp(ctx!, col, gi, c, r, clamp((0.3 + d * 0.66) * m, 0, 1));
      }
    }
  }

  function drawMotes(list: Mote[], w: number, p: Palette, isNext: boolean) {
    const am = WORLDS[w].ambient;
    const color = slotColor(p, am.slot);
    for (const m of list) {
      for (let t = 0; t <= am.trail; t++) {
        const x = m.x - (m.vx / 60) * t * 2.2;
        const y = m.y - (m.vy / 60) * t * 2.2;
        const c = Math.floor(x / cw);
        const r = Math.floor(y / chh);
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        if (!ownsCell(c, r, isNext)) continue;
        const mm = maskAt(c, r);
        if (mm <= 0.04) continue;
        stamp(ctx!, color, Math.max(0, am.glyph - t), c, r, (0.46 + 0.4 * (1 - t / (am.trail + 1))) * (1 - t * 0.25) * mm);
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
        const jitter = hash(c, r + Math.floor(prog * 40), 991);
        if (dist > 1 && jitter < 0.3 + dist * 0.11) continue;
        const m = maskAt(c, r);
        if (m <= 0.04) continue;
        stamp(ctx!, p.foam, clamp(11 - dist * 2, 0, 11), c, r, clamp((1 - dist * 0.21) * fade * m, 0, 1));
      }
    }
  }

  /* ──────────────────────────────── frame ──────────────────────────────── */

  function measureAvoid() {
    const r = canvas.getBoundingClientRect();
    const next2 = Array.from(document.querySelectorAll<HTMLElement>(opts.avoid)).map((el) => {
      const b = el.getBoundingClientRect();
      return { x: b.left - r.left, y: b.top - r.top, w: b.width, h: b.height };
    });
    if (JSON.stringify(next2) !== JSON.stringify(avoidRects)) {
      avoidRects = next2;
      maskVersion++;
      fields.clear();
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
    const live = dt > 0;

    if (live) {
      phaseT += dt;
      if (!sweeping && phaseT >= HOLD && !holdForever && WORLDS.length > 1) {
        sweeping = true;
        phaseT = 0;
        dir = Math.random() < 0.5 ? 1 : -1;
        wavePhase = Math.random() * Math.PI * 2;
        nextSpines = spawnSpines(WORLDS[next].spines);
        nextFlyers = spawnFlyers(WORLDS[next].flyers);
        nextMotes = motesFor(next);
      } else if (sweeping && phaseT >= SWEEP) {
        sweeping = false;
        phaseT = 0;
        cur = next;
        next = (cur + 1) % WORLDS.length;
        curSpines = nextSpines;
        curFlyers = nextFlyers;
        curMotes = nextMotes;
        nextSpines = [];
        nextFlyers = [];
        nextMotes = [];
        opts.onWorld(WORLDS[cur], pal(cur), theme);
      }
    }

    const prog = sweeping ? phaseT / SWEEP : 0;
    if (sweeping) computeBoundary(prog);

    if (live) {
      stepSpines(curSpines, dt);
      stepFlyers(curFlyers, dt);
      stepMotes(curMotes, WORLDS[cur].ambient, dt);
      stepStreaks(dt);
      if (sweeping) {
        stepSpines(nextSpines, dt);
        stepFlyers(nextFlyers, dt);
        stepMotes(nextMotes, WORLDS[next].ambient, dt);
      }
    }

    const pc = pal(cur);
    const pn = pal(next);

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    g.fillStyle = pc.bg;
    g.fillRect(0, 0, W, H);
    if (sweeping) {
      g.save();
      regionPath(true);
      g.clip();
      g.fillStyle = pn.bg;
      g.fillRect(0, 0, W, H);
      g.restore();
    }

    // ink on paper in light, light in the dark in dark
    g.globalCompositeOperation = theme === "dark" ? "lighter" : "multiply";

    if (sweeping) {
      g.save();
      regionPath(false);
      g.clip();
      g.drawImage(fieldFor(cur), 0, 0, W, H);
      g.restore();
      g.save();
      regionPath(true);
      g.clip();
      g.drawImage(fieldFor(next), 0, 0, W, H);
      g.restore();
    } else {
      g.drawImage(fieldFor(cur), 0, 0, W, H);
    }

    clearDens();
    stampSpines(curSpines);
    drawDens(pc, false);
    drawMotes(curMotes, cur, pc, false);
    drawStreaks(pc);
    drawFlyers(curFlyers, pc, false);

    if (sweeping) {
      clearDens();
      stampSpines(nextSpines);
      drawDens(pn, true);
      drawMotes(nextMotes, next, pn, true);
      drawFlyers(nextFlyers, pn, true);
      drawFoam(pn, prog);
    }

    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }

  /* ──────────────────────────── lifecycle ─────────────────────────────── */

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
    dens = new Float32Array(cols * rows);
    slots = new Uint8Array(cols * rows);
    bcol = new Int16Array(rows);
    fontStack = getComputedStyle(canvas).fontFamily || fontStack;
    atlas.clear();
    fields.clear();
    measureAvoid();
    curSpines = spawnSpines(WORLDS[cur].spines);
    curFlyers = spawnFlyers(WORLDS[cur].flyers);
    curMotes = motesFor(cur);
    if (sweeping) {
      nextSpines = spawnSpines(WORLDS[next].spines);
      nextFlyers = spawnFlyers(WORLDS[next].flyers);
      nextMotes = motesFor(next);
    }
    frame(0);
  }

  let running = false;
  let visible = true;
  let last = 0;
  let acc = 0;
  let raf = 0;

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
    running = true;
    last = 0;
    acc = 0;
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  const onResize = () => resize();
  const onVis = () => (document.hidden ? stop() : start());
  const onTheme = () => {
    if (qTheme === "dark" || qTheme === "light") return;
    theme = mqDark.matches ? "dark" : "light";
    fields.clear();
    opts.onWorld(WORLDS[cur], pal(cur), theme);
    frame(0);
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType && e.pointerType !== "mouse") return;
    const r = canvas.getBoundingClientRect();
    px = e.clientX - r.left;
    py = e.clientY - r.top;
  };
  const onLeave = () => {
    px = -1e4;
    py = -1e4;
  };

  window.addEventListener("resize", onResize, { passive: true });
  document.addEventListener("visibilitychange", onVis);
  window.addEventListener("blur", stop);
  window.addEventListener("focus", start);
  mqDark.addEventListener("change", onTheme);
  if (mqFine.matches) {
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerleave", onLeave);
  }

  const io =
    "IntersectionObserver" in window
      ? new IntersectionObserver((es) => {
          visible = es[0]?.isIntersecting ?? true;
          if (visible) start();
          else stop();
        }, { threshold: 0 })
      : null;
  io?.observe(canvas);

  const ro = "ResizeObserver" in window ? new ResizeObserver(() => resize()) : null;
  ro?.observe(canvas);

  setTimeout(() => {
    measureAvoid();
    frame(0);
  }, 900);

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      fontStack = getComputedStyle(canvas).fontFamily || fontStack;
      atlas.clear();
      fields.clear();
      measureAvoid();
      frame(0);
    });
  }

  resize();
  opts.onWorld(WORLDS[cur], pal(cur), theme);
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
