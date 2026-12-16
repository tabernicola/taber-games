import { useEffect, useState } from "react";
import { Maximize, Minimize } from "lucide-react";

/**
 * Checks whether the browser allows requesting fullscreen on the document.
 */
function canFullscreen(): boolean {
  return typeof document !== "undefined" && !!document.documentElement.requestFullscreen;
}

/**
 * Button (touch devices only) that lets the user enter or exit fullscreen. Browsers
 * require a user gesture, so it cannot start automatically. Hidden when unsupported
 * (e.g. iPhone Safari); shown even when installed as a standalone app.
 */
export function FullscreenButton() {
  const [supported, setSupported] = useState(false);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const touch = window.matchMedia("(pointer: coarse)").matches;
    setSupported(canFullscreen() && touch);
    const sync = () => setActive(!!document.fullscreenElement);
    sync();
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
  const label = active ? "Exit fullscreen" : "Enter fullscreen";
  return (
    <button
      type="button"
      onClick={toggle}
      title={label}
      aria-label={label}
      className="rounded-lg border border-stone-800 bg-stone-900/80 p-2 text-stone-300 transition-colors hover:bg-stone-800 hover:text-amber-400"
    >
      {active ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
    </button>
  );
}
