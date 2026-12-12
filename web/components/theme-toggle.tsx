"use client";

const KEY = "regasit_theme";
const PAPER = "#f5f3ee";
const NIGHT = "#0b0a09";

/** Runs before first paint (inlined in <head>) so a saved dark theme never flashes light. */
export const themeScript = `try{if(localStorage.getItem("${KEY}")==="dark"){document.documentElement.dataset.theme="dark";document.querySelector('meta[name="theme-color"]')?.setAttribute("content","${NIGHT}")}}catch(e){}`;

export function ThemeToggle({ className = "" }: { className?: string }) {
  function toggle() {
    const root = document.documentElement;
    const dark = root.dataset.theme !== "dark";
    if (dark) root.dataset.theme = "dark";
    else delete root.dataset.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? NIGHT : PAPER);
    try {
      if (dark) localStorage.setItem(KEY, "dark");
      else localStorage.removeItem(KEY);
    } catch {}
  }
  return (
    <button type="button" onClick={toggle} aria-label="Schimbă tema: deschisă sau închisă" title="Schimbă tema"
      className={`btn grid h-9 w-9 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 ${className}`}>
      <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 3.5a8.5 8.5 0 0 0 0 17z" fill="currentColor" stroke="none" />
      </svg>
    </button>
  );
}
