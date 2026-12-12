/** Motion is on unless <html data-motion="off"> (set before first paint, see components/theme-toggle.tsx). */
export const MOTION_KEY = "regasit_motion";
export function motionOn(): boolean {
  return typeof document === "undefined" || document.documentElement.dataset.motion !== "off";
}
/** The choice only changes through a reload, so there is nothing to subscribe to. */
export function subscribeMotion(): () => void {
  return () => {};
}
