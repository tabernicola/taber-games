import type { GameState, Hammer } from "../types";

/**
 * Returns the interpolated hammer angle while it swings.
 */
function getHammerRenderAngle(hammer: Hammer): number {
  const animation = hammer.rotationAnimation;
  if (!animation) return hammer.rotation;
  const progress = Math.min(1, animation.elapsedSeconds / animation.durationSeconds);
  const easedProgress = progress * progress * (3 - 2 * progress);
  return animation.startRotation + animation.rotationDelta * easedProgress;
}

/**
 * Draws the hammer's pivot, wooden handle and metal head without covering its walkable floor area.
 */
function renderHammer(
  ctx: CanvasRenderingContext2D,
  hammer: Hammer,
  cellW: number,
  cellH: number,
  sprite: HTMLImageElement | null,
) {
  const centerX = (hammer.centerX + 0.5) * cellW;
  const centerY = (hammer.centerY + 0.5) * cellH;
  const angle = getHammerRenderAngle(hammer);
  const radians = ((angle - 90) * Math.PI) / 180;
  const headX = centerX + Math.cos(radians) * cellW;
  const headY = centerY + Math.sin(radians) * cellH;
  const shadowRadius = Math.min(cellW, cellH);

  ctx.save();

  ctx.fillStyle = "rgba(25, 16, 10, 0.22)";
  ctx.beginPath();
  ctx.ellipse(centerX, centerY + cellH * 0.2, cellW * 0.42, cellH * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();

  if (sprite?.complete && sprite.naturalWidth > 0) {
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(((angle - 90) * Math.PI) / 180);
    ctx.drawImage(sprite, -cellW / 2, -cellH / 2, cellW * 2, cellH);
    ctx.restore();
  } else {
    ctx.lineCap = "round";
    ctx.strokeStyle = "#39251a";
    ctx.lineWidth = shadowRadius * 0.2;
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(headX, headY);
    ctx.stroke();
    ctx.strokeStyle = "#a87343";
    ctx.lineWidth = shadowRadius * 0.12;
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(headX, headY);
    ctx.stroke();

    const headWidth = cellW * 0.78;
    const headHeight = cellH * 0.34;
    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate((angle * Math.PI) / 180);
    const headGradient = ctx.createLinearGradient(0, -headHeight / 2, 0, headHeight / 2);
    headGradient.addColorStop(0, "#e1e5e8");
    headGradient.addColorStop(0.45, "#82909a");
    headGradient.addColorStop(1, "#39434b");
    ctx.fillStyle = headGradient;
    ctx.fillRect(-headWidth / 2, -headHeight / 2, headWidth, headHeight);
    ctx.strokeStyle = "#222a30";
    ctx.lineWidth = 2;
    ctx.strokeRect(-headWidth / 2, -headHeight / 2, headWidth, headHeight);
    ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
    ctx.fillRect(-headWidth * 0.38, -headHeight * 0.38, headWidth * 0.76, 2);
    ctx.restore();
  }

  ctx.fillStyle = "#67442b";
  ctx.beginPath();
  ctx.arc(centerX, centerY, shadowRadius * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#d1a35f";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

/**
 * Renders all hammers while leaving the surrounding 3x3 floor area visible and walkable.
 */
export function renderHammers(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cellW: number,
  cellH: number,
  sprite: HTMLImageElement | null = null,
) {
  for (const hammer of state.hammers) {
    renderHammer(ctx, hammer, cellW, cellH, sprite);
  }
}
