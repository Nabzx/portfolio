"use client";

import { useEffect, useRef } from "react";
import { startEngine } from "@/lib/engine";
import type { Palette } from "@/lib/worlds";

/** The canvas, the grid and the grain. Nothing here is interactive. */
export default function Stage() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;

    const root = document.documentElement;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      document.head.appendChild(meta);
    }

    const onWorld = (palette: Palette) => {
      root.style.setProperty("--w-bg", palette.bg);
      root.style.setProperty("--w-ink", palette.ink);
      root.style.setProperty("--w-muted", palette.muted);
      root.style.setProperty("--w-grid", palette.grid);
      root.style.setProperty("--w-name", palette.a);
      if (meta) meta.content = palette.bg;
      // only transition after the first paint, so the page doesn't fade in from a default
      requestAnimationFrame(() => root.setAttribute("data-ready", ""));
    };

    const engine = startEngine(canvas, { avoid: "[data-avoid]", onWorld });
    return () => engine.destroy();
  }, []);

  return (
    <>
      <canvas ref={ref} className="stage" aria-hidden="true" />
      <div className="grid" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />
    </>
  );
}
