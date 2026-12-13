/**
 * Figure rendering.
 *
 * Hand-drawn ASCII cannot model a human body — it comes out as slabs. So the
 * figures here are built from solid primitives (capsules for limbs, balls for
 * heads, ellipses for cloth), lit with a proper surface normal and a lambert
 * term, and only then mapped to glyphs by brightness.
 *
 * That is chiaroscuro: the form comes from the light, which is how these
 * paintings read in the first place.
 */

export type Prim =
  | { k: "cap"; x1: number; y1: number; r1: number; x2: number; y2: number; r2: number }
  | { k: "ball"; x: number; y: number; r: number }
  | { k: "ell"; x: number; y: number; rx: number; ry: number; rot: number };

/** Positions are fractions of the frame; radii are fractions of its height. */
export type FigureOpts = {
  light?: [number, number, number];
  ambient?: number;
  gamma?: number;
  rim?: number;
};

type Hit = { d: number; nx: number; ny: number } | null;

function hitCapsule(px: number, py: number, p: Extract<Prim, { k: "cap" }>, W: number, H: number): Hit {
  const ax = p.x1 * W, ay = p.y1 * H;
  const bx = p.x2 * W, by = p.y2 * H;
  const abx = bx - ax, aby = by - ay;
  const len2 = abx * abx + aby * aby || 1;
  let t = ((px - ax) * abx + (py - ay) * aby) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = ax + abx * t, cy = ay + aby * t;
  const r = (p.r1 + (p.r2 - p.r1) * t) * H;
  const dx = px - cx, dy = py - cy;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist > r) return null;
  return { d: dist / r, nx: dist > 0.001 ? dx / dist : 0, ny: dist > 0.001 ? dy / dist : -1 };
}

function hitBall(px: number, py: number, p: Extract<Prim, { k: "ball" }>, W: number, H: number): Hit {
  const cx = p.x * W, cy = p.y * H, r = p.r * H;
  const dx = px - cx, dy = py - cy;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist > r) return null;
  return { d: dist / r, nx: dist > 0.001 ? dx / dist : 0, ny: dist > 0.001 ? dy / dist : -1 };
}

function hitEllipse(px: number, py: number, p: Extract<Prim, { k: "ell" }>, W: number, H: number): Hit {
  const cx = p.x * W, cy = p.y * H;
  const cos = Math.cos(p.rot), sin = Math.sin(p.rot);
  const dx = px - cx, dy = py - cy;
  const u = (dx * cos + dy * sin) / (p.rx * H);
  const v = (-dx * sin + dy * cos) / (p.ry * H);
  const dist = Math.sqrt(u * u + v * v);
  if (dist > 1) return null;
  // normal in the ellipse's own frame, rotated back into the frame
  const nu = dist > 0.001 ? u / dist : 0;
  const nv = dist > 0.001 ? v / dist : -1;
  return { d: dist, nx: nu * cos - nv * sin, ny: nu * sin + nv * cos };
}

/**
 * Shade one point against a set of primitives.
 * Returns brightness 0..1, or -1 if the point is outside every one of them.
 */
export function shadeAt(px: number, py: number, prims: Prim[], W: number, H: number, o: FigureOpts = {}): number {
  const light = o.light ?? [-0.55, -0.62, 0.56];
  const ambient = o.ambient ?? 0.14;
  const gamma = o.gamma ?? 0.85;
  const rimAmt = o.rim ?? 0.34;

  let best: Hit = null;
  for (const p of prims) {
    const h = p.k === "cap" ? hitCapsule(px, py, p, W, H) : p.k === "ball" ? hitBall(px, py, p, W, H) : hitEllipse(px, py, p, W, H);
    // the nearest axis wins, so overlapping limbs join smoothly
    if (h && (!best || h.d < best.d)) best = h;
  }
  if (!best) return -1;

  // lift the 2D normal onto a hemisphere, so limbs read as round
  const nz = Math.sqrt(Math.max(0, 1 - best.d * best.d));
  const ll = Math.hypot(light[0], light[1], light[2]) || 1;
  const lx = light[0] / ll, ly = light[1] / ll, lz = light[2] / ll;
  const lambert = Math.max(0, best.nx * best.d * lx + best.ny * best.d * ly + nz * lz);

  // a little light wrapping the far edge, which is what stops it looking flat
  const rim = Math.pow(best.d, 3.2) * rimAmt;

  return Math.min(1, Math.pow(lambert, gamma) * (1 - ambient) + ambient + rim);
}
