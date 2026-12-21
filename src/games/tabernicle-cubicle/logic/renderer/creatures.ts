import type { GameState } from "../types";
import {
  BOMB_BLAST_DOWN,
  BOMB_BLAST_LEFT,
  BOMB_BLAST_RIGHT,
  BOMB_BLAST_UP,
  BOMB_EXPLOSION_DURATION_SECONDS,
  BOMB_PRE_EXPLOSION_DURATION_SECONDS,
  RUNNER_FREEZE_DURATION_SECONDS,
  ENEMY_BREAK_ANIMATION_DURATION_SECONDS,
  ENEMY_FREEZE_ANIMATION_DURATION_SECONDS,
  GOLEM_KICK_ANIMATION_DURATION_SECONDS,
  GOLEM_KICK_FRAME_COUNT,
} from "../engine/constants";
import {
  getFrozenBallFrameIndex,
  getPetrifiedBreakFrameIndex,
  getPetrifiedFrameIndex,
  getPetrifiedThawFrameIndex,
} from "./blocks";

const PETRIFIED_RUNNER_FRAMES = 8;
const PETRIFIED_FRAMES = 8;
const BOMB_SHEET_COLS = 8;
const BOMB_SHEET_ROWS = 6;

/**
 * Renders the fiery body of a lava creature.
 * Orange circle with red outline and bounce animation.
 */
