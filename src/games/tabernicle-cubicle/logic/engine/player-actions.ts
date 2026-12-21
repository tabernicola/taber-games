import type { GameState, Hammer, StoneBlock } from "../types";
import type { InputState } from "./dir";
import { getDirDelta } from "./dir";
import { findHammerAt, findHammerAtCell } from "./hammers";
import { isWalkableForPlayer } from "./collision";
import { isEggFlying } from "./egg-displacement";
import { pushFrozenBall } from "./creature-simulation";
import {
  playBlockBreak,
  playBlockSlide,
  playClubSmash,
  playEggCollect,
  playFire,
  playHammerImpact,
  playFootstep,
  playStageClear,
  playSuccess,
} from "../audio";
import {
  DIRECTION_HOLD_TO_MOVE_SECONDS,
  HAMMER_SWING_DURATION_SECONDS,
  PLAYER_MOVE_TILES_PER_SECOND,
  PLAYER_PUSH_ANIMATION_DURATION_SECONDS,
  PLAYER_PUSH_IMPACT_TIME_SECONDS,
} from "./constants";
import { collectPrizeAt } from "./prize-collection";
import { isDamagedFloor } from "./damaged-floor";

/** Reduces player cooldowns and returns completed actions to idle. */
export function advancePlayerTimers(p: GameState["player"], dt: number): void {
  if (p.invincibleTimer > 0) p.invincibleTimer = Math.max(0, p.invincibleTimer - dt);
  if (p.actionTimer > 0) {
    p.actionTimer = Math.max(0, p.actionTimer - dt);
    if (p.actionTimer === 0 && p.action !== "walking") {
      p.push = undefined;
      p.action = "idle";
    }
  }
}

/** Starts the hammer rotation caused by the player's push. */
export function handlePlayerHitHammer(
  state: GameState,
  p: GameState["player"],
  hammerAtTarget: { hammer: Hammer; isHead: boolean } | undefined,
): void {
  if (!hammerAtTarget || !findHammerAtCell(state.hammers, p.tileX, p.tileY)) return;

  const hammerIdx = state.hammers.findIndex((h) => h.id === hammerAtTarget.hammer.id);
  if (hammerIdx < 0 || state.hammers[hammerIdx].rotationAnimation) return;

  const hammer = state.hammers[hammerIdx];

  let rotationDelta = 90;
  const rot = hammer.rotation % 360;
  switch (rot) {
    case 0:
      rotationDelta = p.dir === "right" ? 90 : -90;
      break;
    case 90:
      rotationDelta = p.dir === "down" ? 90 : -90;
      break;
    case 180:
      rotationDelta = p.dir === "left" ? 90 : -90;
      break;
    case 270:
      rotationDelta = p.dir === "up" ? 90 : -90;
      break;
  }

  state.hammers[hammerIdx].rotationAnimation = {
    startRotation: hammer.rotation,
    rotationDelta,
    elapsedSeconds: 0,
    durationSeconds: HAMMER_SWING_DURATION_SECONDS,
  };
  playHammerImpact();
}

/** Breaks a block against a wall or starts it sliding away from the player. */
export function handlePlayerPushBlock(
  state: GameState,
  p: GameState["player"],
  blockAtTarget: StoneBlock | undefined,
  dx: number,
  dy: number,
  gridCols: number,
  gridRows: number,
): void {
  if (!blockAtTarget) return;

  const behindX = p.tileX + dx * 2;
  const behindY = p.tileY + dy * 2;
  const isBehindInBounds = behindX >= 0 && behindX < gridCols && behindY >= 0 && behindY < gridRows;
  const hitsWall =
    !isBehindInBounds ||
    state.grid[behindY][behindX] === "wall" ||
    isDamagedFloor(state.damagedFloor, behindX, behindY);

  if (hitsWall) {
    breakPushedBlock(state, p, blockAtTarget);
    return;
  }

  const isBehindBlocked =
    state.grid[behindY][behindX] === "volcano" ||
    state.mounds.some((mound) => mound.x === behindX && mound.y === behindY) ||
    state.blocks.some((block) => block.tileX === behindX && block.tileY === behindY);
  if (isBehindBlocked) return;
  blockAtTarget.sliding = true;
  blockAtTarget.slideDir = p.dir;
  playBlockSlide();
}

/** Removes a block pushed into a wall and creates its break effect. */
function breakPushedBlock(state: GameState, player: GameState["player"], block: StoneBlock): void {
  playBlockBreak();
  state.blocks.splice(state.blocks.indexOf(block), 1);
  state.blockBreakEffects.push({
    x: block.x,
    y: block.y,
    dir: player.dir,
    timeRemaining: 0.4,
    duration: 0.4,
  });
}

/** Creates a forward-moving flame and starts the shooting action. */
export function handlePlayerShootFlame(
  state: GameState,
  p: GameState["player"],
  dx: number,
  dy: number,
): void {
  p.action = "shooting";
  p.actionTimer = 0.18;
  playFire();

  state.flames.push({
    id: `flame-${Date.now()}-${Math.random()}`,
    x: p.x + dx * 0.7,
    y: p.y + dy * 0.7,
    dir: p.dir,
    speed: 13.0,
    alive: true,
    originX: p.x + dx * 0.7,
    originY: p.y + dy * 0.7,
  });
}

