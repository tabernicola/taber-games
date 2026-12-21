import type { GameState } from "../types";
import { getTabernicleVisualStyle } from "../visualStyles";
import type { TabernicleVisualStyle } from "../visualStyles";
import { renderDamagedFloor } from "./damaged-floor";

const LAVA_SPRITE_COLUMNS = 4;
const LAVA_SPRITE_ROWS = 2;
const LAVA_SPRITE_FRAMES_PER_SECOND = 3;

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
 * Renders an animated frame from the lava spritesheet.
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
  lavaTexture: HTMLImageElement | null,
) {
  if (lavaTexture?.complete && lavaTexture.naturalWidth > 0) {
    const frameWidth = lavaTexture.naturalWidth / LAVA_SPRITE_COLUMNS;
    const frameHeight = lavaTexture.naturalHeight / LAVA_SPRITE_ROWS;
    const frameCount = LAVA_SPRITE_COLUMNS * LAVA_SPRITE_ROWS;
    const frameIndex = Math.floor(t * LAVA_SPRITE_FRAMES_PER_SECOND) % frameCount;
    const frameX = (frameIndex % LAVA_SPRITE_COLUMNS) * frameWidth;
    const frameY = Math.floor(frameIndex / LAVA_SPRITE_COLUMNS) * frameHeight;
    ctx.drawImage(lavaTexture, frameX, frameY, frameWidth, frameHeight, x, y, cellW, cellH);
    return;
  }

  const gradient = ctx.createLinearGradient(x, y, x + cellW * 0.3, y + cellH);
  gradient.addColorStop(0, "#40100d");
  gradient.addColorStop(0.48, "#9d1c0c");
  gradient.addColorStop(1, "#4d100a");
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, cellW, cellH);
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

/** Draws a subtle diagonal light-to-shadow gradient across one normal floor tile. */
function renderFloorCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cellW: number,
  cellH: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, cellW, cellH);

  const gradient = ctx.createLinearGradient(x, y, x + cellW, y + cellH);
  gradient.addColorStop(0, "rgba(255, 255, 255, 0.12)");
  gradient.addColorStop(1, "rgba(0, 0, 0, 0.12)");
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, cellW, cellH);
}

/** Renders each intact walkable floor tile individually without drawing borders. */
function renderFloorCells(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cellW: number,
  cellH: number,
  color: string,
) {
  const damaged = new Set(state.damagedFloor.map((tile) => `${tile.x},${tile.y}`));
  for (let r = 0; r < state.grid.length; r++) {
    for (let c = 0; c < state.grid[r].length; c++) {
      const cell = state.grid[r][c];
      if (
        damaged.has(`${c},${r}`) ||
        cell === "wall" ||
        cell === "rough" ||
        (cell === "lava" && !state.filledLava[r][c])
      )
        continue;
      renderFloorCell(ctx, c * cellW, r * cellH, cellW, cellH, color);
    }
  }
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
  lavaTexture: HTMLImageElement | null,
) {
  const style = getTabernicleVisualStyle(state.visualStyleId);
  renderFloorCells(ctx, state, cellW, cellH, style.floor[0]);
  for (let r = 0; r < state.grid.length; r++) {
    for (let c = 0; c < (state.grid[r]?.length ?? 0); c++) {
      const cell = state.grid[r][c];
      const isFilledLava = state.filledLava[r][c];
      const x = c * cellW;
      const y = r * cellH;
      const damaged = state.damagedFloor.find((tile) => tile.x === c && tile.y === r);

      if (damaged) {
        renderLavaCell(ctx, x, y, cellW, cellH, t, c, r, lavaTexture);
        renderDamagedFloor(
          ctx,
          damaged,
          x,
          y,
          cellW,
          cellH,
          cell === "rough" ? style.rough.base : style.floor[0],
          style.floorBorder,
        );
      } else if (cell === "wall") {
        renderWallCell(ctx, x, y, cellW, cellH, style.wall);
      } else if (cell === "lava" && !isFilledLava) {
        renderLavaCell(ctx, x, y, cellW, cellH, t, c, r, lavaTexture);
      } else if (cell === "rough") {
        ctx.fillStyle = style.rough.base;
        ctx.fillRect(x, y, cellW, cellH);
      } else if (cell === "help") {
        ctx.save();
        ctx.fillStyle = "#ffe681";
        ctx.font = `bold ${Math.min(cellW, cellH) * 0.62}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("?", x + cellW / 2, y + cellH / 2);
        ctx.restore();
      }
    }
  }
}
