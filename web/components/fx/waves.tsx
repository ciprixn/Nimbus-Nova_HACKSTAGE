"use client";
import { useEffect, useRef } from "react";
import { motionOn } from "@/lib/motion-pref";

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
/** Smooth 2D value noise, 0..1. */
function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/**
 * Decorative field of sound waves, drawn on a canvas: stacked ridgelines that drift on their own
 * and rise under the pointer. Each line stands for a row in a list; a few are picked out in colour.
 * Colours come from the palette variables, so it follows palette and theme changes.
 * With motion off it draws one still frame.
 */
export function Waves({ className = "", center = 0.62 }: { className?: string; center?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const css = getComputedStyle(canvas);
    const animate = motionOn();
    let w = 0, h = 0, raf = 0, t = 0, visible = true;
    let px = -1, pk = 0, target = 0;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!animate) draw();
    };

    const draw = () => {
      const bg = css.getPropertyValue("--surface").trim() || "#000";
      const fg = css.getPropertyValue("--fg").trim() || "#fff";
      const c1 = css.getPropertyValue("--p1").trim() || fg;
      const c3 = css.getPropertyValue("--p3").trim() || fg;
      ctx.clearRect(0, 0, w, h);
      const n = Math.max(12, Math.min(30, Math.round(h / 14)));
      const top = h * 0.34, gap = (h - top) / n, amp = h * 0.36;
      const cx = w * (w < 700 ? 0.5 : center), spread = w * (w < 700 ? 0.36 : 0.26);
      const step = w < 700 ? 5 : 6;
      pk += (target - pk) * 0.06;
      ctx.lineJoin = "round";
      for (let i = 0; i < n; i++) {
        const base = top + (i + 1) * gap;
        const ys: number[] = [];
        for (let x = 0; x <= w + step; x += step) {
          const env = Math.exp(-(((x - cx) / spread) ** 2));
          const a = noise(x * 0.011 + i * 1.7, i * 0.42 + t);
          const b = noise(x * 0.035, i * 0.9 - t * 1.3);
          const v = a * a * 0.85 + b * 0.15;
          const bump = px >= 0 ? Math.exp(-(((x - px) / (w * 0.07)) ** 2)) * pk : 0;
          ys.push(base - (env * 0.92 + 0.06) * v * amp - bump * amp * 0.5 * (0.4 + 0.6 * b));
        }
        // Fill below the line with the background, so nearer lines hide the ones behind them.
        ctx.beginPath();
        ctx.moveTo(0, ys[0]);
        ys.forEach((y, k) => ctx.lineTo(k * step, y));
        ctx.lineTo(w + step, h + 2);
        ctx.lineTo(0, h + 2);
        ctx.closePath();
        ctx.globalAlpha = 1;
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, ys[0]);
        ys.forEach((y, k) => ctx.lineTo(k * step, y));
        const pick = i % 6 === 2 ? c1 : i % 6 === 5 ? c3 : null;
        ctx.strokeStyle = pick ?? fg;
        ctx.globalAlpha = pick ? 0.95 : 0.26;
        ctx.lineWidth = pick ? 1.8 : 1.1;
        ctx.stroke();
      }
    };

    const frame = () => {
      raf = 0;
      if (!visible) return;
      t += 0.0045;
      draw();
      raf = requestAnimationFrame(frame);
    };
    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      px = e.clientX - r.left;
      target = e.clientY > r.top - r.height && e.clientY < r.bottom + 40 ? 1 : 0;
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();
    if (!animate) return () => ro.disconnect();

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) raf = requestAnimationFrame(frame);
    });
    io.observe(canvas);
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, [center]);
  return <canvas ref={ref} aria-hidden className={`waves pointer-events-none ${className}`} />;
}
