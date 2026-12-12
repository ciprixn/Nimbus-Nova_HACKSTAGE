"use client";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { motionOn } from "@/lib/motion-pref";

gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP);

/**
 * Scroll motion for the landing page only (the app screens are work tools and stay still):
 * Lenis smooths the scroll, GSAP ScrollTrigger drives everything tied to it.
 * Nothing here runs when motion is off (lib/motion-pref.ts); the page is complete without it.
 *
 * Hooks in the markup: [data-split] headings, [data-marquee], [data-vinyl],
 * [data-stack-card], [data-parallax], [data-stamp].
 */
export function LandingMotion() {
  useGSAP(() => {
    if (!motionOn()) return;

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
            duration: 0.95,
            ease: "power4.out",
            stagger: 0.09,
            scrollTrigger: { trigger: el, start: "top 86%", once: true },
          }),
      }),
    );

    // Poster band: the two rows run in opposite directions and speed up with the scroll.
    gsap.utils.toArray<HTMLElement>("[data-marquee]").forEach((el) => {
      const forward = el.dataset.marquee !== "-1";
      const third = -100 / 3;
      const loop = gsap.fromTo(el, { xPercent: forward ? 0 : third }, { xPercent: forward ? third : 0, duration: 32, ease: "none", repeat: -1 });
      ScrollTrigger.create({
        trigger: el,
        start: "top bottom",
        end: "bottom top",
        onUpdate: (self) => {
          const boost = Math.min(7, Math.abs(self.getVelocity()) / 220);
          gsap.to(loop, { timeScale: 1 + boost, duration: 0.2, overwrite: true, onComplete: () => { gsap.to(loop, { timeScale: 1, duration: 0.9 }); } });
        },
      });
    });

    // The records turn further as the page scrolls past them, on top of their own slow spin.
    gsap.utils.toArray<HTMLElement>("[data-vinyl]").forEach((el) => {
      gsap.to(el, { rotate: 300, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: 0.6 } });
    });

    // Step cards: as the next card slides over, the one underneath steps back.
    const cards = gsap.utils.toArray<HTMLElement>("[data-stack-card]");
    cards.forEach((card, i) => {
      const next = cards[i + 1];
      if (!next) return;
      gsap.to(card, {
        scale: 0.93 + i * 0.012,
        ease: "none",
        scrollTrigger: { trigger: next, start: "top bottom", end: "top 20%", scrub: true },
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

    return () => {
      splits.forEach((sp) => sp.revert());
      gsap.ticker.remove(raf);
      lenis.destroy();
    };
  });
  return null;
}
