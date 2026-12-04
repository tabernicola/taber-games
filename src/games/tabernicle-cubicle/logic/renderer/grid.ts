import type { GameState } from "../types";
import { getTabernicleVisualStyle } from "../visualStyles";
import type { TabernicleVisualStyle } from "../visualStyles";

/**
 * Renders a wall cell with chiseled rock appearance.
 * Includes top/bottom rim highlights, inner block, and diagonal crack.
 */
function renderWallCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cellW: number,
  cellH: number,
  colors: TabernicleVisualStyle["wall"],
) {
  ctx.fillStyle = colors.base;
  ctx.fillRect(x, y, cellW, cellH);

  ctx.fillStyle = colors.highlight;
  ctx.fillRect(x, y, cellW, cellH * 0.15);

  ctx.fillStyle = colors.shadow;
  ctx.fillRect(x, y + cellH * 0.85, cellW, cellH * 0.15);

  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, cellW - 2, cellH - 2);

  ctx.beginPath();
  ctx.moveTo(x + cellW * 0.3, y + cellH * 0.2);
  ctx.lineTo(x + cellW * 0.5, y + cellH * 0.5);
  ctx.lineTo(x + cellW * 0.7, y + cellH * 0.8);
  ctx.strokeStyle = colors.cracks;
  ctx.stroke();
}

/** Draws a seamless flowing wave segment using coordinates shared across adjacent cells. */
function renderLavaWave(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cellW: number,
  cellH: number,
  t: number,
  column: number,
  row: number,
  layer: number,
  color: string,
  lineWidth: number,
): void {
  ctx.beginPath();
  for (let step = 0; step <= 8; step++) {
    const progress = step / 8;
    const worldX = column + progress;
    const wave =
      Math.sin(worldX * 1.3 - t * 1.1 + row * 0.65 + layer) * 0.075 +
      Math.sin(worldX * 2.2 + t * 0.7 + row + layer) * 0.025;
    const waveY = y + cellH * (0.25 + layer * 0.24 + wave);
    const waveX = x + cellW * progress;
    if (step === 0) ctx.moveTo(waveX, waveY);
    else ctx.lineTo(waveX, waveY);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "round";
  ctx.stroke();
}

/**
 * Renders active lava like an animated molten sea, with layered swells and glowing currents.
 */
function renderLavaCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cellW: number,
  cellH: number,
  t: number,
  c: number,
  r: number,
) {
  const gradient = ctx.createLinearGradient(x, y, x + cellW * 0.3, y + cellH);
  gradient.addColorStop(0, "#40100d");
  gradient.addColorStop(0.48, "#9d1c0c");
  gradient.addColorStop(1, "#4d100a");
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, cellW, cellH);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, cellW, cellH);
  ctx.clip();
  renderLavaWave(ctx, x, y, cellW, cellH, t, c, r, 0, "rgba(255, 75, 12, 0.2)", cellH * 0.36);
  renderLavaWave(ctx, x, y, cellW, cellH, t, c, r, 0.5, "rgba(255, 110, 20, 0.2)", cellH * 0.25);
  renderLavaWave(ctx, x, y, cellW, cellH, t, c, r, 1, "rgba(255, 65, 8, 0.22)", cellH * 0.32);
  renderLavaWave(ctx, x, y, cellW, cellH, t, c, r, 0.52, "rgba(255, 205, 72, 0.42)", cellH * 0.045);

  const pulse = (Math.sin(t * 2.2 + c * 1.7 + r * 2.3) + 1) / 2;
  const bubbleX = x + cellW * (0.25 + ((c * 0.37 + r * 0.19) % 0.5));
  const bubbleY = y + cellH * (0.35 + ((r * 0.23 + c * 0.13) % 0.4));
  const bubbleRadius = Math.min(cellW, cellH) * (0.035 + pulse * 0.045);
  const bubbleGradient = ctx.createRadialGradient(
    bubbleX - bubbleRadius * 0.3,
    bubbleY - bubbleRadius * 0.3,
    0,
    bubbleX,
    bubbleY,
    bubbleRadius,
  );
  bubbleGradient.addColorStop(0, "rgba(255, 228, 125, 0.85)");
  bubbleGradient.addColorStop(0.45, "rgba(255, 118, 20, 0.65)");
  bubbleGradient.addColorStop(1, "rgba(106, 19, 8, 0)");
  ctx.fillStyle = bubbleGradient;
  ctx.beginPath();
  ctx.arc(bubbleX, bubbleY, bubbleRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Renders a cooled lava cell (hardened basalt).
 * Includes cracks with warm magma glow underneath.
 */
function renderFilledLavaCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cellW: number,
  cellH: number,
) {
  ctx.fillStyle = "#382921";
  ctx.fillRect(x, y, cellW, cellH);

  ctx.strokeStyle = "#ff7b1a";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + cellW * 0.2, y + cellH * 0.5);
  ctx.lineTo(x + cellW * 0.5, y + cellH * 0.2);
  ctx.lineTo(x + cellW * 0.8, y + cellH * 0.7);
  ctx.stroke();

  ctx.strokeStyle = "#1c1410";
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, cellW, cellH);
}

/**
 * Renders a standard walkable floor cell.
 * Uses alternating colors for tile pattern with subtle grid outline.
 */
function renderFloorCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cellW: number,
  cellH: number,
  c: number,
  r: number,
  colors: readonly [string, string],
  border: string,
) {
  const isAlternate = (c + r) % 2 === 0;
  ctx.fillStyle = colors[isAlternate ? 0 : 1];
  ctx.fillRect(x, y, cellW, cellH);

  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, cellW, cellH);
}

/**
 * Renders the base grid layer (walls, lava, floors).
 * Iterates through all cells and delegates to specific render functions.
 */
export function renderGridBase(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cellW: number,
  cellH: number,
  t: number,
) {
  const style = getTabernicleVisualStyle(state.visualStyleId);
  for (let r = 0; r < state.grid.length; r++) {
    for (let c = 0; c < (state.grid[r]?.length ?? 0); c++) {
      const cell = state.grid[r][c];
      const isFilledLava = state.filledLava[r][c];
      const x = c * cellW;
      const y = r * cellH;

      if (cell === "wall") {
        renderWallCell(ctx, x, y, cellW, cellH, style.wall);
      } else if (cell === "lava" && !isFilledLava) {
        renderLavaCell(ctx, x, y, cellW, cellH, t, c, r);
      } else if (cell === "lava" && isFilledLava) {
        renderFilledLavaCell(ctx, x, y, cellW, cellH);
      } else if (cell === "rough") {
        ctx.fillStyle = style.rough.base;
        ctx.fillRect(x, y, cellW, cellH);
      } else {
        renderFloorCell(ctx, x, y, cellW, cellH, c, r, style.floor, style.floorBorder);
      }
    }
  }
}
