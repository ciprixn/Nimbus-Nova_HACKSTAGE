"use client";
import { Wire, Equalizer } from "./kinetic";
import { motionOn } from "@/lib/motion-pref";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
const albums = [
  ["Ecou", "Alina Marin", "01"],
  ["În trecere", "Dorian Luca", "02"],
  ["Arcade", "Mara Stan", "03"],
];
export function RecordArt({ slide = 0 }: { slide?: number }) {
  const [title, artist, id] = albums[slide];
  return (
    <div aria-hidden className={"record-art cover-" + slide}>
      <div className="lp">
        <div className="record-label">
          <b>Repertus</b>
          <i />
          <span>Stereo · 33⅓</span>
        </div>
      </div>
      <div className="sleeve">
        <div className="print-top">
          <span>Repertus</span>
          <span>
            Stereo
            <br />
            Vol. {id}
          </span>
        </div>
        <Wire variant={slide} />
        <div className="reflection" />
        <div className="print-bottom">
          <strong>{title}</strong>
          <span>{artist}</span>
        </div>
      </div>
    </div>
  );
}
export function Gallery() {
  const [n, set] = useState(0);
  const [paused, pause] = useState(false);
  const [animated, animate] = useState(false);
  const start = useRef<number | null>(null);
  useEffect(() => {
    if (!motionOn()) return;
    const raf = requestAnimationFrame(() => animate(true));
    if (paused) return () => cancelAnimationFrame(raf);
    const timer = setInterval(() => {
      if (!document.hidden) set((i) => (i + 1) % 3);
    }, 9000);
    return () => {
      clearInterval(timer);
      cancelAnimationFrame(raf);
    };
  }, [paused, n]);
  function move(direction: number) {
    set((i) => (i + direction + 3) % 3);
  }
  return (
    <figure className="album-gallery">
      <div
        className="tilt-box"
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse" || !motionOn()) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const x = (e.clientX - rect.left) / rect.width - 0.5,
            y = (e.clientY - rect.top) / rect.height - 0.5;
          e.currentTarget.style.setProperty("--rx", -y * 24 + "deg");
          e.currentTarget.style.setProperty("--ry", x * 28 + "deg");
          e.currentTarget.style.setProperty("--shine", 50 + x * 92 + "%");
        }}
        onPointerLeave={(e) => {
          e.currentTarget.removeAttribute("style");
        }}
        onPointerDown={(e) => {
          start.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerUp={(e) => {
          if (start.current !== null) {
            const dx = e.clientX - start.current;
            if (Math.abs(dx) > 40) move(dx > 0 ? -1 : 1);
          }
          start.current = null;
        }}
        onPointerCancel={() => {
          start.current = null;
        }}
      >
        <div className="record-flight">
          <div className="record-stage" key={n}>
            <RecordArt slide={n} />
          </div>
        </div>
      </div>
      <figcaption>
        <div>
          <button aria-label="Coperta anterioară" onClick={() => move(-1)}>
            <ArrowLeft size={17} />
          </button>
          {animated && (
            <button
              aria-label={
                paused
                  ? "Reia schimbarea copertelor"
                  : "Oprește schimbarea copertelor"
              }
              onClick={() => pause(!paused)}
            >
              {paused ? <Play size={14} /> : <Pause size={14} />}
            </button>
          )}
          <button aria-label="Coperta următoare" onClick={() => move(1)}>
            <ArrowRight size={17} />
          </button>
        </div>
        <span className="now-cover" key={n}>
          <Equalizer count={5} /> 0{n + 1} / 03 · {albums[n][0]} — exemplu
        </span>
      </figcaption>
    </figure>
  );
}
