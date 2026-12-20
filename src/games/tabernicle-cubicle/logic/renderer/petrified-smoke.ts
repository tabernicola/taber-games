import type { GameState } from "../types";

const PETRIFIED_FRAMES = 8;
const SMOKE_FRAME_INDEX = 7;

/** Renders the 8th frame of the petrified rock or runner spritesheet as its destruction effect. */
export function renderPetrifiedSmoke(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cellW: number,
  cellH: number,
  petrifiedRock: HTMLImageElement | null,
  petrifiedRunner: HTMLImageElement | null,
  petrifiedGolem: HTMLImageElement | null,
) {
  for (const effect of state.petrifiedSmokeEffects) {
    const sprite =
      effect.kind === "golem"
        ? petrifiedGolem
        : effect.kind === "runner"
          ? petrifiedRunner
          : petrifiedRock;
    if (!sprite?.complete || sprite.naturalWidth === 0) continue;

    const frameW = sprite.naturalWidth / PETRIFIED_FRAMES;
    const frameH = sprite.naturalHeight;
    const sx = SMOKE_FRAME_INDEX * frameW;
    const progress = 1 - effect.timeRemaining / effect.duration;
    const baseScale = effect.kind === "runner" || effect.kind === "golem" ? 1.5 : 1;
    const size = cellW * baseScale * (1 + progress * 0.45);
    const x = (effect.x + 0.5) * cellW - size / 2;
    const y = (effect.y + 0.5) * cellH - size / 2 - progress * cellH * 0.3;

    ctx.save();
    ctx.globalAlpha = 1 - progress;
    ctx.drawImage(sprite, sx, 0, frameW, frameH, x, y, size, size);
    ctx.restore();
  }
}
