import { useEffect, useState } from "react";

/**
 * Checks whether the browser allows requesting fullscreen on the document.
 */
function canFullscreen(): boolean {
  return typeof document !== "undefined" && !!document.documentElement.requestFullscreen;
}

/**
 * Floating button (touch devices only) that lets the user enter or exit
 * fullscreen. Browsers require a user gesture, so it cannot start automatically.
 * Hidden when unsupported (e.g. iPhone Safari) or when installed as a standalone app.
 */
export function FullscreenButton() {
  const [supported, setSupported] = useState(false);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    setSupported(canFullscreen() && touch && !standalone);
    const sync = () => setActive(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  /** Toggles fullscreen, ignoring rejected requests. */
  const toggle = () => {
    const action = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen({ navigationUI: "hide" });
    action.catch(() => {});
  };

  if (!supported) return null;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={active ? "Exit fullscreen" : "Enter fullscreen"}
      className="fixed bottom-3 right-3 z-50 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/60 text-lg text-white backdrop-blur"
    >
      {active ? "⤡" : "⛶"}
    </button>
  );
}
