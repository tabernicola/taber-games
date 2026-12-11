/** Computes the meteor center as it falls vertically toward the player's tile. */
export function getMeteorPosition(
  playerX: number,
  playerY: number,
  cellW: number,
  cellH: number,
  progress: number,
): { x: number; y: number } {
  const clampedProgress = Math.max(0, Math.min(1, progress));
  return {
    x: (playerX + 0.5) * cellW,
    y: (playerY - 3 + clampedProgress * 3.5) * cellH,
  };
}

/** Renders a flaming meteor falling toward the player before the death animation. */
export function renderMeteor(
  ctx: CanvasRenderingContext2D,
  playerX: number,
  playerY: number,
  cellW: number,
  cellH: number,
  progress: number,
): void {
  const position = getMeteorPosition(playerX, playerY, cellW, cellH, progress);
  const radius = Math.min(cellW, cellH) * 0.34;
  const trailLength = radius * 2.8;

  ctx.save();
  ctx.translate(position.x, position.y);
  ctx.rotate(-0.25);

  const trail = ctx.createLinearGradient(0, -radius * 0.2, 0, trailLength);
  trail.addColorStop(0, "rgba(255, 247, 179, 0.95)");
  trail.addColorStop(0.35, "rgba(255, 126, 28, 0.8)");
  trail.addColorStop(1, "rgba(255, 50, 0, 0)");
  ctx.fillStyle = trail;
  ctx.beginPath();
  ctx.moveTo(-radius * 0.55, 0);
  ctx.quadraticCurveTo(-radius * 0.95, trailLength * 0.55, 0, trailLength);
  ctx.quadraticCurveTo(radius * 0.9, trailLength * 0.45, radius * 0.55, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#d94b22";
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#7b3025";
  ctx.beginPath();
  ctx.arc(-radius * 0.18, -radius * 0.2, radius * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffb13b";
  ctx.beginPath();
  ctx.arc(radius * 0.28, radius * 0.25, radius * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
