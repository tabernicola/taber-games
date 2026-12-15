import type { GameState, Spring } from "../types";
import { SPRING_ANIMATION_DURATION_SECONDS, SPRING_FRAME_COUNT } from "../springs";

/**
 * Draws a two-tile steel compression spring with end brackets and visible coils.
 */
function renderSpring(
  ctx: CanvasRenderingContext2D,
  spring: Spring,
  cellW: number,
  cellH: number,
  spritesheet: HTMLImageElement | null,
) {
  const minX = Math.min(...spring.cells.map((cell) => cell.x)) * cellW;
  const minY = Math.min(...spring.cells.map((cell) => cell.y)) * cellH;
  const horizontal = spring.cells[0]!.y === spring.cells[1]!.y;
  if (
    spritesheet?.complete &&
    spritesheet.naturalWidth >= 320 &&
    spritesheet.naturalHeight >= 240
  ) {
    renderSpringSprite(ctx, spring, spritesheet, minX, minY, cellW, cellH, horizontal);
    return;
  }

  const length = horizontal ? cellW * 2 : cellH * 2;
  const thickness = horizontal ? cellH : cellW;
  const axisStart = (horizontal ? minX : minY) + length * 0.1;
  const axisEnd = (horizontal ? minX : minY) + length * 0.9;
  const axisCenter = horizontal ? minY + cellH / 2 : minX + cellW / 2;
  const amplitude = thickness * 0.27;
  const coilCount = 9;

  ctx.save();

  ctx.fillStyle = "#34251b";
  if (horizontal) {
    ctx.fillRect(
      minX + length * 0.04,
      axisCenter - thickness * 0.34,
      length * 0.92,
      thickness * 0.68,
    );
  } else {
    ctx.fillRect(
      axisCenter - thickness * 0.34,
      minY + length * 0.04,
      thickness * 0.68,
      length * 0.92,
    );
  }

  drawSpringBracket(ctx, horizontal, axisStart, axisCenter, thickness);
  drawSpringBracket(ctx, horizontal, axisEnd, axisCenter, thickness);

  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [color, width, offset] of [
    ["#17202a", thickness * 0.12, 0],
    ["#9aa7ad", thickness * 0.075, 0],
    ["#e1e8e8", thickness * 0.025, -thickness * 0.055],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i <= coilCount * 8; i++) {
      const progress = i / (coilCount * 8);
      const along = axisStart + (axisEnd - axisStart) * progress;
      const across = axisCenter + offset + Math.sin(progress * coilCount * Math.PI * 2) * amplitude;
      const px = horizontal ? along : across;
      const py = horizontal ? across : along;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  drawSpringArrow(ctx, spring.direction, minX, minY, cellW, cellH);
  ctx.restore();
}

/**
 * Draws the active sprite frame across the spring's two-cell footprint.
 */
function renderSpringSprite(
  ctx: CanvasRenderingContext2D,
  spring: Spring,
  spritesheet: HTMLImageElement,
  minX: number,
  minY: number,
  cellW: number,
  cellH: number,
  horizontal: boolean,
) {
  const centerX = minX + (horizontal ? cellW : cellW / 2);
  const centerY = minY + (horizontal ? cellH / 2 : cellH);
  const reverse = spring.direction === "left" || spring.direction === "up";
  const frame = getSpringFrame(spring);
  const sourceX = (frame % 2) * 160;
  const sourceY = Math.floor(frame / 2) * 80;
  ctx.save();
  ctx.translate(centerX, centerY);

  if (horizontal) {
    if (reverse) ctx.scale(-1, 1);
    ctx.drawImage(spritesheet, sourceX, sourceY, 160, 80, -cellW, -cellH / 2, cellW * 2, cellH);
  } else {
    ctx.rotate(spring.direction === "up" ? -Math.PI / 2 : Math.PI / 2);
    ctx.drawImage(spritesheet, sourceX, sourceY, 160, 80, -cellH, -cellW / 2, cellH * 2, cellW);
  }
  ctx.restore();
}

/**
 * Selects the sprite frame for the spring's current animation phase.
 */
function getSpringFrame(spring: Spring): number {
  if (spring.animationElapsedSeconds === undefined) return 0;
  if (spring.animationPhase === "separating") return 3;
  return Math.min(
    SPRING_FRAME_COUNT - 1,
    Math.floor(
      (spring.animationElapsedSeconds / SPRING_ANIMATION_DURATION_SECONDS) * SPRING_FRAME_COUNT,
    ),
  );
}

/**
 * Draws an end bracket that anchors the spring to the floor.
 */
function drawSpringBracket(
  ctx: CanvasRenderingContext2D,
  horizontal: boolean,
  along: number,
  across: number,
  thickness: number,
) {
  ctx.strokeStyle = "#5b3926";
  ctx.lineWidth = thickness * 0.13;
  ctx.beginPath();
  if (horizontal) {
    ctx.moveTo(along, across - thickness * 0.39);
    ctx.lineTo(along, across + thickness * 0.39);
  } else {
    ctx.moveTo(across - thickness * 0.39, along);
    ctx.lineTo(across + thickness * 0.39, along);
  }
  ctx.stroke();
}

/**
 * Adds a small arrow showing which way the spring launches blocks.
 */
function drawSpringArrow(
  ctx: CanvasRenderingContext2D,
  direction: Spring["direction"],
  x: number,
  y: number,
  cellW: number,
  cellH: number,
) {
  const horizontal = direction === "left" || direction === "right";
  const cx = x + (horizontal ? cellW : cellW / 2);
  const cy = y + (horizontal ? cellH / 2 : cellH);
  const size = Math.min(cellW, cellH) * 0.16;
  const offsets = {
    right: [size, 0],
    left: [-size, 0],
    down: [0, size],
    up: [0, -size],
  } satisfies Record<Spring["direction"], [number, number]>;
  const [dx, dy] = offsets[direction];
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.moveTo(cx + dx, cy + dy);
  ctx.lineTo(cx - dy * 0.7 - dx * 0.6, cy + dx * 0.7 - dy * 0.6);
  ctx.lineTo(cx + dy * 0.7 - dx * 0.6, cy - dx * 0.7 - dy * 0.6);
  ctx.closePath();
  ctx.fill();
}

/**
 * Renders every spring as one continuous mechanical device across its two cells.
 */
export function renderSprings(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cellW: number,
  cellH: number,
  spritesheet: HTMLImageElement | null,
) {
  for (const spring of state.springs) {
    renderSpring(ctx, spring, cellW, cellH, spritesheet);
  }
}
