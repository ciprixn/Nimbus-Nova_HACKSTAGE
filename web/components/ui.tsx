import type { ReactNode } from "react";

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 42 42"
      fill="none"
      stroke="var(--primary)"
      strokeWidth="3.1"
    >
      {Array.from({ length: 8 }, (_, i) => (
        <ellipse
          key={i}
          cx="21"
          cy="21"
          rx="8"
          ry="18.8"
          transform={`rotate(${i * 22.5} 21 21)`}
        />
      ))}
    </svg>
  );
}
export function Brand({ size = 34 }: { size?: number }) {
  return (
    <span translate="no" className="brand">
      <Logo size={size} />
      Repertus
    </span>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`card rounded-xl ${className}`}>{children}</div>;
}

const TONES: Record<string, string> = {
  green: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-rose-50 text-rose-800 ring-rose-200",
  gray: "bg-zinc-100 text-zinc-700 ring-zinc-200",
  blue: "bg-sky-50 text-sky-800 ring-sky-200",
};

export function Chip({
  children,
  tone = "gray",
  title,
}: {
  children: ReactNode;
  tone?: keyof typeof TONES | string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${TONES[tone] ?? TONES.gray}`}
    >
      {children}
    </span>
  );
}

export const statusTone = (s: string) =>
  s === "confirmed"
    ? "green"
    : s === "rejected"
      ? "red"
      : s === "unsure"
        ? "amber"
        : "gray";
export const bandTone = (b: string) => (b === "STRONG" ? "green" : "amber");

export function PageTitle({
  title,
  sub,
  action,
}: {
  title: string;
  sub?: string;
  action?: ReactNode;
}) {
  return (
    <div className="sheet-heading mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 pb-5">
      <div className="min-w-0">
        <h1 className="font-display text-3xl leading-[1.12] text-zinc-900 md:text-5xl">
          {title}
        </h1>
        {sub && (
          <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-zinc-500">
            {sub}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
    >
      {children}
    </div>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
    >
      {children}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-zinc-300 px-4 py-14 text-center text-sm text-zinc-500">
      {children}
    </div>
  );
}

export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-hidden className="space-y-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton h-16" />
      ))}
    </div>
  );
}

/** Filter pill; a real button with pressed state. */
export function Pill({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`btn rounded-full px-3 py-1.5 text-sm font-medium ${on ? "bg-zinc-900 text-white" : "text-zinc-600 ring-1 ring-inset ring-zinc-300 hover:text-zinc-900 hover:ring-zinc-400"}`}
    >
      {children}
    </button>
  );
}

export const btn =
  "btn inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold disabled:pointer-events-none disabled:opacity-50";
export const btnPrimary = `${btn} bg-primary text-on-primary hover:bg-[var(--primary-hover)]`;
export const btnGhost = `${btn} border border-zinc-300 text-zinc-800 hover:border-zinc-400 hover:bg-zinc-100`;
export const btnDanger = `${btn} border border-rose-300 text-rose-700 hover:bg-rose-50`;
export const link =
  "font-medium text-zinc-900 underline decoration-primary decoration-2 underline-offset-4 hover:text-primary";
export const input =
  "w-full min-h-10 rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 hover:border-zinc-400 focus-visible:border-primary focus-visible:outline-offset-0";
