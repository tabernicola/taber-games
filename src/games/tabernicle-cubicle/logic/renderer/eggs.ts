import type { DinoEgg, GameState } from "../types";
import { isEggFlying } from "../engine/egg-displacement";

interface RingPose {
  drawX: number;
  drawY: number;
  arcOffset: number;
  shadowScale: number;
  spinPhase: number;
  tiltAngle: number;
}

/** Computes the current screen position, arc height, and spin angles for a golden ring. */
function getRingPose(egg: DinoEgg, cellW: number, cellH: number, t: number): RingPose {
  if (isEggFlying(egg) && egg.flyFromX !== undefined && egg.flyFromY !== undefined) {
    const progress = Math.min(1, (egg.flyElapsedSeconds ?? 0) / egg.flyDurationSeconds!);
    const drawTileX = egg.flyFromX + (egg.x - egg.flyFromX) * progress;
    const drawTileY = egg.flyFromY + (egg.y - egg.flyFromY) * progress;
    const arc = Math.sin(progress * Math.PI);
    return {
      drawX: drawTileX * cellW,
      drawY: drawTileY * cellH,
      arcOffset: -arc * cellH * 0.85,
      shadowScale: 1 - arc * 0.4,
      spinPhase: t * 3.5 + progress * Math.PI * 6,
      tiltAngle: progress * Math.PI * 4,
    };
  }

  return {
    drawX: egg.x * cellW,
    drawY: egg.y * cellH,
    arcOffset: Math.sin(t * 4 + egg.x * 2) * 2,
    shadowScale: 1,
    spinPhase: t * 3.5 + egg.x * 0.9 + egg.y * 0.7,
    tiltAngle: 0,
  };
}

/** Renders the ground shadow beneath a golden ring. */
function renderRingShadow(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  cellW: number,
  cellH: number,
  scale: number,
): void {
  ctx.fillStyle = "rgba(0,0,0,0.32)";
  ctx.beginPath();
  ctx.ellipse(
    rx + cellW * 0.5,
    ry + cellH * 0.78,
    cellW * 0.24 * scale,
    cellH * 0.09 * scale,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
}

/** Renders a 3D-spinning golden ring with dark cartoon outline and specular sheen. */
function renderGoldenRingBody(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  spinPhase: number,
  tiltAngle: number,
): void {
  const spinCos = Math.cos(spinPhase);
  const widthFactor = Math.max(0.2, Math.abs(spinCos));
  const outerRx = radius * widthFactor;
  const outerRy = radius;
  const innerRx = radius * 0.46 * widthFactor;
  const innerRy = radius * 0.46;

  ctx.save();
  ctx.translate(cx, cy);
  if (tiltAngle !== 0) ctx.rotate(tiltAngle);

  // Subtle 3D rim when viewed near edge-on
  if (widthFactor < 0.7) {
    const rimOffset = (spinCos >= 0 ? 1 : -1) * Math.max(2, radius * 0.14 * (1 - widthFactor));
    ctx.fillStyle = "#b56e00";
    ctx.beginPath();
    ctx.ellipse(rimOffset, 0, outerRx, outerRy, 0, 0, Math.PI * 2);
    ctx.ellipse(rimOffset, 0, innerRx, innerRy, 0, 0, Math.PI * 2, true);
    ctx.fill("evenodd");
    ctx.strokeStyle = "#4d2c00";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Main golden ring face with inner cutout
  const grad = ctx.createLinearGradient(-outerRx, -outerRy, outerRx, outerRy);
  grad.addColorStop(0, "#fff5a8");
  grad.addColorStop(0.45, "#ffd018");
  grad.addColorStop(1, "#d98200");

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, outerRx, outerRy, 0, 0, Math.PI * 2);
  ctx.ellipse(0, 0, innerRx, innerRy, 0, 0, Math.PI * 2, true);
  ctx.fill("evenodd");

  ctx.strokeStyle = "#4d2c00";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, outerRx, outerRy, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, innerRx, innerRy, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Specular glint on the upper-left arc
  ctx.fillStyle = "rgba(255, 255, 240, 0.85)";
  ctx.beginPath();
  ctx.ellipse(
    -outerRx * 0.42,
    -outerRy * 0.52,
    outerRx * 0.22,
    outerRy * 0.14,
    -0.4,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  ctx.restore();
}

/**
 * Renders all golden rings in the game state.
 * Skips collected rings; each ring spins on itself and arcs when displaced.
 */
export function renderEggs(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cellW: number,
  cellH: number,
  t: number,
): void {
  const radius = Math.min(cellW, cellH) * 0.31;
  for (const egg of state.eggs) {
    if (egg.collected) continue;
    const pose = getRingPose(egg, cellW, cellH, t);
    renderRingShadow(ctx, pose.drawX, pose.drawY, cellW, cellH, pose.shadowScale);
    renderGoldenRingBody(
      ctx,
      pose.drawX + cellW * 0.5,
      pose.drawY + cellH * 0.48 + pose.arcOffset,
      radius,
      pose.spinPhase,
      pose.tiltAngle,
    );
  }
}
