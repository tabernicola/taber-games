import type { GameState } from "../types";
import { getTabernicleVisualStyle } from "../visualStyles";
import { isDamagedFloor } from "../engine/damaged-floor";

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
  colors: ReturnType<typeof getTabernicleVisualStyle>["rough"],
) {
  const inset = Math.max(1, Math.min(3, cellW * 0.06, cellH * 0.06));
  const innerX = x + inset;
  const innerY = y + inset;
  const innerW = cellW - inset * 2;
  const innerH = cellH - inset * 2;
  const bevel = Math.max(1, Math.min(3, innerH * 0.1));

  ctx.fillStyle = colors.border;
  ctx.fillRect(x, y, cellW, cellH);

  ctx.fillStyle = colors.base;
  ctx.fillRect(innerX, innerY, innerW, innerH);

  ctx.fillStyle = colors.top;
  ctx.fillRect(innerX, innerY, innerW, bevel);
  ctx.fillRect(innerX, innerY, bevel, innerH);

  ctx.fillStyle = colors.bottom;
  ctx.fillRect(innerX, innerY + innerH - bevel, innerW, bevel);
  ctx.fillRect(innerX + innerW - bevel, innerY, bevel, innerH);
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
  const colors = getTabernicleVisualStyle(state.visualStyleId).rough;
  for (let r = 0; r < state.grid.length; r++) {
    for (let c = 0; c < state.grid[r].length; c++) {
      if (state.grid[r][c] === "rough" && !isDamagedFloor(state.damagedFloor, c, r)) {
        renderRoughCell(ctx, c * cellW, r * cellH, cellW, cellH, colors);
      }
    }
  }
}
