import type { GameState } from "../types";

const DIR_ANGLE: Record<string, number> = {
  right: 0,
  down: Math.PI / 2,
  left: Math.PI,
  up: -Math.PI / 2,
};

/**
 * Renders a single blue arc wave projectile.
 */
function renderArcWave(
  ctx: CanvasRenderingContext2D,
  fx: number,
  fy: number,
  cellW: number,
  dir: string,
) {
  ctx.save();
  ctx.translate(fx, fy);
  ctx.rotate(DIR_ANGLE[dir] ?? 0);

  // Outer glow
  ctx.strokeStyle = "rgba(100, 200, 255, 0.5)";
  ctx.lineWidth = cellW * 0.18;
  ctx.beginPath();
  ctx.arc(0, 0, cellW * 0.32, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();

  // Inner blue arc
  ctx.strokeStyle = "#3399ff";
  ctx.lineWidth = cellW * 0.12;
  ctx.beginPath();
  ctx.arc(0, 0, cellW * 0.24, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();

  // Bright core highlight
  ctx.strokeStyle = "#99ccff";
  ctx.lineWidth = cellW * 0.06;
  ctx.beginPath();
  ctx.arc(0, 0, cellW * 0.16, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();

  ctx.restore();
}

/**
 * Renders all flame projectiles as blue arc waves.
 */
export function renderFlames(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cellW: number,
  cellH: number,
) {
  for (const flame of state.flames) {
    const fx = (flame.x + 0.5) * cellW;
    const fy = (flame.y + 0.5) * cellH;
    renderArcWave(ctx, fx, fy, cellW, flame.dir);
  }
}
