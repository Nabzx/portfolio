/**
 * The ASCII engine.
 *
 * One full-screen canvas, one world. Everything is drawn as monospace glyphs
 * snapped to a 6x9 character cell, so the art and the page type share one
 * lattice.
 *
 * The backdrop is baked once per depth layer and each layer slides a different
 * amount under the cursor, which is what gives the starfield its depth.
 * Everything that moves is a hand-drawn sprite (see sprites.ts), either banking
 * into its motion, tumbling, or following a curve.
 */

import { ALPHABET, COMET, type Sprite } from "./sprites";
import { WORLD, hash, type FlyerSpec, type Palette, type Slot } from "./worlds";

const STEP = 1000 / 30; // fixed 30fps: steadier, cheaper, and it reads as hand-drawn

type Theme = "light" | "dark";
type Flyer = { spec: FlyerSpec; x: number; y: number; vy: number; t: number; pt: number; ang: number };
type Mote = { x: number; y: number; vx: number; vy: number };
type Streak = { x: number; y: number; vx: number; vy: number; life: number };
type Comet = { t: number; ms: number; x0: number; y0: number; x1: number; y1: number; bow: number; trail: { x: number; y: number }[] };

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

  /* Debug params: ?theme=dark|light forces a theme, ?still=1 draws one frame. */
  const qs = new URLSearchParams(location.search);
  const qTheme = qs.get("theme");
  const stillOnly = qs.get("still") === "1";

  let theme: Theme = qTheme === "dark" || qTheme === "light" ? qTheme : mqDark.matches ? "dark" : "light";
  let W = 0, H = 0, cw = 6, chh = 9, cols = 0, rows = 0, dpr = 1;
  let padC = 0, padR = 0;
  let fontStack = "ui-monospace, monospace";

  const atlas = new Map<string, HTMLCanvasElement>();
  let layers: HTMLCanvasElement[] = [];
  let starList: { x: number; y: number }[] = [];

  let flyers: Flyer[] = [];
  let motes: Mote[] = [];
  let streaks: Streak[] = [];
  let comet: Comet | null = null;
  let clock = 0, streakAt = 2600, cometAt = 7000;

  let px = -1e4, py = -1e4;
  let parX = 0, parY = 0;
  let avoidRects: { x: number; y: number; w: number; h: number }[] = [];

  const pal = (): Palette => (theme === "dark" ? WORLD.dark : WORLD.light);
  const slotColor = (p: Palette, s: Slot) => (s === "a" ? p.a : s === "b" ? p.b : s === "c" ? p.c : p.d);

  /** The clearing: [data-avoid] elements fade whatever would cross them. */
  function maskAt(col: number, row: number): number {
    if (avoidRects.length === 0) return 1;
    const x = col * cw + cw / 2, y = row * chh + chh / 2;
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
    t.globalAlpha = alpha > 1 ? 1 : alpha;
    t.drawImage(atlasFor(color), gi * cw * dpr, 0, cw * dpr, chh * dpr, col * cw, row * chh, cw, chh);
  }

  /* ───────────────────────── backdrop, baked per layer ─────────────────── */

  function bakeLayers() {
    const p = pal();
    const gc = cols + padC * 2;
    const gr = rows + padR * 2;
    layers = WORLD.layers.map((layer) => {
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.ceil(gc * cw * dpr));
      c.height = Math.max(1, Math.ceil(gr * chh * dpr));
      const g = c.getContext("2d");
      if (g) {
        g.scale(dpr, dpr);
        layer.draw({ cols: gc, rows: gr, cw, ch: chh }, (col, row, glyph, alpha, s) => {
          if (col < 0 || row < 0 || col >= gc || row >= gr) return;
          const m = maskAt(col - padC, row - padR);
          if (m <= 0.03) return;
          stamp(g, slotColor(p, s), clamp(glyph, 0, ALPHABET.length - 1), col, row, alpha * m);
        });
        g.globalAlpha = 1;
      }
      return c;
    });

    starList = WORLD.stars(gc, gr).map((s) => ({
      x: (s.c - padC) * cw + cw / 2,
      y: (s.r - padR) * chh + chh / 2,
    }));
  }

  /* ─────────────────────────────── spawning ────────────────────────────── */

  function spawn() {
    flyers = WORLD.flyers.map((spec) => ({
      spec,
      x: spec.x * W,
      y: spec.y * H,
      vy: 0,
      t: hash(spec.seed, 3, 9) * 3000,
      pt: hash(spec.seed, 5, 11),
      ang: 0,
    }));
    motes = [];
    const am = WORLD.ambient;
    for (let i = 0; i < am.count; i++) {
      motes.push({
        x: hash(i, 1, 900) * W,
        y: hash(i, 2, 900) * H,
        vx: am.vx * (0.6 + hash(i, 3, 900) * 0.8),
        vy: am.vy * (0.6 + hash(i, 4, 900) * 0.8),
      });
    }
  }

  /* ──────────────────────────────── motion ─────────────────────────────── */

  function stepFlyers(dt: number) {
    const sec = dt / 1000;
    for (const f of flyers) {
      const s = f.spec;
      f.t += dt;

      if (s.path && s.pathMs) {
        // follow the curve, and point along it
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

  function stepMotes(dt: number) {
    const am = WORLD.ambient;
    const sec = dt / 1000;
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      m.x += (m.vx + (hash(Math.floor(m.y), i, 31) - 0.5) * am.jitter * 20) * sec;
      m.y += m.vy * sec;
      if (m.x < -20) m.x = W + 20;
      if (m.x > W + 20) m.x = -20;
      if (m.y < -20) m.y = H + 20;
      if (m.y > H + 20) m.y = -20;
    }
  }

  function stepStreaks(dt: number) {
    const spec = WORLD.streaks;
    if (!spec) return;
    if (clock > streakAt) {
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
    for (const st of streaks) { st.x += st.vx * sec; st.y += st.vy * sec; st.life -= sec * 1.5; }
    streaks = streaks.filter((st) => st.life > 0 && st.x > -200 && st.x < W + 200 && st.y < H + 100);
  }

  function stepComet(dt: number) {
    const spec = WORLD.comet;
    if (!spec) return;
    if (!comet && clock > cometAt) {
      const n = Math.floor(clock / 1000);
      const down = hash(n, 1, 401) > 0.5;
      comet = {
        t: 0,
        ms: spec.ms,
        x0: -0.15 * W,
        y0: (down ? 0.08 : 0.72) * H,
        x1: 1.15 * W,
        y1: (down ? 0.78 : 0.12) * H,
        bow: (down ? 1 : -1) * (0.08 + hash(n, 2, 403) * 0.1) * H,
        trail: [],
      };
      cometAt = clock + spec.every * (0.7 + hash(n, 3, 407) * 0.8);
    }
    if (!comet) return;
    comet.t += dt;
    const u = comet.t / comet.ms;
    if (u >= 1) { comet = null; return; }
    const x = comet.x0 + (comet.x1 - comet.x0) * u;
    const y = comet.y0 + (comet.y1 - comet.y0) * u + Math.sin(u * Math.PI) * comet.bow;
    comet.trail.push({ x, y });
    if (comet.trail.length > spec.tail) comet.trail.shift();
  }

  /* ─────────────────────────────── drawing ─────────────────────────────── */

  function drawSprite(sp: Sprite, x: number, y: number, ang: number, flip: boolean, p: Palette, aScale: number, tint: Slot, glow: Slot) {
    const cos = Math.cos(-ang), sin = Math.sin(-ang);
    const rad = Math.ceil(Math.hypot(sp.w, sp.h) / 2) + 2;
    const c0 = Math.round(x / cw), r0 = Math.round(y / chh);
    for (let dc = -rad; dc <= rad; dc++) {
      const cc = c0 + dc;
      if (cc < 0 || cc >= cols) continue;
      for (let dr = -rad; dr <= rad; dr++) {
        const rr = r0 + dr;
        if (rr < 0 || rr >= rows) continue;
        const ox = cc * cw + cw / 2 - x, oy = rr * chh + chh / 2 - y;
        const ux = ox * cos - oy * sin, uy = ox * sin + oy * cos;
        let sx = Math.round(ux / cw + sp.ox);
        const sy = Math.round(uy / chh + sp.oy);
        if (flip) sx = sp.w - 1 - sx;
        if (sx < 0 || sy < 0 || sx >= sp.w || sy >= sp.h) continue;
        const i = sy * sp.w + sx;
        const gi = sp.g[i];
        if (gi < 0) continue;
        const m = maskAt(cc, rr);
        if (m <= 0.04) continue;
        const color = sp.s[i] === 2 ? slotColor(p, glow) : sp.s[i] === 3 ? p.c : slotColor(p, tint);
        stamp(ctx!, color, gi, cc, rr, sp.a[i] * m * aScale);
      }
    }
  }

  function drawFlyers(p: Palette) {
    for (const f of flyers) {
      const s = f.spec;
      const frame = s.frames.length === 1 ? s.frames[0] : s.frames[Math.floor(f.t / (1000 / (s.fps ?? 6))) % s.frames.length];
      const ang = s.path
        ? f.ang
        : s.spin
          ? (f.t / 1000) * s.spin
          : (s.speed < 0 ? -1 : 1) * clamp(f.vy / 90, -1, 1) * (s.bank ?? 0.18);
      drawSprite(frame, f.x, f.y, ang, !s.path && s.speed < 0 && !s.spin, p, s.alpha ?? 1, s.tint ?? "a", s.glowTint ?? "b");
    }
  }

  function drawMotes(p: Palette) {
    const am = WORLD.ambient;
    const color = slotColor(p, am.slot);
    for (const m of motes) {
      const c = Math.floor(m.x / cw), r = Math.floor(m.y / chh);
      if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
      const mm = maskAt(c, r);
      if (mm <= 0.04) continue;
      stamp(ctx!, color, am.glyph, c, r, 0.5 * mm);
    }
  }

  function drawStreaks(p: Palette) {
    const spec = WORLD.streaks;
    if (!spec) return;
    const color = slotColor(p, spec.slot);
    for (const st of streaks) {
      for (let t = 0; t < spec.len; t++) {
        const c = Math.floor((st.x - (st.vx / 60) * t * 0.5) / cw);
        const r = Math.floor((st.y - (st.vy / 60) * t * 0.5) / chh);
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        const m = maskAt(c, r);
        if (m <= 0.04) continue;
        stamp(ctx!, color, t === 0 ? 11 : t < 3 ? 8 : t < 6 ? 5 : 0, c, r, (1 - t / spec.len) * Math.min(1, st.life * 1.6) * m);
      }
    }
  }

  function drawComet(p: Palette) {
    const spec = WORLD.comet;
    if (!spec || !comet) return;
    const tailColor = slotColor(p, spec.tailSlot);
    const n = comet.trail.length;
    for (let i = 0; i < n; i++) {
      const u = i / n; // 0 oldest, 1 newest
      const pt = comet.trail[i];
      // the tail widens and thins as it falls behind
      const spread = (1 - u) * 3.2;
      for (let k = -Math.round(spread); k <= Math.round(spread); k++) {
        const c = Math.floor(pt.x / cw);
        const r = Math.floor(pt.y / chh) + k;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        const m = maskAt(c, r);
        if (m <= 0.04) continue;
        const edge = 1 - Math.abs(k) / (spread + 0.8);
        stamp(ctx!, tailColor, u > 0.85 ? 9 : u > 0.6 ? 5 : u > 0.3 ? 2 : 0, c, r, u * edge * 0.75 * m);
      }
    }
    const head = comet.trail[n - 1];
    if (head) drawSprite(COMET, head.x, head.y, 0, false, p, 1, spec.slot, spec.slot);
  }

  /** Faint lines joining the stars nearest the cursor. */
  function drawConstellations(p: Palette) {
    if (px < -1000 || starList.length === 0) return;
    const nearOff = WORLD.layers[WORLD.layers.length - 1].depth;
    const ox = parX * nearOff, oy = parY * nearOff;
    const R = 190;
    const near: { x: number; y: number; d: number }[] = [];
    for (const s of starList) {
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
        const x = A.x + ((B.x - A.x) * k) / steps;
        const y = A.y + ((B.y - A.y) * k) / steps;
        const c = Math.floor(x / cw), r = Math.floor(y / chh);
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        const m = maskAt(c, r);
        if (m <= 0.04) continue;
        stamp(ctx!, p.c, 0, c, r, fade * m);
      }
    }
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
      bakeLayers();
    }
  }

  function frame(dt: number) {
    const g = ctx!;
    if (dt > 0) {
      clock += dt;
      stepFlyers(dt);
      stepMotes(dt);
      stepStreaks(dt);
      stepComet(dt);
      // the parallax eases toward the cursor, and back to centre when it leaves
      const tx = px < -1000 ? 0 : -(px / W - 0.5) * 2;
      const ty = py < -1000 ? 0 : -(py / H - 0.5) * 2;
      parX += (tx - parX) * Math.min(1, (dt / 1000) * 2.6);
      parY += (ty - parY) * Math.min(1, (dt / 1000) * 2.6);
    }

    const p = pal();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    g.fillStyle = p.bg;
    g.fillRect(0, 0, W, H);

    // ink on paper in light, light in the dark in dark
    g.globalCompositeOperation = theme === "dark" ? "lighter" : "multiply";

    for (let i = 0; i < layers.length; i++) {
      const depth = WORLD.layers[i].depth;
      g.globalAlpha = 1;
      g.drawImage(
        layers[i],
        -padC * cw + parX * depth,
        -padR * chh + parY * depth * 0.6,
        (cols + padC * 2) * cw,
        (rows + padR * 2) * chh,
      );
    }

    drawConstellations(p);
    drawMotes(p);
    drawStreaks(p);
    drawComet(p);
    drawFlyers(p);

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
    padC = Math.ceil(30 / cw) + 1;
    padR = Math.ceil(30 / chh) + 1;
    fontStack = getComputedStyle(canvas).fontFamily || fontStack;
    atlas.clear();
    measureAvoid();
    bakeLayers();
    spawn();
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
    bakeLayers();
    opts.onWorld(pal(), theme);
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
      bakeLayers();
      frame(0);
    });
  }

  resize();
  opts.onWorld(pal(), theme);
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
