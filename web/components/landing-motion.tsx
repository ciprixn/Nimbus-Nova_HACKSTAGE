"use client";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import Lenis from "lenis";
import "lenis/dist/lenis.css";

gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP);

/** In development only, `localStorage["force-motion"] = "1"` runs the motion on a machine set to reduce it, for checking. */
function motionQuery() {
  const forced = process.env.NODE_ENV !== "production" && window.localStorage.getItem("force-motion");
  return forced ? "all" : "(prefers-reduced-motion: no-preference)";
}

/**
 * Scroll motion for the landing page only (the app screens are work tools and stay still):
 * Lenis smooths the scroll, GSAP ScrollTrigger drives everything tied to it.
 * Nothing here runs when the visitor prefers reduced motion; the page is complete without it.
 *
 * Hooks in the markup: [data-split] headings, [data-steps] + [data-steps-line],
 * [data-parallax], [data-stamp].
 */
export function LandingMotion() {
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(motionQuery(), () => {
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

      // The four steps: an accent line fills alongside the list as you read down it.
      gsap.utils.toArray<HTMLElement>("[data-steps]").forEach((list) => {
        const line = list.querySelector("[data-steps-line]");
        if (!line) return;
        gsap.fromTo(line, { scaleY: 0 }, {
          scaleY: 1,
          ease: "none",
          scrollTrigger: { trigger: list, start: "top 72%", end: "bottom 58%", scrub: true },
        });
      });

      // The hero ledger drifts slightly slower than the text beside it.
      gsap.utils.toArray<HTMLElement>("[data-parallax]").forEach((el) => {
        gsap.to(el, {
          yPercent: -7,
          ease: "none",
          scrollTrigger: { trigger: el, start: "top 20%", end: "bottom top", scrub: true },
        });
      });

      // The closing stamp lands like a stamp: fast in, then it sits.
      gsap.utils.toArray<HTMLElement>("[data-stamp]").forEach((el) => {
        gsap.from(el, {
          scale: 2.1,
          rotate: -18,
          opacity: 0,
          duration: 0.38,
          ease: "power4.in",
          scrollTrigger: { trigger: el, start: "top 82%", once: true },
        });
      });

      return () => {
        splits.forEach((s) => s.revert());
        gsap.ticker.remove(raf);
        lenis.destroy();
      };
    });
  });
  return null;
}