/** Resolves a fire press against a hammer, block, or empty tile. */
export function handlePlayerActions(
  state: GameState,
  input: InputState,
  p: GameState["player"],
  gridCols: number,
  gridRows: number,
): void {
  if (!input.firePressed || p.action === "shooting" || p.action === "hit" || p.action === "pushing")
    return;

  const { dx, dy } = getDirDelta(p.dir);
  const targetX = p.tileX + dx;
  const targetY = p.tileY + dy;
  const hammerAtTarget = findHammerAt(state.hammers, targetX, targetY);
  const blockAtTarget = state.blocks.find(
    (block) => !block.sliding && block.tileX === targetX && block.tileY === targetY,
  );
  const frozenBallAtTarget = state.creatures.find(
    (creature) =>
      creature.alive &&
      creature.kind === "ball" &&
      (creature.frozenSecondsRemaining ?? 0) > 0 &&
      !creature.pushedDirection &&
      creature.tileX === targetX &&
      creature.tileY === targetY,
  );

  if (hammerAtTarget) {
    if (!p.moving && findHammerAtCell(state.hammers, p.tileX, p.tileY)) {
      startPlayerPush(p, "hammer", hammerAtTarget.hammer.id, targetX, targetY);
    }
  } else if (blockAtTarget) {
    if (!p.moving) startPlayerPush(p, "block", blockAtTarget.id, targetX, targetY);
  } else if (frozenBallAtTarget) {
    if (!p.moving) startPlayerPush(p, "frozenBall", frozenBallAtTarget.id, targetX, targetY);
  } else {
    handlePlayerShootFlame(state, p, dx, dy);
  }
}

/** Records the exact target and locks the player until the animation completes. */
function startPlayerPush(
  player: GameState["player"],
  kind: "block" | "hammer" | "frozenBall",
  targetId: string,
  targetX: number,
  targetY: number,
): void {
  player.action = "pushing";
  player.actionTimer = PLAYER_PUSH_ANIMATION_DURATION_SECONDS;
  player.push = { kind, targetId, targetX, targetY, direction: player.dir, impactApplied: false };
}

/** Applies a pending push once and returns the block's post-impact time for this step. */
export function advancePlayerPush(
  state: GameState,
  dt: number,
  cols: number,
  rows: number,
): { id: string; dt: number } | undefined {
  const player = state.player;
  const push = player.push;
  if (player.action !== "pushing") {
    player.push = undefined;
    return;
  }
  if (!push || push.impactApplied) return;
  const elapsedAfter =
    PLAYER_PUSH_ANIMATION_DURATION_SECONDS - Math.max(0, player.actionTimer - dt);
  if (elapsedAfter + 1e-9 < PLAYER_PUSH_IMPACT_TIME_SECONDS) return;
  const untilImpact = Math.max(
    0,
    player.actionTimer - (PLAYER_PUSH_ANIMATION_DURATION_SECONDS - PLAYER_PUSH_IMPACT_TIME_SECONDS),
  );
  player.push = { ...push, impactApplied: true };
  const { dx, dy } = getDirDelta(push.direction);
  if (
    player.moving ||
    player.dir !== push.direction ||
    player.tileX + dx !== push.targetX ||
    player.tileY + dy !== push.targetY
  )
    return;
  const block = applyPlayerPushImpact(state, cols, rows);
  if (block) return { id: block.id, dt: Math.max(0, dt - untilImpact) };
}

/** Revalidates the captured object and resolves the impact against its current surroundings. */
function applyPlayerPushImpact(
  state: GameState,
  cols: number,
  rows: number,
): StoneBlock | undefined {
  const player = state.player;
  const push = player.push;
  if (!push) return;
  const { dx, dy } = getDirDelta(push.direction);
  if (push.kind === "block") {
    const block = state.blocks.find(
      (candidate) =>
        candidate.id === push.targetId &&
        !candidate.sliding &&
        candidate.tileX === push.targetX &&
        candidate.tileY === push.targetY,
    );
    handlePlayerPushBlock(state, player, block, dx, dy, cols, rows);
    if (block?.sliding) return block;
  } else if (push.kind === "hammer") {
    const hammer = findHammerAt(state.hammers, push.targetX, push.targetY);
    if (hammer?.hammer.id === push.targetId) handlePlayerHitHammer(state, player, hammer);
  } else {
    const creature = state.creatures.find(
      (candidate) =>
        candidate.id === push.targetId &&
        candidate.alive &&
        candidate.kind === "ball" &&
        (candidate.frozenSecondsRemaining ?? 0) > 0 &&
        !candidate.pushedDirection &&
        candidate.tileX === push.targetX &&
        candidate.tileY === push.targetY,
    );
    if (creature && pushFrozenBall(state, creature, push.direction)) playBlockSlide();
  }
}

