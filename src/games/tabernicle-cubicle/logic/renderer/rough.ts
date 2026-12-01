import type { GameState } from "../types";

/**
 * Renders a rough ground cell.
 * Rocky texture that creatures cannot walk on and mounds cannot be placed on.
 */
function renderRoughCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cellW: number,
  cellH: number,
) {
  ctx.fillStyle = "#3d3d3d";
  ctx.fillRect(x, y, cellW, cellH);

  ctx.fillStyle = "#2a2a2a";
  ctx.fillRect(x, y, cellW, cellH * 0.3);

  ctx.fillStyle = "#4a4a4a";
  ctx.fillRect(x, y + cellH * 0.7, cellW, cellH * 0.3);

  ctx.strokeStyle = "#1a1a1a";
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, cellW - 2, cellH - 2);

  // Surface cracks / rough texture
  ctx.strokeStyle = "#555555";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + cellW * 0.2, y + cellH * 0.5);
  ctx.lineTo(x + cellW * 0.5, y + cellH * 0.3);
  ctx.lineTo(x + cellW * 0.8, y + cellH * 0.6);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x + cellW * 0.3, y + cellH * 0.8);
  ctx.lineTo(x + cellW * 0.6, y + cellH * 0.9);
  ctx.stroke();
}

/**
 * Renders all rough ground cells in the grid.
 */
export function renderRoughGround(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cellW: number,
  cellH: number,
) {
  for (let r = 0; r < state.grid.length; r++) {
    for (let c = 0; c < state.grid[r].length; c++) {
      if (state.grid[r][c] === "rough") {
        renderRoughCell(ctx, c * cellW, r * cellH, cellW, cellH);
      }
    }
  }
}
