"use client";

import { useEffect, useRef } from "react";
import * as S from "@/lib/sprites";
import { ALPHABET, type Sprite } from "@/lib/sprites";

const ENTRIES = Object.entries(S).filter(
  ([, v]) => v && typeof v === "object" && "g" in (v as object),
) as [string, Sprite][];

/** Debug route: every sprite at working size and at 3x, so the art can be judged. */
export default function SpritePreview() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const dpr = 2;
    const W = 1240;
    const H = ENTRIES.reduce((n, [, sp]) => n + Math.max(sp.h * 27, 40) + 34, 40);
    cv.width = W * dpr;
    cv.height = H * dpr;
    cv.style.width = W + "px";
    cv.style.height = H + "px";
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#06080f";
    ctx.fillRect(0, 0, W, H);

    let y = 26;
    for (const [name, sp] of ENTRIES) {
      ctx.fillStyle = "#7f8aa8";
      ctx.font = "11px ui-monospace, monospace";
      ctx.textAlign = "left";
      ctx.fillText(`${name}  ${sp.w}x${sp.h}`, 16, y);

      for (const [scale, ox] of [
        [1, 16],
        [3, 330],
      ] as const) {
        const cw = 6 * scale;
        const ch = 9 * scale;
        ctx.font = `500 ${Math.max(8, ch - 1)}px ui-monospace, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (let r = 0; r < sp.h; r++) {
          for (let c = 0; c < sp.w; c++) {
            const i = r * sp.w + c;
            const gi = sp.g[i];
            if (gi < 0) continue;
            ctx.fillStyle = sp.s[i] === 2 ? "#ff8a4a" : sp.s[i] === 3 ? "#6d7b96" : "#ece7db";
            ctx.globalAlpha = sp.a[i];
            ctx.fillText(ALPHABET[gi], ox + c * cw + cw / 2, y + 14 + r * ch + ch / 2);
          }
        }
        ctx.globalAlpha = 1;
      }
      y += Math.max(sp.h * 27, 40) + 34;
    }
  }, []);

  return <canvas ref={ref} style={{ display: "block", margin: "0 auto" }} />;
}
