import { getMeteorAnimationFrame, getMeteorPath, getMeteorPosition } from "../meteorAnimation";

/** Renders a meteor flight and its fixed-speed explosion from the supplied sprite sheet. */
export function renderMeteor(
  ctx: CanvasRenderingContext2D,
  sprite: HTMLImageElement | null,
  playerX: number,
  playerY: number,
  cellW: number,
  cellH: number,
  width: number,
  height: number,
  elapsedSeconds: number,
  fallDurationSeconds: number,
): void {
  if (!sprite?.complete || sprite.naturalWidth === 0) return;
  const path = getMeteorPath((playerX + 0.5) * cellW, (playerY + 0.5) * cellH, width, height);
  const { frame, fallProgress } = getMeteorAnimationFrame(elapsedSeconds, fallDurationSeconds);
  const position = getMeteorPosition(path, fallProgress);
  const frameWidth = sprite.naturalWidth / 8;
  const frameHeight = sprite.naturalHeight;
  const size = Math.min(cellW, cellH) * 1.65;
  const scaleX = path.targetX < path.startX ? -1 : 1;
  const scaleY = path.targetY < path.startY ? -1 : 1;

  ctx.save();
  ctx.translate(position.x, position.y);
  ctx.scale(scaleX, scaleY);
  ctx.drawImage(
    sprite,
    frame * frameWidth,
    0,
    frameWidth,
    frameHeight,
    -size / 2,
    -size / 2,
    size,
    size,
  );
  ctx.restore();
}
