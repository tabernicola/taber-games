import type { GameState } from "../types";

/**
 * Renders all dirt mounds in the game state using the log emoji (🪵),
 * matching the icon shown in the help screen.
 */
export function renderMounds(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cellW: number,
  cellH: number,
) {
  for (const mound of state.mounds) {
    const mx = mound.x * cellW;
    const my = mound.y * cellH;

    ctx.font = `bold ${Math.max(24, cellW * 0.8)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("🪵", mx + cellW * 0.5, my + cellH * 0.52);
  }
}