/** Creates or removes a mound in the tile immediately ahead of the player. */
export function handleClubSmash(
  state: GameState,
  input: InputState,
  p: GameState["player"],
  gridCols: number,
  gridRows: number,
): void {
  if (!input.clubPressed || p.action === "smashing" || p.action === "hit" || p.action === "pushing")
    return;

  p.action = "smashing";
  p.actionTimer = 0.22;
  playClubSmash();

  const { dx, dy } = getDirDelta(p.dir);
  const targetX = p.tileX + dx;
  const targetY = p.tileY + dy;

  if (targetX < 0 || targetX >= gridCols || targetY < 0 || targetY >= gridRows) return;
  alterMoundAtTarget(state, targetX, targetY);
}

/** Removes a mound or places one on an eligible empty tile. */
function alterMoundAtTarget(state: GameState, targetX: number, targetY: number): void {
  const moundIndex = state.mounds.findIndex((mound) => mound.x === targetX && mound.y === targetY);
  if (moundIndex >= 0) {
    state.mounds.splice(moundIndex, 1);
    return;
  }
  const cell = state.grid[targetY][targetX];
  const isGround =
    cell !== "rough" &&
    !isDamagedFloor(state.damagedFloor, targetX, targetY) &&
    !findHammerAtCell(state.hammers, targetX, targetY) &&
    (cell === "empty" || (cell === "lava" && state.filledLava[targetY][targetX]));
  const hasBlock = state.blocks.some((block) => block.tileX === targetX && block.tileY === targetY);
  const hasCreature = state.creatures.some(
    (creature) => creature.alive && creature.tileX === targetX && creature.tileY === targetY,
  );
  const hasEgg = state.eggs.some((egg) => !egg.collected && egg.x === targetX && egg.y === targetY);
  if (isGround && !hasBlock && !hasCreature && !hasEgg) {
    state.mounds.push({ x: targetX, y: targetY });
  }
}

/** Advances an existing player movement or begins movement from held input. */
export function advancePlayerMovement(
  state: GameState,
  input: InputState,
  p: GameState["player"],
  dt: number,
): void {
  if (p.action === "pushing") return;
  if (p.moving) {
    advanceMovingPlayer(state, p, dt);
    return;
  }
  if (!input.direction || p.action === "hit") return;
  if (input.directionChanged || input.direction !== p.dir) {
    p.dir = input.direction;
    p.sameDirTime = 0;
    return;
  }
  p.sameDirTime += dt;
  if (p.sameDirTime <= DIRECTION_HOLD_TO_MOVE_SECONDS) return;
  beginPlayerMovement(state, p);
}

/** Advances an active move and handles its arrival on a tile. */
function advanceMovingPlayer(state: GameState, player: GameState["player"], dt: number): void {
  if (isDamagedFloor(state.damagedFloor, player.targetX, player.targetY)) {
    player.x = player.startX;
    player.y = player.startY;
    player.moving = false;
    player.moveProgress = 0;
    if (player.action === "walking") player.action = "idle";
    return;
  }
  player.moveProgress += PLAYER_MOVE_TILES_PER_SECOND * dt;
  if (player.moveProgress < 1) {
    player.x = player.startX + (player.targetX - player.startX) * player.moveProgress;
    player.y = player.startY + (player.targetY - player.startY) * player.moveProgress;
    return;
  }
  player.tileX = player.targetX;
  player.tileY = player.targetY;
  player.x = player.tileX;
  player.y = player.tileY;
  player.moving = false;
  player.moveProgress = 0;
  playFootstep();
  if (player.action === "walking") player.action = "idle";
  collectEggAtPlayer(state, player);
  collectPrizesAtPlayer(state, player);
}

/** Collects the prize on the player's tile without affecting egg-based level completion. */
export function collectPrizesAtPlayer(state: GameState, player: GameState["player"]): void {
  collectPrizeAt(state, player.tileX, player.tileY, 1);
}

/** Collects the egg on the player's tile and checks for a level win. */
export function collectEggAtPlayer(state: GameState, player: GameState["player"]): void {
  const egg = state.eggs.find(
    (candidate) =>
      !candidate.collected &&
      !isEggFlying(candidate) &&
      candidate.x === player.tileX &&
      candidate.y === player.tileY,
  );
  if (!egg) return;
  egg.collected = true;
  state.eggsCollected++;
  state.score += 150;
  playEggCollect();
  if (state.eggsCollected < state.totalEggs) return;
  state.status = "level_won";
  playStageClear();
  playSuccess();
}

/** Starts a move in the player's currently selected direction when walkable. */
function beginPlayerMovement(state: GameState, player: GameState["player"]): void {
  const { dx, dy } = getDirDelta(player.dir);
  const targetX = player.tileX + dx;
  const targetY = player.tileY + dy;
  const canWalk = isWalkableForPlayer(
    targetX,
    targetY,
    state.grid,
    state.filledLava,
    state.mounds,
    state.blocks,
    state.hammers,
    state.creatures,
    state.damagedFloor,
  );
  if (!canWalk) return;
  player.moving = true;
  player.moveProgress = 0;
  player.startX = player.tileX;
  player.startY = player.tileY;
  player.targetX = targetX;
  player.targetY = targetY;
  player.action = "walking";
}
