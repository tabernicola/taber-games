import type { GameState } from "../types";

/**
 * Renders all pivot mounds with the mound sprite, or the log emoji until it has loaded.
 */
export function renderMounds(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cellW: number,
  cellH: number,
  sprite: HTMLImageElement | null = null,
) {
  const spriteReady = Boolean(sprite?.complete && sprite.naturalWidth > 0);
  for (const mound of state.mounds) {
    if (sprite && spriteReady) {
      ctx.drawImage(sprite, mound.x * cellW, mound.y * cellH, cellW, cellH);
    } else {
      renderMoundFallback(ctx, mound.x * cellW, mound.y * cellH, cellW, cellH);
    }
  }
}

/** Draws the original log emoji for one mound. */
function renderMoundFallback(
  ctx: CanvasRenderingContext2D,
  mx: number,
  my: number,
  cellW: number,
  cellH: number,
) {
  ctx.fillStyle = "#000000";
  ctx.font = `bold ${Math.max(24, cellW * 0.8)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("🪵", mx + cellW * 0.5, my + cellH * 0.52);
}
