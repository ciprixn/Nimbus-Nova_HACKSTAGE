"use client";
import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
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
          <b>REGĂSIT</b>
          <i />
          <span>STEREO · 33⅓</span>
        </div>
      </div>
      <div className="sleeve">
        <div className="print-top">
          <span>Regăsit</span>
          <span>
            STEREO
            <br />
            RG—0{id}
          </span>
        </div>
        <svg
          className="print"
          viewBox="0 0 400 400"
          fill="none"
          stroke="currentColor"
        >
          {Array.from({ length: slide === 0 ? 62 : 46 }, (_, i) =>
            slide === 0 ? (
              <ellipse
                key={i}
                cx={200 + 42 * Math.cos(i * 0.10134)}
                cy={200 + 42 * Math.sin(i * 0.10134)}
                rx="139"
                ry="54"
                strokeWidth="2.1"
                transform={`rotate(${i * 2.9} 200 200)`}
              />
            ) : slide === 1 ? (
              <path
                key={i}
                d={`M-40 ${30 + 6 * i} Q${i * 6} ${460 - i * 9} 205 195 T445 ${40 + 6 * i}`}
                strokeWidth="3"
              />
            ) : (
              <rect
                key={i}
                x={29 + i * 2.6}
                y={29 + i * 2.6}
                width={342 - i * 5.2}
                height={342 - i * 5.2}
                rx="32"
                transform={`rotate(${i * 2} 200 200)`}
                strokeWidth="2.3"
              />
            ),
          )}
        </svg>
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
  return (
    <figure className="album-gallery">
      <RecordArt slide={n} />
      <figcaption>
        <div>
          <button
            aria-label="Coperta anterioară"
            onClick={() => set((n + 2) % 3)}
          >
            <ArrowLeft size={17} />
          </button>
          <button
            aria-label="Coperta următoare"
            onClick={() => set((n + 1) % 3)}
          >
            <ArrowRight size={17} />
          </button>
        </div>
        <span aria-live="polite">
          0{n + 1} / 03 &nbsp; · &nbsp; {albums[n][0]} — exemplu
        </span>
      </figcaption>
    </figure>
  );
}