function renderCreatureBody(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cellW: number,
  cellH: number,
  crBounce: number,
) {
  ctx.fillStyle = "#ff4400";
  ctx.beginPath();
  ctx.arc(cx + cellW * 0.5, cy + cellH * 0.5 + crBounce, cellW * 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#4d1000";
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

/**
 * Renders the spiky flame tuft on top of the creature.
 * Yellow triangle that follows the bounce animation.
 */
function renderCreatureFlameTuft(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cellW: number,
  cellH: number,
  crBounce: number,
) {
  ctx.fillStyle = "#ffaa00";
  ctx.beginPath();
  ctx.moveTo(cx + cellW * 0.5, cy + cellH * 0.15 + crBounce);
  ctx.lineTo(cx + cellW * 0.35, cy + cellH * 0.35 + crBounce);
  ctx.lineTo(cx + cellW * 0.65, cy + cellH * 0.35 + crBounce);
  ctx.closePath();
  ctx.fill();
}

/**
 * Renders the glowing eyes of a lava creature.
 * Yellow sclera with black pupils.
 */
function renderCreatureEyes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cellW: number,
  cellH: number,
  crBounce: number,
) {
  ctx.fillStyle = "#ffff00";
  ctx.beginPath();
  ctx.arc(cx + cellW * 0.4, cy + cellH * 0.48 + crBounce, cellW * 0.08, 0, Math.PI * 2);
  ctx.arc(cx + cellW * 0.6, cy + cellH * 0.48 + crBounce, cellW * 0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#000000";
  ctx.beginPath();
  ctx.arc(cx + cellW * 0.4, cy + cellH * 0.48 + crBounce, cellW * 0.04, 0, Math.PI * 2);
  ctx.arc(cx + cellW * 0.6, cy + cellH * 0.48 + crBounce, cellW * 0.04, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Renders a lava creature sprite.
 */
function renderBallCreature(
  ctx: CanvasRenderingContext2D,
  creature: GameState["creatures"][number],
  sprite: HTMLImageElement,
  petrifiedRock: HTMLImageElement | null,
  cellW: number,
  cellH: number,
): void {
  if (
    (creature.frozenSecondsRemaining ?? 0) > 0 &&
    petrifiedRock?.complete &&
    petrifiedRock.naturalWidth > 0
  ) {
    const frameW = petrifiedRock.naturalWidth / PETRIFIED_FRAMES;
    const frameIndex = getFrozenBallFrameIndex(creature.frozenSecondsRemaining ?? 0);
    ctx.drawImage(
      petrifiedRock,
      frameIndex * frameW,
      0,
      frameW,
      petrifiedRock.naturalHeight,
      creature.x * cellW,
      creature.y * cellH,
      cellW,
      cellH,
    );
    return;
  }
  renderCreatureSprite(ctx, creature, sprite, cellW, cellH, 1);
}

/**
 * Renders a runner creature sprite, using the 8-frame petrified runner sheet while frozen.
 */
function renderRunnerCreature(
  ctx: CanvasRenderingContext2D,
  creature: GameState["creatures"][number],
  sprite: HTMLImageElement,
  petrifiedRunner: HTMLImageElement | null,
  cellW: number,
  cellH: number,
): void {
  const frozenRemaining = creature.frozenSecondsRemaining ?? 0;
  if (
    isPetrifiedAnimationActive(creature) &&
    renderPetrifiedCreature(ctx, creature, petrifiedRunner, frozenRemaining, cellW, cellH, 1.5)
  )
    return;
  renderCreatureSprite(ctx, creature, sprite, cellW, cellH, 1.5);
}

/** Renders a runner or golem through the shared freeze, idle, and thaw countdown frames. */
function renderPetrifiedCreature(
  ctx: CanvasRenderingContext2D,
  creature: GameState["creatures"][number],
  sprite: HTMLImageElement | null,
  frozenRemaining: number,
  cellW: number,
  cellH: number,
  scale: number,
): boolean {
  if (!sprite?.complete || sprite.naturalWidth === 0) return false;
  const frameIndex = getEnemyPetrifiedFrame(creature, frozenRemaining);
  const frameW = sprite.naturalWidth / PETRIFIED_RUNNER_FRAMES;
  const frameH = sprite.naturalHeight;
  const drawW = cellW * scale;
  const drawH = drawW * (frameH / frameW);
  const drawX = creature.x * cellW + (cellW - drawW) / 2;
  const drawY = creature.y * cellH + (cellH - drawH) / 2 - cellH * 0.15;
  ctx.drawImage(sprite, frameIndex * frameW, 0, frameW, frameH, drawX, drawY, drawW, drawH);
  return true;
}

/** Whether the enemy currently has a freeze, thaw, or statue-break animation. */
function isPetrifiedAnimationActive(creature: GameState["creatures"][number]): boolean {
  return (
    (creature.frozenSecondsRemaining ?? 0) > 0 ||
    creature.thawingSecondsRemaining !== undefined ||
    creature.petrifiedBreakSecondsRemaining !== undefined
  );
}

/** Chooses the correct sprite frame for freezing, thawing, or breaking a statue. */
function getEnemyPetrifiedFrame(
  creature: GameState["creatures"][number],
  frozenRemaining: number,
): number {
  if (creature.petrifiedBreakSecondsRemaining !== undefined) {
    const progress =
      1 - creature.petrifiedBreakSecondsRemaining / ENEMY_BREAK_ANIMATION_DURATION_SECONDS;
    return getPetrifiedBreakFrameIndex(progress);
  }
  if (creature.thawingSecondsRemaining !== undefined) {
    return getPetrifiedThawFrameIndex(creature.thawingSecondsRemaining);
  }
  const ageSeconds = Math.max(0, RUNNER_FREEZE_DURATION_SECONDS - frozenRemaining);
  if (ageSeconds >= ENEMY_FREEZE_ANIMATION_DURATION_SECONDS) {
    return getPetrifiedThawFrameIndex(frozenRemaining);
  }
  return getPetrifiedFrameIndex(Math.min(ageSeconds, ENEMY_FREEZE_ANIMATION_DURATION_SECONDS));
}

/**
 * Draws a creature's current animation frame and adds a visible overlay while it is frozen.
 */
function renderCreatureSprite(
  ctx: CanvasRenderingContext2D,
  creature: GameState["creatures"][number],
  sprite: HTMLImageElement,
  cellW: number,
  cellH: number,
  scale: number = 1,
  frameColOverride?: number,
): void {
  const frameW = sprite.naturalWidth / 8;
  const frameH = sprite.naturalHeight / 4;
  const frameRow =
    creature.dir === "down" ? 0 : creature.dir === "up" ? 1 : creature.dir === "left" ? 2 : 3;
  const distanceToTarget = Math.hypot(creature.tileX - creature.x, creature.tileY - creature.y);
  const progress = Math.max(0, Math.min(1, 1 - distanceToTarget));
  const frameCol =
    frameColOverride ?? (distanceToTarget > 0.02 ? Math.min(7, Math.floor(progress * 8)) : 0);
  const drawW = cellW * scale;
  const drawH = drawW * (frameH / frameW);
  const drawX = creature.x * cellW + (cellW - drawW) / 2;
  const drawY = creature.y * cellH + (cellH - drawH) / 2 - (scale > 1 ? cellH * 0.15 : 0);

  ctx.drawImage(
    sprite,
    frameCol * frameW,
    frameRow * frameH,
    frameW,
    frameH,
    drawX,
    drawY,
    drawW,
    drawH,
  );
  if ((creature.frozenSecondsRemaining ?? 0) > 0) {
    ctx.fillStyle = "rgba(130, 225, 255, 0.38)";
    ctx.fillRect(drawX, drawY, drawW, drawH);
  }
}

/**
 * Renders a bomb enemy using its 8x6 spritesheet (rows 0-3 walk, row 4 pre-explosion, row 5 explosion).
 */
function renderBombCreature(
  ctx: CanvasRenderingContext2D,
  creature: GameState["creatures"][number],
  sprite: HTMLImageElement,
  cellW: number,
  cellH: number,
): void {
  const frameW = sprite.naturalWidth / BOMB_SHEET_COLS;
  const frameH = sprite.naturalHeight / BOMB_SHEET_ROWS;
  const phase = creature.bombPhase ?? "running";
  const timer = creature.bombPhaseElapsedSeconds ?? 0;

  if (phase === "exploding") {
    const progress = Math.min(1, timer / BOMB_EXPLOSION_DURATION_SECONDS);
    const frameCol = Math.min(BOMB_SHEET_COLS - 1, Math.floor(progress * BOMB_SHEET_COLS));
    const scaleProgress = 0.25 + 0.75 * Math.min(1, progress / 0.85);
    const drawW = cellW * (BOMB_BLAST_LEFT + 1 + BOMB_BLAST_RIGHT) * scaleProgress;
    const drawH = cellH * (BOMB_BLAST_UP + 1 + BOMB_BLAST_DOWN) * scaleProgress;
    const centerX = (creature.x + 0.5) * cellW;
    const centerY = (creature.y + 0.5) * cellH;
    ctx.drawImage(
      sprite,
      frameCol * frameW,
      5 * frameH,
      frameW,
      frameH,
      centerX - drawW / 2,
      centerY - drawH / 2,
      drawW,
      drawH,
    );
    return;
  }

  let frameRow: number;
  let frameCol: number;
  let scale = 1.15;
  if (phase === "priming") {
    const progress = Math.min(1, timer / BOMB_PRE_EXPLOSION_DURATION_SECONDS);
    frameRow = 4;
    frameCol = Math.min(BOMB_SHEET_COLS - 1, Math.floor(progress * BOMB_SHEET_COLS));
    scale = 1.2 + Math.sin(progress * Math.PI * 6) * 0.08;
  } else {
    frameRow =
      creature.dir === "down" ? 0 : creature.dir === "up" ? 1 : creature.dir === "left" ? 2 : 3;
    const distanceToTarget = Math.hypot(creature.tileX - creature.x, creature.tileY - creature.y);
    const progress = Math.max(0, Math.min(1, 1 - distanceToTarget));
    frameCol =
      distanceToTarget > 0.02
        ? Math.min(BOMB_SHEET_COLS - 1, Math.floor(progress * BOMB_SHEET_COLS))
        : 0;
  }

  const drawW = cellW * scale;
  const drawH = drawW * (frameH / frameW);
  const drawX = creature.x * cellW + (cellW - drawW) / 2;
  const drawY = creature.y * cellH + (cellH - drawH) / 2 - cellH * 0.08;
  ctx.drawImage(
    sprite,
    frameCol * frameW,
    frameRow * frameH,
    frameW,
    frameH,
    drawX,
    drawY,
    drawW,
    drawH,
  );
}

/**
 * Renders all lava creatures in the game state.
 * Selects the matching sprite sheet and skips dead creatures.
 */
export function renderCreatures(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cellW: number,
  cellH: number,
  t: number,
  spritesheet: HTMLImageElement | null,
  runnerSpritesheet: HTMLImageElement | null,
  bombSpritesheet: HTMLImageElement | null,
  golemSpritesheet: HTMLImageElement | null,
  golemKickSpritesheet: HTMLImageElement | null,
  petrifiedRunner: HTMLImageElement | null,
  petrifiedRock: HTMLImageElement | null,
  petrifiedGolem: HTMLImageElement | null,
) {
  for (const cr of state.creatures) {
    if (!cr.alive) continue;
    if (cr.kind === "bomb") {
      if (bombSpritesheet?.complete && bombSpritesheet.naturalWidth > 0) {
        renderBombCreature(ctx, cr, bombSpritesheet, cellW, cellH);
        continue;
      }
    }
    if (cr.kind === "golem") {
      const frozenRemaining = cr.frozenSecondsRemaining ?? 0;
      if (
        isPetrifiedAnimationActive(cr) &&
        renderPetrifiedCreature(ctx, cr, petrifiedGolem, frozenRemaining, cellW, cellH, 1.3)
      )
        continue;
      const kickRemaining = cr.golemKickSecondsRemaining ?? 0;
      const isKicking =
        kickRemaining > 0 &&
        golemKickSpritesheet?.complete &&
        golemKickSpritesheet.naturalWidth > 0;
      const sprite = isKicking ? golemKickSpritesheet : golemSpritesheet;
      if (sprite?.complete && sprite.naturalWidth > 0) {
        const kickFrame = isKicking
          ? Math.min(
              7,
              Math.floor(
                ((GOLEM_KICK_ANIMATION_DURATION_SECONDS - kickRemaining) /
                  GOLEM_KICK_ANIMATION_DURATION_SECONDS) *
                  GOLEM_KICK_FRAME_COUNT,
              ),
            )
          : undefined;
        renderCreatureSprite(ctx, cr, sprite, cellW, cellH, 1.3, kickFrame);
        continue;
      }
    }
    const creatureSprite = cr.kind === "runner" ? runnerSpritesheet : spritesheet;

    if (creatureSprite?.complete && creatureSprite.naturalWidth > 0) {
      if (cr.kind === "runner") {
        renderRunnerCreature(ctx, cr, creatureSprite, petrifiedRunner, cellW, cellH);
      } else {
        renderBallCreature(ctx, cr, creatureSprite, petrifiedRock, cellW, cellH);
      }
      continue;
    }

    const isRunner = cr.kind === "runner";
    const scale = isRunner ? 1.2 : 1;
    const scaledCellW = cellW * scale;
    const scaledCellH = cellH * scale;
    const cx = cr.x * cellW + (cellW - scaledCellW) / 2;
    const cy = cr.y * cellH + (cellH - scaledCellH) / 2 - (isRunner ? cellH * 0.1 : 0);
    const crBounce = Math.sin(t * 8 + cr.x) * 3;

    renderCreatureBody(ctx, cx, cy, scaledCellW, scaledCellH, crBounce);
    renderCreatureFlameTuft(ctx, cx, cy, scaledCellW, scaledCellH, crBounce);
    renderCreatureEyes(ctx, cx, cy, scaledCellW, scaledCellH, crBounce);
  }
}
