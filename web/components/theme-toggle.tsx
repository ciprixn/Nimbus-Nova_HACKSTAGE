"use client";
import { useSyncExternalStore } from "react";
import { MOTION_KEY, motionOn, subscribeMotion } from "@/lib/motion-pref";

const THEME_KEY = "regasit_theme";
/** Runs before first paint (inlined in <head>): saved theme, and whether motion is on. */
export const themeScript = `try{var d=document.documentElement,s=localStorage;if(s.getItem("${THEME_KEY}")==="dark")d.dataset.theme="dark";var m=s.getItem("${MOTION_KEY}");if(m==="off"||(m!=="on"&&matchMedia("(prefers-reduced-motion: reduce)").matches))d.dataset.motion="off"}catch(e){}`;

function syncThemeColor() {
  const surface = getComputedStyle(document.documentElement).getPropertyValue("--surface").trim();
  if (surface) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", surface);
}

const iconBtn = "btn grid h-9 w-9 shrink-0 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900";

export function ThemeToggle({ className = "" }: { className?: string }) {
  function toggle() {
    const root = document.documentElement;
    const dark = root.dataset.theme !== "dark";
    if (dark) root.dataset.theme = "dark";
    else delete root.dataset.theme;
    syncThemeColor();
    try {
      if (dark) localStorage.setItem(THEME_KEY, "dark");
      else localStorage.removeItem(THEME_KEY);
    } catch {}
  }
  return (
    <button type="button" onClick={toggle} aria-label="Schimbă tema: deschisă sau închisă" title="Temă deschisă sau închisă" className={`${iconBtn} ${className}`}>
      <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 3.5a8.5 8.5 0 0 0 0 17z" fill="currentColor" stroke="none" />
      </svg>
    </button>
  );
}

function setMotion(on: boolean) {
  try { localStorage.setItem(MOTION_KEY, on ? "on" : "off"); } catch {}
  window.location.reload();
}

/** Turns the landing page animations on or off. Starts from the system setting. */
export function MotionToggle({ className = "" }: { className?: string }) {
  const on = useSyncExternalStore(subscribeMotion, motionOn, () => true);
  return (
    <button type="button" onClick={() => setMotion(!on)} aria-pressed={on} className={`btn rounded-lg px-2 py-1 text-sm underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900 ${className}`}>
      Animații: {on ? "pornite" : "oprite"}
    </button>
  );
}

/** Shown only when motion is off, so the visitor knows the page can move and how to turn it on. */
export function MotionHint() {
  const on = useSyncExternalStore(subscribeMotion, motionOn, () => true);
  if (on) return null;
  return (
    <p className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-zinc-500">
      Animațiile sunt oprite, după setarea dispozitivului tău.
      <button type="button" onClick={() => setMotion(true)} className="btn rounded-md border border-zinc-300 px-2.5 py-1 font-medium text-zinc-900 hover:bg-zinc-100">Pornește-le</button>
    </p>
  );
}
