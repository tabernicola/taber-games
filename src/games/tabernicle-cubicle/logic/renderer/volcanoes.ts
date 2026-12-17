import type { CreatureKind, GameState, VolcanoSpawn } from "../types";
import { VOLCANO_OPEN_DURATION_SECONDS } from "../engine/constants";

/**
 * Renders the base cone of a volcano spawner.
 * Dark brown cone with thick outline.
 */
function renderVolcanoBase(
  ctx: CanvasRenderingContext2D,
  vx: number,
  vy: number,
  cellW: number,
  cellH: number,
  kind: CreatureKind,
) {
  ctx.fillStyle = kind === "runner" ? "#172c43" : kind === "bomb" ? "#2a1828" : "#382015";
  ctx.beginPath();
  ctx.moveTo(vx + cellW * 0.1, vy + cellH * 0.95);
  ctx.lineTo(vx + cellW * 0.35, vy + cellH * 0.25);
  ctx.lineTo(vx + cellW * 0.65, vy + cellH * 0.25);
  ctx.lineTo(vx + cellW * 0.9, vy + cellH * 0.95);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = kind === "runner" ? "#081522" : kind === "bomb" ? "#140814" : "#1b0d07";
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

/**
 * Renders the glowing lava crater at the volcano top.
 * Pulsating orange/red glow animation.
 */
function renderVolcanoCrater(
  ctx: CanvasRenderingContext2D,
  vx: number,
  vy: number,
  cellW: number,
  cellH: number,
  t: number,
  kind: CreatureKind,
) {
  const glowPulse = Math.sin(t * 5) * 0.2 + 0.8;
  ctx.fillStyle =
    kind === "runner"
      ? `rgb(${Math.floor(60 * glowPulse)}, ${Math.floor(220 * glowPulse)}, 255)`
      : kind === "bomb"
        ? `rgb(255, ${Math.floor(42 * glowPulse)}, ${Math.floor(110 * glowPulse)})`
        : `rgb(255, ${Math.floor(120 * glowPulse)}, 0)`;
  ctx.beginPath();
  ctx.ellipse(vx + cellW * 0.5, vy + cellH * 0.25, cellW * 0.22, cellH * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Renders the rising smoke puff from the volcano.
 * Semi-transparent gray circle that rises over time.
 */
function renderVolcanoSmoke(
  ctx: CanvasRenderingContext2D,
  vx: number,
  vy: number,
  cellW: number,
  cellH: number,
  t: number,
  kind: CreatureKind,
) {
  const smokeY = vy + cellH * 0.1 - ((t * 20) % 20);
  ctx.fillStyle =
    kind === "runner"
      ? "rgba(100, 190, 245, 0.42)"
      : kind === "bomb"
        ? "rgba(255, 90, 140, 0.38)"
        : "rgba(180, 160, 150, 0.35)";
  ctx.beginPath();
  ctx.arc(vx + cellW * 0.5, smokeY, cellW * 0.15, 0, Math.PI * 2);
  ctx.fill();
}

const VOLCANO_FRAMES = 8;
const VOLCANO_FRAME_SIZE = 128;

/**
 * Picks the sprite frame: the first one at rest, opening forwards and closing in reverse.
 */
export function getVolcanoFrameIndex(spawn: VolcanoSpawn | undefined): number {
  if (!spawn) return 0;
  const progress = Math.min(1, spawn.elapsedSeconds / VOLCANO_OPEN_DURATION_SECONDS);
  const frame = Math.min(VOLCANO_FRAMES - 1, Math.floor(progress * VOLCANO_FRAMES));
  return spawn.phase === "opening" ? frame : VOLCANO_FRAMES - 1 - frame;
}

/**
 * Draws one volcano frame.
 */
function renderVolcanoSprite(
  ctx: CanvasRenderingContext2D,
  sprite: HTMLImageElement,
  volcano: GameState["volcanoes"][number],
  cellW: number,
  cellH: number,
) {
  ctx.save();
  ctx.drawImage(
    sprite,
    getVolcanoFrameIndex(volcano.spawn) * VOLCANO_FRAME_SIZE,
    0,
    VOLCANO_FRAME_SIZE,
    VOLCANO_FRAME_SIZE,
    volcano.x * cellW,
    volcano.y * cellH,
    cellW,
    cellH,
  );
  ctx.restore();
}

/**
 * Renders all volcano spawners, using the sprite sheet once it has loaded and
 * the vector fallback before that.
 */
export function renderVolcanoes(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cellW: number,
  cellH: number,
  t: number,
  sprite: HTMLImageElement | null = null,
) {
  for (const volcano of state.volcanoes) {
    if (sprite?.complete && sprite.naturalWidth > 0) {
      renderVolcanoSprite(ctx, sprite, volcano, cellW, cellH);
      continue;
    }
    renderVolcanoFallback(ctx, volcano, cellW, cellH, t);
  }
}

/** Draws the original vector volcano (base, crater and smoke). */
function renderVolcanoFallback(
  ctx: CanvasRenderingContext2D,
  volcano: GameState["volcanoes"][number],
  cellW: number,
  cellH: number,
  t: number,
) {
  const vx = volcano.x * cellW;
  const vy = volcano.y * cellH;
  const kind: CreatureKind = "ball";
  renderVolcanoBase(ctx, vx, vy, cellW, cellH, kind);
  renderVolcanoCrater(ctx, vx, vy, cellW, cellH, t, kind);
  renderVolcanoSmoke(ctx, vx, vy, cellW, cellH, t, kind);
}
