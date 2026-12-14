import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Flame, Hammer } from "lucide-react";
import { parseHelpText, type HelpControlId } from "../logic/helpControls";
import type { GameState } from "../logic/types";

interface HelpBubbleOverlayProps {
  state: GameState;
  text: string;
}

const DIRECTION_BUTTON_CLASS =
  "flex h-[12px] w-[12px] items-center justify-center rounded-md border border-amber-600/60 bg-amber-950/80 text-amber-300 shadow-md";

/** Renders help control markers using the same DOM buttons as the mobile controls. */
function HelpControl({ control }: { control: HelpControlId }) {
  if (control === "arrows") {
    return (
      <span aria-hidden="true" className="inline-flex shrink-0 items-center gap-1 align-middle">
        <span className={DIRECTION_BUTTON_CLASS}>
          <ArrowUp className="h-3 w-3" />
        </span>
        <span className={DIRECTION_BUTTON_CLASS}>
          <ArrowDown className="h-3 w-3" />
        </span>
        <span className={DIRECTION_BUTTON_CLASS}>
          <ArrowLeft className="h-3 w-3" />
        </span>
        <span className={DIRECTION_BUTTON_CLASS}>
          <ArrowRight className="h-3 w-3" />
        </span>
      </span>
    );
  }

  if (control === "up" || control === "down" || control === "left" || control === "right") {
    const DirectionIcon = {
      up: ArrowUp,
      down: ArrowDown,
      left: ArrowLeft,
      right: ArrowRight,
    }[control];
    return (
      <span
        aria-hidden="true"
        className={`${DIRECTION_BUTTON_CLASS} relative inline-flex shrink-0 align-middle`}
      >
        <DirectionIcon className="h-3 w-3" />
      </span>
    );
  }

  if (control === "fire") {
    return (
      <span
        aria-hidden="true"
        className="inline-flex h-4 w-4 shrink-0 flex-col items-center justify-center rounded-xl border border-orange-500 bg-orange-600 text-white shadow-lg shadow-orange-950/50"
      >
        <Flame className="h-3 w-3 text-yellow-200" />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className="inline-flex h-4 w-4 shrink-0 flex-col items-center justify-center rounded-xl border border-emerald-600/80 bg-emerald-950/80 text-emerald-300 shadow-md"
    >
      <Hammer className="h-3 w-3" />
    </span>
  );
}

/** Places a comic bubble over the canvas and points its tail at the player. */
export function HelpBubbleOverlay({ state, text }: HelpBubbleOverlayProps) {
  const columns = state.grid[0]?.length ?? 1;
  const rows = state.grid.length || 1;
  const playerX = ((state.player.tileX + 0.5) / columns) * 100;
  const playerY = ((state.player.tileY + 0.5) / rows) * 100;
  const placeAbove = playerY > 45;
  const segments = parseHelpText(text);

  return (
    <div
      role="status"
      className="pointer-events-auto absolute left-0 z-20 max-h-[80%] w-full touch-pan-y overflow-y-auto overscroll-contain rounded-2xl border-2 border-stone-800 bg-[#fffdf2] p-3 text-center font-display text-[12px] leading-relaxed text-stone-900 shadow-xl"
      style={{
        top: `${playerY}%`,
        transform: `translateY(${placeAbove ? "calc(-100% - 14px)" : "14px"})`,
      }}
    >
      <span
        aria-hidden="true"
        className={`absolute h-3.5 w-4 bg-[#fffdf2] ${placeAbove ? "-bottom-2.5" : "-top-2.5"}`}
        style={{
          left: `${playerX}%`,
          clipPath: placeAbove
            ? "polygon(0 0, 100% 0, 50% 100%)"
            : "polygon(50% 0, 100% 100%, 0 100%)",
          transform: "translateX(-50%)",
        }}
      />
      {segments.map((segment, index) =>
        segment.kind === "control" ? (
          <HelpControl key={`${segment.control}-${index}`} control={segment.control} />
        ) : (
          <span key={`text-${index}`}>{segment.value}</span>
        ),
      )}
    </div>
  );
}
