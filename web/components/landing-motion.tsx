"use client";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Draggable } from "gsap/Draggable";
import { InertiaPlugin } from "gsap/InertiaPlugin";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { motionOn } from "@/lib/motion-pref";

gsap.registerPlugin(ScrollTrigger, SplitText, Draggable, InertiaPlugin, ScrambleTextPlugin, useGSAP);

/**
 * Motion for the landing page only (the app screens are work tools and stay still).
 * Lenis smooths the scroll, GSAP drives everything else. Nothing here runs when motion is off
 * (lib/motion-pref.ts); the page is complete without it.
 *
 * Hooks in the markup:
 *   [data-split]       headings, revealed line by line
 *   [data-scramble]    a word that decodes itself out of random letters
 *   [data-marquee]     poster band rows
 *   [data-vinyl-scroll] / [data-vinyl]  record: turns with the scroll / can be spun by hand
 *   [data-stack-card]  step cards
 *   [data-iris]        a section that opens from a circle
 *   [data-parallax], [data-stamp]
 *   pointer only: [data-cursor], [data-magnetic], [data-tilt], [data-grab-hint]
 */
export function LandingMotion() {
  useGSAP(() => {
    if (!motionOn()) return;
    const undo: (() => void)[] = [];
    const on = <E extends Event>(target: EventTarget, type: string, fn: (e: E) => void, opts?: AddEventListenerOptions) => {
      target.addEventListener(type, fn as EventListener, opts);
      undo.push(() => target.removeEventListener(type, fn as EventListener, opts));
    };

    const lenis = new Lenis({ lerp: 0.12, anchors: { offset: -56 } });
    lenis.on("scroll", ScrollTrigger.update);
    const raf = (t: number) => lenis.raf(t * 1000);
    gsap.ticker.add(raf);
    gsap.ticker.lagSmoothing(0);

    // Section headings: each line rises from behind its own baseline.
    const splits = gsap.utils.toArray<HTMLElement>("[data-split]").map((el) =>
      SplitText.create(el, {
        type: "lines",
        mask: "lines",
        autoSplit: true,
        linesClass: "split-line",
        onSplit: (self) =>
          gsap.from(self.lines, {
            yPercent: 115,
            rotate: 4,
            transformOrigin: "0% 100%",
            duration: 1,
            ease: "power4.out",
            stagger: 0.09,
            scrollTrigger: { trigger: el, start: "top 86%", once: true },
          }),
      }),
    );

    // The key word decodes itself: unidentified letters settle into the real word. Replays on hover.
    gsap.utils.toArray<HTMLElement>("[data-scramble]").forEach((el) => {
      const text = el.textContent ?? "";
      let busy = false;
      const run = (delay = 0) => {
        if (busy) return;
        busy = true;
        gsap.to(el, {
          delay,
          duration: 1.15,
          ease: "none",
          scrambleText: { text, chars: "abcdefghijklmnopqrstuvwxyz", speed: 0.55, revealDelay: 0.25 },
          onStart: () => { el.style.width = `${el.offsetWidth}px`; },
          onComplete: () => { el.style.width = ""; busy = false; },
        });
      };
      run(2);
      on(el, "pointerenter", () => run());
    });

    // Poster band: the two rows run in opposite directions, speed up and lean with the scroll.
    const loops: gsap.core.Tween[] = [];
    const leans: ((v: number) => void)[] = [];
    gsap.utils.toArray<HTMLElement>("[data-marquee]").forEach((el) => {
      const forward = el.dataset.marquee !== "-1";
      const third = -100 / 3;
      const loop = gsap.fromTo(el, { xPercent: forward ? 0 : third }, { xPercent: forward ? third : 0, duration: 32, ease: "none", repeat: -1 });
      const lean = gsap.quickTo(el, "skewX", { duration: 0.35, ease: "power3" });
      loops.push(loop);
      leans.push(lean);
      ScrollTrigger.create({
        trigger: el,
        start: "top bottom",
        end: "bottom top",
        onUpdate: (self) => {
          const v = self.getVelocity();
          gsap.to(loop, { timeScale: 1 + Math.min(7, Math.abs(v) / 220), duration: 0.2, overwrite: true });
          lean(gsap.utils.clamp(-14, 14, (forward ? -v : v) / 260));
        },
      });
    });
    const settle = () => {
      loops.forEach((loop) => gsap.to(loop, { timeScale: 1, duration: 0.9, overwrite: true }));
      leans.forEach((lean) => lean(0));
    };
    ScrollTrigger.addEventListener("scrollEnd", settle);
    undo.push(() => ScrollTrigger.removeEventListener("scrollEnd", settle));

    // The records turn further as the page scrolls past them, on top of their own slow spin.
    gsap.utils.toArray<HTMLElement>("[data-vinyl-scroll]").forEach((el) => {
      gsap.to(el, { rotate: 300, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: 0.6 } });
    });

    // Step cards: as the next card slides over, the one underneath steps back.
    const cards = gsap.utils.toArray<HTMLElement>("[data-stack-card]");
    cards.forEach((card, i) => {
      const next = cards[i + 1];
      if (!next) return;
      gsap.to(card, { scale: 0.93 + i * 0.012, ease: "none", scrollTrigger: { trigger: next, start: "top bottom", end: "top 20%", scrub: true } });
    });

    // The closing section opens from a circle, like an iris.
    gsap.utils.toArray<HTMLElement>("[data-iris]").forEach((el) => {
      gsap.fromTo(el, { clipPath: "circle(7% at 50% 55%)" }, {
        clipPath: "circle(120% at 50% 55%)",
        ease: "none",
        scrollTrigger: { trigger: el.parentElement ?? el, start: "top 80%", end: "top 12%", scrub: true },
      });
    });

    // The hero ledger drifts slightly slower than the text beside it.
    gsap.utils.toArray<HTMLElement>("[data-parallax]").forEach((el) => {
      gsap.to(el, { yPercent: -7, ease: "none", scrollTrigger: { trigger: el, start: "top 20%", end: "bottom top", scrub: true } });
    });

    // Stamps land like a stamp: fast in, then they sit.
    gsap.utils.toArray<HTMLElement>("[data-stamp]").forEach((el) => {
      gsap.from(el, { scale: 2.1, rotate: -18, opacity: 0, duration: 0.38, ease: "power4.in", scrollTrigger: { trigger: el, start: "top 82%", once: true } });
    });

    // Everything below needs a real pointer.
    const drags: Draggable[] = [];
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      // A dot that follows the pointer and swells over anything you can press or grab.
      const dot = document.querySelector<HTMLElement>("[data-cursor]");
      if (dot) {
        const x = gsap.quickTo(dot, "x", { duration: 0.28, ease: "power3" });
        const y = gsap.quickTo(dot, "y", { duration: 0.28, ease: "power3" });
        let shown = false;
        on<PointerEvent>(window, "pointermove", (e) => {
          x(e.clientX);
          y(e.clientY);
          if (!shown) { shown = true; gsap.to(dot, { opacity: 1, duration: 0.3 }); }
        }, { passive: true });
        on<PointerEvent>(document, "pointerover", (e) => {
          const hit = e.target instanceof Element && e.target.closest("a, button, [data-vinyl]");
          gsap.to(dot, { scale: hit ? 3.4 : 1, duration: 0.3, ease: "power3.out", overwrite: "auto" });
        });
        on(document.documentElement, "pointerleave", () => { shown = false; gsap.to(dot, { opacity: 0, duration: 0.2 }); });
      }

      // Main buttons lean towards the pointer.
      gsap.utils.toArray<HTMLElement>("[data-magnetic]").forEach((el) => {
        const x = gsap.quickTo(el, "x", { duration: 0.45, ease: "power3" });
        const y = gsap.quickTo(el, "y", { duration: 0.45, ease: "power3" });
        on<PointerEvent>(el, "pointermove", (e) => {
          const r = el.getBoundingClientRect();
          x((e.clientX - (r.left + r.width / 2)) * 0.32);
          y((e.clientY - (r.top + r.height / 2)) * 0.42);
        });
        on(el, "pointerleave", () => { x(0); y(0); });
      });

      // Cards tilt in 3D under the pointer.
      gsap.utils.toArray<HTMLElement>("[data-tilt]").forEach((el) => {
        gsap.set(el, { transformPerspective: 1100 });
        const rx = gsap.quickTo(el, "rotationX", { duration: 0.5, ease: "power3" });
        const ry = gsap.quickTo(el, "rotationY", { duration: 0.5, ease: "power3" });
        on<PointerEvent>(el, "pointermove", (e) => {
          const r = el.getBoundingClientRect();
          ry(((e.clientX - r.left) / r.width - 0.5) * 9);
          rx(-((e.clientY - r.top) / r.height - 0.5) * 7);
        });
        on(el, "pointerleave", () => { rx(0); ry(0); });
      });

      // The records can be grabbed and spun, and keep turning when you let go.
      gsap.utils.toArray<HTMLElement>("[data-vinyl]").forEach((el) => {
        el.style.pointerEvents = "auto";
        drags.push(...Draggable.create(el, { type: "rotation", inertia: true, cursor: "grab", activeCursor: "grabbing" }));
      });
      gsap.utils.toArray<HTMLElement>("[data-grab-hint]").forEach((el) => el.classList.replace("hidden", "lg:block"));
    }

    return () => {
      undo.forEach((fn) => fn());
      drags.forEach((d) => d.kill());
      splits.forEach((sp) => sp.revert());
      gsap.ticker.remove(raf);
      lenis.destroy();
    };
  });
  return null;
}
