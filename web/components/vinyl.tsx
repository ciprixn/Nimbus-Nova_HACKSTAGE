import { useId } from "react";

/** Decorative record. The label text is the product's own promise, nothing else.
 *  Three layers: the outer one turns with the scroll, the middle one can be spun by hand, the SVG spins on its own. */
export function Vinyl({ className = "" }: { className?: string }) {
  const ring = useId();
  return (
    <div aria-hidden className={`vinyl ${className}`}>
      <div data-vinyl-scroll className="h-full w-full">
        <div data-vinyl className="h-full w-full rounded-full">
        <svg viewBox="0 0 200 200" className="vinyl-spin h-full w-full">
          <circle cx="100" cy="100" r="99" fill="var(--vinyl)" stroke="var(--vinyl-groove)" strokeWidth="0.8" />
          {[92, 87, 82, 77, 72, 67, 62, 57, 52, 47].map((r) => (
            <circle key={r} cx="100" cy="100" r={r} fill="none" stroke="var(--vinyl-groove)" strokeWidth="0.5" />
          ))}
          <path d="M100 100 L100 1 A99 99 0 0 1 170 30 Z" fill="var(--vinyl-sheen)" />
          <path d="M100 100 L100 199 A99 99 0 0 1 30 170 Z" fill="var(--vinyl-sheen)" />
          <circle cx="100" cy="100" r="40" fill="var(--p1)" />
          <defs>
            <path id={ring} d="M100 100 m-30 0 a30 30 0 1 1 60 0 a30 30 0 1 1 -60 0" />
          </defs>
          <text fontSize="7.4" fontWeight="600" fill="var(--on-p1)" style={{ fontFamily: "var(--ff-display)" }}>
            <textPath href={`#${ring}`} textLength="184" lengthAdjust="spacing">Repertus · confirmat de un om · Repertus · </textPath>
          </text>
          <circle cx="100" cy="100" r="15" fill="var(--p3)" />
          <circle cx="100" cy="100" r="3.2" fill="var(--vinyl)" />
        </svg>
        </div>
      </div>
    </div>
  );
}
