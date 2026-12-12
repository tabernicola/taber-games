import type { GameState } from "../types";
import { getPrizeDefinition } from "../prizes";

/**
 * Draws uncollected dessert prizes as single-cell emoji collectibles.
 */
export function renderPrizes(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cellW: number,
  cellH: number,
): void {
  for (const prize of state.prizes) {
    if (prize.collected) continue;
    const definition = getPrizeDefinition(prize.marker);
    if (!definition) continue;

    ctx.save();
    ctx.fillStyle = '#000000';
    ctx.globalAlpha = 1;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `${Math.min(cellW, cellH) * 0.75}px sans-serif`;
    ctx.filter = "none";
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillText(definition.emoji, (prize.x + 0.5) * cellW, (prize.y + 0.5) * cellH);
    ctx.restore();
  }
}

/** Draws score text that floats upward after a prize is collected. */
export function renderPrizeScoreEffects(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cellW: number,
  cellH: number,
): void {
  for (const effect of state.prizeScoreEffects) {
    const progress = 1 - effect.timeRemaining / effect.duration;
    const alpha = Math.max(0, 1 - progress);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `${cellH * 0.9}px Coiny, cursive`;
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(2, cellH * 0.08);
    ctx.strokeStyle = "#54220f";
    ctx.fillStyle = "#ffe681";
    ctx.shadowColor = "rgba(0, 0, 0, 0.75)";
    ctx.shadowBlur = cellH * 0.1;
    const x = (effect.x + 0.5) * cellW;
    const y = (effect.y + 0.5 - progress * 0.65) * cellH;
    ctx.strokeText(effect.text, x, y);
    ctx.fillText(effect.text, x, y);
    ctx.restore();
  }
}
