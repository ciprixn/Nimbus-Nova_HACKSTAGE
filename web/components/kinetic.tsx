"use client";
import { useEffect, useRef, type CSSProperties } from "react";
import { motionOn } from "@/lib/motion-pref";

export function Equalizer({ count = 7 }: { count?: number }) {
  return (
    <span aria-hidden className="levels">
      {Array.from({ length: count }, (_, i) => (
        <i
          key={i}
          style={
            {
              "--i": i,
              "--amp": (3 + ((i * 19 + 3) % 8)) / 10,
              "--beat": 620 + ((i * 137) % 540) + "ms",
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}

// Each point lies on a rotating tube swept around a twisted loop.
// Orthogonal local axes keep the cross-sections circular as the loop bends.
export function Wire({ variant }: { variant: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext("2d");
    if (!ctx) return;
    const tau = 2 * Math.PI,
      C = Math.cos,
      S = Math.sin;
    const rings = variant === 1 ? 52 : 68;
    const lut = Array.from({ length: 65 }, (_, j) => [
      C((j * tau) / 64),
      S((j * tau) / 64),
    ]);
    function draw(t: number) {
      if (!ctx) return;
      const size = canvas.width;
      ctx.setTransform(size / 440, 0, 0, size / 440, size / 2, size / 2);
      ctx.clearRect(-220, -220, 440, 440);
      ctx.lineWidth = 1.85;
      ctx.strokeStyle = getComputedStyle(canvas).color;
      const pitch = 0.88 + 0.35 * S(t * 0.69),
        yaw = t * 0.27;
      const cp = C(pitch),
        sp = S(pitch),
        cy = C(yaw),
        sy = S(yaw);
      const twist = variant === 2 ? 4 : variant === 1 ? 2 : 3;
      for (let i = 0; i < rings; i++) {
        const a = (tau * i) / rings,
          b = twist * a + t * 0.43;
        const radius = 111 + 17 * C(b),
          z = 48 * S(b),
          dr = -17 * twist * S(b),
          dz = 48 * twist * C(b);
        const dx = dr * C(a) - radius * S(a),
          dy = dr * S(a) + radius * C(a);
        const l = Math.hypot(dx, dy),
          m = Math.hypot(l, dz),
          nx = dy / l,
          ny = -dx / l;
        const tube =
          variant === 1
            ? 50 + 21 * S(3 * a - t)
            : variant === 2
              ? 42 + 15 * S(4 * a + t)
              : 56 + 8 * C(2 * a + t);
        ctx.beginPath();
        for (const [u, v] of lut) {
          const x = radius * C(a) + tube * (u * nx - (v * ny * dz) / m);
          const y = radius * S(a) + tube * (u * ny + (v * nx * dz) / m);
          const h = z - (tube * v * l) / m;
          const yy = y * cp - h * sp;
          const f = 840 / (840 - y * sp - h * cp);
          ctx.lineTo((x * cy - yy * sy) * f, (x * sy + yy * cy) * f);
        }
        ctx.stroke();
      }
    }
    const moving = motionOn();
    let frame = 0,
      last = -100,
      visible = false;
    const tick = (time: number) => {
      if (time - last > 32) {
        draw(time * 0.001);
        last = time;
      }
      frame = requestAnimationFrame(tick);
    };
    const resize = new ResizeObserver(() => {
      canvas.width = canvas.height = Math.min(
        1050,
        Math.round(canvas.clientWidth * Math.max(1.5, devicePixelRatio)),
      );
      draw(moving ? performance.now() * 0.001 : 0);
    });
    const observer = new IntersectionObserver(([entry]) => {
      if (visible === entry.isIntersecting) return;
      visible = entry.isIntersecting;
      cancelAnimationFrame(frame);
      if (visible && moving) frame = requestAnimationFrame(tick);
    });
    resize.observe(canvas);
    observer.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      observer.disconnect();
    };
  }, [variant]);
  return <canvas aria-hidden ref={ref} className="wire" />;
}

export function Groove() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!,
      ctx = el.getContext("2d");
    if (!ctx) return;
    let frame = 0,
      last = -100,
      mouse = -1,
      energy = 0,
      visible = false;
    const moving = motionOn();
    const draw = (time: number) => {
      const w = el.width,
        h = el.height;
      ctx.clearRect(0, 0, w, h);
      const ink = getComputedStyle(el).color;
      const n = Math.max(100, Math.round(w / 8));
      for (let i = 0; i < n; i++) {
        const x = i / n;
        const phase = 2 * Math.PI * x;
        const v =
          Math.sin(phase * 3 - time * 2) +
          Math.sin(phase * 8 + time * 0.9) * 0.54 +
          Math.cos(phase * 16 - time * 1.6) * 0.23;
        const lift = energy * Math.exp(-Math.pow((x - mouse) * 11, 2));
        const amp = Math.min(0.48, 0.04 + Math.abs(v) * 0.15 + lift * 0.22);
        const mid = 0.5 + Math.sin(phase * 2 + time) * 0.085 * (1 - lift);
        ctx.fillStyle = lift > 0.34 ? "#ffb85b" : ink;
        ctx.fillRect(x * w, (mid - amp) * h, (w / n) * 0.54, 2 * amp * h);
      }
    };
    const tick = (t: number) => {
      if (t - last > 32) {
        draw(t / 1000);
        last = t;
      }
      frame = requestAnimationFrame(tick);
    };
    const move = (e: PointerEvent) => {
      mouse = e.offsetX / el.clientWidth;
      energy = 1;
    };
    const leave = () => {
      energy = 0;
    };
    const ro = new ResizeObserver(() => {
      el.width = el.clientWidth * 2;
      el.height = el.clientHeight * 2;
      draw(0);
    });
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting === visible) return;
      visible = e.isIntersecting;
      cancelAnimationFrame(frame);
      if (visible && moving) frame = requestAnimationFrame(tick);
    });
    ro.observe(el);
    io.observe(el);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, []);
  return <canvas ref={ref} aria-hidden className="groove" />;
}

export function LandingEffects() {
  useEffect(() => {
    if (!motionOn()) return;
    const root = document.querySelector<HTMLElement>(".studio")!;
    const nodes = root.querySelectorAll<HTMLElement>(
      ".section-intro,.steps-grid article,.proof .wrap>div,.audience>a,.faq>div",
    );
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) {
            const el = entry.target as HTMLElement;
            el.classList.add("on-stage");
            observer.unobserve(el);
          }
      },
      { threshold: 0.08 },
    );
    nodes.forEach((el) => {
      el.classList.add("off-stage");
      observer.observe(el);
    });
    let frame = 0;
    const move = () => {
      frame = 0;
      root.style.setProperty(
        "--travel",
        String(Math.min(1, Math.max(0, scrollY / innerHeight))),
      );
    };
    const scroll = () => {
      if (!frame) frame = requestAnimationFrame(move);
    };
    window.addEventListener("scroll", scroll, { passive: true });
    move();
    return () => {
      observer.disconnect();
      nodes.forEach((el) => el.classList.remove("off-stage", "on-stage"));
      window.removeEventListener("scroll", scroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}
