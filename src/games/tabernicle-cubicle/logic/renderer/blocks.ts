import type { GameState } from "../types";
import {
  ENEMY_FREEZE_ANIMATION_DURATION_SECONDS,
  ENEMY_THAW_FRAME_INTERVAL_SECONDS,
} from "../engine/constants";
import { PETRIFIED_ROCK_LIFETIME_SECONDS } from "../engine/constants";

/**
 * Renders the shadow beneath a stone block.
 * Semi-transparent rectangle offset from the block.
 */
function renderBlockShadow(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  cellW: number,
  cellH: number,
) {
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(bx + cellW * 0.08, by + cellH * 0.12, cellW * 0.84, cellH * 0.84);
}

/**
 * Renders the main face of a stone block.
 * Gray block with top highlight and bottom dark bevel.
 */
function renderBlockFace(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  cellW: number,
  cellH: number,
) {
  ctx.fillStyle = "#636972";
  ctx.fillRect(bx + cellW * 0.05, by + cellH * 0.05, cellW * 0.9, cellH * 0.9);

  ctx.fillStyle = "#8d96a3";
  ctx.fillRect(bx + cellW * 0.05, by + cellH * 0.05, cellW * 0.9, cellH * 0.18);

  ctx.fillStyle = "#3f434a";
  ctx.fillRect(bx + cellW * 0.05, by + cellH * 0.77, cellW * 0.9, cellH * 0.18);

  ctx.strokeStyle = "#1b1d22";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(bx + cellW * 0.05, by + cellH * 0.05, cellW * 0.9, cellH * 0.9);
}

/**
 * Renders the rune/glyph carving on the stone block.
 * Circle with vertical line through center.
 */
function renderBlockGlyph(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  cellW: number,
  cellH: number,
) {
  ctx.strokeStyle = "#353940";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(bx + cellW * 0.5, by + cellH * 0.5, cellW * 0.18, 0, Math.PI * 2);
  ctx.moveTo(bx + cellW * 0.5, by + cellH * 0.3);
  ctx.lineTo(bx + cellW * 0.5, by + cellH * 0.7);
  ctx.stroke();
}

/**
 * Calculates the direction offset for block sliding animation.
 * Returns dx, dy based on slide direction (opposite to movement).
 */
function getSlideDirectionOffset(slideDir: string): { dx: number; dy: number } {
  if (slideDir === "right") return { dx: -1, dy: 0 };
  if (slideDir === "left") return { dx: 1, dy: 0 };
  if (slideDir === "down") return { dx: 0, dy: -1 };
  return { dx: 0, dy: 1 };
}

/**
 * Renders speed lines when a block is sliding.
 * Two white lines trailing behind the movement direction.
 */
function renderBlockSpeedLines(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  cellW: number,
  cellH: number,
  slideDir: string,
) {
  ctx.strokeStyle = "rgba(255, 255, 255, 0.6)";
  ctx.lineWidth = 2;
  const { dx, dy } = getSlideDirectionOffset(slideDir);

  ctx.beginPath();
  ctx.moveTo(bx + cellW * 0.5 + dx * cellW * 0.5, by + cellH * 0.3 + dy * cellH * 0.5);
  ctx.lineTo(bx + cellW * 0.5 + dx * cellW * 0.8, by + cellH * 0.3 + dy * cellH * 0.8);
  ctx.moveTo(bx + cellW * 0.5 + dx * cellW * 0.5, by + cellH * 0.7 + dy * cellH * 0.5);
  ctx.lineTo(bx + cellW * 0.5 + dx * cellW * 0.8, by + cellH * 0.7 + dy * cellH * 0.8);
  ctx.stroke();
}

const PETRIFIED_ROCK_FRAMES = 8;

/** Returns the 0-based sprite frame index (0..3) while an enemy is freezing. */
export function getPetrifiedFrameIndex(ageSeconds: number): number {
  return Math.min(
    3,
    Math.max(0, Math.floor((ageSeconds / ENEMY_FREEZE_ANIMATION_DURATION_SECONDS) * 4)),
  );
}

/** Returns the reverse freeze frame while an enemy is thawing. */
export function getPetrifiedThawFrameIndex(remainingSeconds: number): number {
  return Math.max(
    0,
    Math.min(3, Math.ceil(remainingSeconds / ENEMY_THAW_FRAME_INTERVAL_SECONDS) - 1),
  );
}

/** Returns frames 5–8 of the sprite sheet while a statue is being broken. */
export function getPetrifiedBreakFrameIndex(progress: number): number {
  const clampedProgress = Math.max(0, Math.min(1, progress));
  return Math.min(7, 4 + Math.floor(clampedProgress * 4));
}

/**
 * Selects sprite positions 4–7 during the frozen lifetime; position 8 is reserved for smoke.
 */
export function getFrozenBallFrameIndex(remainingSeconds: number): number {
  const clampedRemaining = Math.max(0, Math.min(PETRIFIED_ROCK_LIFETIME_SECONDS, remainingSeconds));
  const elapsedSeconds = PETRIFIED_ROCK_LIFETIME_SECONDS - clampedRemaining;
  const frameDuration = PETRIFIED_ROCK_LIFETIME_SECONDS / 4;
  return Math.min(6, 3 + Math.floor(elapsedSeconds / frameDuration));
}

/**
 * Renders all pushable stone blocks in the game state.
 */
export function renderBlocks(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cellW: number,
  cellH: number,
) {
  for (const block of state.blocks) {
    const bx = block.x * cellW;
    const by = block.y * cellH;

    renderBlockShadow(ctx, bx, by, cellW, cellH);
    renderBlockFace(ctx, bx, by, cellW, cellH);
    renderBlockGlyph(ctx, bx, by, cellW, cellH);

    if (block.sliding && block.slideDir && (block.hammerPauseSeconds ?? 0) <= 0) {
      renderBlockSpeedLines(ctx, bx, by, cellW, cellH, block.slideDir);
    }
  }
}
