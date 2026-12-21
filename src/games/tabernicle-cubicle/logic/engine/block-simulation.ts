import type { Direction, GameState, Hammer } from "../types";
import { getDirDelta } from "./dir";
import {
  HAMMER_SWING_DURATION_SECONDS,
  PLAYER_DEATH_ANIMATION_DURATION_SECONDS,
} from "./constants";
import {
  findHammerImpactAt,
  getHammerHeadPosition,
  findSpringAt,
  findSpringAtMechanism,
  getHammerImpactRotation,
  getHammerLaunchDirection,
  findHammerAtCell,
} from "./hammers";
import {
  SPRING_ANIMATION_DURATION_SECONDS,
  SPRING_COMPRESSION_DURATION_SECONDS,
  SPRING_TRIGGER_DISTANCE_TILES,
} from "../springs";
import { playBlockStop, playHammerImpact, playHurt, playIceLava, playSpringImpact } from "../audio";
import { displaceEggAt } from "./egg-displacement";
import { isDamagedFloor } from "./damaged-floor";

const HAMMER_HEAD_HIT_RADIUS = 0.58;
const HAMMER_SWEEP_STEP_DEGREES = 3;
type StoneBlock = GameState["blocks"][number];
type Spring = GameState["springs"][number];

/** Advances spring animations and all moving blocks for one frame. */
export function updateBlocks(
  state: GameState,
  dt: number,
  gridCols: number,
  gridRows: number,
  newlyPushedBlock?: { id: string; dt: number },
): void {
  updateSpringAnimations(state, dt);
  for (let index = state.blocks.length - 1; index >= 0; index--) {
    const block = state.blocks[index];
    const blockDt = block.id === newlyPushedBlock?.id ? newlyPushedBlock.dt : dt;
    advanceBlock(state, block, index, blockDt, gridCols, gridRows);
  }
}

/** Advances hammer swings and launches blocks or frozen balls struck by the head. */
export function updateHammerSwings(state: GameState, dt: number): void {
  for (const hammer of state.hammers) {
    const animation = hammer.rotationAnimation;
    if (!animation) continue;

    const startProgress = animation.elapsedSeconds / animation.durationSeconds;
    animation.elapsedSeconds = Math.min(animation.durationSeconds, animation.elapsedSeconds + dt);
    const endProgress = animation.elapsedSeconds / animation.durationSeconds;
    const startAngle = animation.startRotation + animation.rotationDelta * startProgress;
    const endAngle = animation.startRotation + animation.rotationDelta * endProgress;
    const hit = findBlockHitByHammer(state, hammer, animation, startAngle, endAngle);
    if (hit) {
      hammer.rotation = getRotationBeforeImpact(hit.rotation, animation.rotationDelta);
      hammer.rotationAnimation = undefined;
      playHammerImpact();
      if ("block" in hit) launchBlockFromHammer(hit.block, hammer);
      else launchFrozenBallFromHammer(hit.creature, hammer);
      continue;
    }

    if (animation.elapsedSeconds >= animation.durationSeconds) {
      hammer.rotation = normalizeRotation(animation.startRotation + animation.rotationDelta);
      hammer.rotationAnimation = undefined;
    }
  }
}

/** Stops the hammer on the cardinal angle 90 degrees farther along its swing. */
function getRotationBeforeImpact(hitRotation: number, rotationDelta: number): number {
  const impactRotation = Math.round(hitRotation / 90) * 90;
  return normalizeRotation(impactRotation);
}

/** Finds the first block or frozen ball touched during the hammer head's swept arc. */
function findBlockHitByHammer(
  state: GameState,
  hammer: GameState["hammers"][number],
  animation: NonNullable<GameState["hammers"][number]["rotationAnimation"]>,
  startAngle: number,
  endAngle: number,
):
  | { block: StoneBlock; rotation: number }
  | { creature: GameState["creatures"][number]; rotation: number }
  | undefined {
  const sweep = endAngle - startAngle;
  const steps = Math.max(1, Math.ceil(Math.abs(sweep) / HAMMER_SWEEP_STEP_DEGREES));
  for (let step = 1; step <= steps; step++) {
    const rotation = startAngle + (sweep * step) / steps;
    const head = getHammerHeadCoordinates(hammer, rotation);
    updateSourceBlockClearance(state, animation, head.x, head.y);
    updateSourceCreatureClearance(state, animation, head.x, head.y);

    const block = state.blocks.find(
      (candidate) =>
        (candidate.id !== animation.sourceBlockId || animation.sourceBlockCleared) &&
        Math.hypot(candidate.x - head.x, candidate.y - head.y) <= HAMMER_HEAD_HIT_RADIUS,
    );
    if (block) return { block, rotation };
    const creature = state.creatures.find(
      (candidate) =>
        (candidate.id !== animation.sourceCreatureId || animation.sourceCreatureCleared) &&
        candidate.alive &&
        candidate.kind === "ball" &&
        (candidate.frozenSecondsRemaining ?? 0) > 0 &&
        Math.hypot(candidate.x - head.x, candidate.y - head.y) <= HAMMER_HEAD_HIT_RADIUS,
    );
    if (creature) return { creature, rotation };
  }
  return undefined;
}

/** Allows the initiating block to be hit only after the hammer head leaves it. */
function updateSourceBlockClearance(
  state: GameState,
  animation: NonNullable<GameState["hammers"][number]["rotationAnimation"]>,
  headX: number,
  headY: number,
): void {
  if (animation.sourceBlockCleared || !animation.sourceBlockId) return;
  const source = state.blocks.find((block) => block.id === animation.sourceBlockId);
  if (!source || Math.hypot(source.x - headX, source.y - headY) > HAMMER_HEAD_HIT_RADIUS) {
    animation.sourceBlockCleared = true;
  }
}

/** Allows a hammer swing to strike its initiating frozen ball after clearing it. */
function updateSourceCreatureClearance(
  state: GameState,
  animation: NonNullable<GameState["hammers"][number]["rotationAnimation"]>,
  headX: number,
  headY: number,
): void {
  if (animation.sourceCreatureCleared || !animation.sourceCreatureId) return;
  const source = state.creatures.find((creature) => creature.id === animation.sourceCreatureId);
  if (!source || Math.hypot(source.x - headX, source.y - headY) > HAMMER_HEAD_HIT_RADIUS) {
    animation.sourceCreatureCleared = true;
  }
}

/** Returns the hammer head's continuous position for an arbitrary rotation. */
function getHammerHeadCoordinates(
  hammer: GameState["hammers"][number],
  rotation: number,
): { x: number; y: number } {
  const radians = (rotation * Math.PI) / 180;
  return {
    x: hammer.centerX + Math.sin(radians),
    y: hammer.centerY - Math.cos(radians),
  };
}

/** Normalizes an angle to the game's 0–359 degree range. */
function normalizeRotation(rotation: number): number {
  return ((rotation % 360) + 360) % 360;
}

/** Updates spring compression, separation, and release phases. */
function updateSpringAnimations(state: GameState, dt: number): void {
  for (const spring of state.springs) {
    if (spring.animationElapsedSeconds === undefined) continue;
    advanceSpringAnimation(state, spring, dt);
    if (
      spring.animationPhase === "releasing" &&
      spring.animationElapsedSeconds >= SPRING_ANIMATION_DURATION_SECONDS
    ) {
      spring.animationElapsedSeconds = undefined;
      spring.animationPhase = undefined;
    }
  }
}

/** Advances one spring according to its current animation phase. */
function advanceSpringAnimation(state: GameState, spring: Spring, dt: number): void {
  if (spring.animationPhase === "compressing") {
    spring.animationElapsedSeconds = Math.min(
      SPRING_COMPRESSION_DURATION_SECONDS,
      (spring.animationElapsedSeconds ?? 0) + dt,
    );
    if (spring.animationElapsedSeconds >= SPRING_COMPRESSION_DURATION_SECONDS) {
      spring.animationPhase = "separating";
    }
    return;
  }
  if (spring.animationPhase === "separating") {
    const block = state.blocks.find((candidate) => candidate.springBounceId === spring.id);
    const creature = state.creatures.find((candidate) => candidate.springBounceId === spring.id);
    if (
      (!block && !creature) ||
      (block
        ? block.slideDir !== oppositeDirection(spring.direction) &&
          Math.hypot(block.x - spring.mechanism.x, block.y - spring.mechanism.y) > 0.5
        : creature!.pushedDirection !== oppositeDirection(spring.direction) &&
          Math.hypot(creature!.x - spring.mechanism.x, creature!.y - spring.mechanism.y) > 0.5)
    ) {
      spring.animationPhase = "releasing";
    }
    return;
  }
  spring.animationElapsedSeconds = (spring.animationElapsedSeconds ?? 0) + dt;
}

/** Advances a block's pause timer or simulates its movement and collisions. */
function advanceBlock(
  state: GameState,
  block: StoneBlock,
  blockIndex: number,
  dt: number,
  gridCols: number,
  gridRows: number,
): void {
  if (advanceBlockPause(block, dt) || !block.sliding || !block.slideDir) return;

  const previousX = block.x;
  const previousY = block.y;
  const previousTileX = Math.round(previousX);
  const previousTileY = Math.round(previousY);
  const { dx, dy } = getDirDelta(block.slideDir);
  if (stopBeforeDamagedFloor(state, block, dt, dx, dy)) return;
  block.x += dx * block.speed * dt;
  block.y += dy * block.speed * dt;
  applyBlockPlayerHit(state, previousX, previousY, block.x, block.y);
  startSpringCompression(state, block, previousX, previousY, dx, dy);

  const tileX = Math.round(block.x);
  const tileY = Math.round(block.y);
  if (handleSpringContact(state, block, tileX, tileY, dx, dy, dt)) return;
  if (tileX !== previousTileX || tileY !== previousTileY) {
    displaceEggAt(state, tileX, tileY, tileX - dx, tileY - dy);
  }
  if (
    handleHammerImpact(
      state,
      block,
      blockIndex,
      previousX,
      previousY,
      previousTileX,
      previousTileY,
      tileX,
      tileY,
    )
  ) {
    return;
  }
  removeHitCreatures(state, block);
  if (fillLava(state, block, blockIndex, tileX, tileY, gridCols, gridRows)) return;
  resolveBlockObstacle(state, block, tileX, tileY, dx, dy, gridCols, gridRows);
}

/** Stops a sliding block before the first damaged tile, including on long frames. */
function stopBeforeDamagedFloor(
  state: GameState,
  block: StoneBlock,
  dt: number,
  dx: number,
  dy: number,
): boolean {
  const startX = Math.round(block.x);
  const startY = Math.round(block.y);
  const endX = Math.round(block.x + dx * block.speed * dt);
  const endY = Math.round(block.y + dy * block.speed * dt);
  const steps = Math.abs(endX - startX) + Math.abs(endY - startY);
  for (let step = 1; step <= steps; step++) {
    if (!isDamagedFloor(state.damagedFloor, startX + dx * step, startY + dy * step)) continue;
    const stopX = startX + dx * (step - 1);
    const stopY = startY + dy * (step - 1);
    applyBlockPlayerHit(state, block.x, block.y, stopX, stopY);
    stopBlockAtTile(block, stopX, stopY);
    return true;
  }
  return false;
}

/** Decrements a block pause and reports whether movement should remain paused. */
function advanceBlockPause(block: StoneBlock, dt: number): boolean {
  if ((block.hammerPauseSeconds ?? 0) > 0) {
    block.hammerPauseSeconds = Math.max(0, (block.hammerPauseSeconds ?? 0) - dt);
    return true;
  }
  if ((block.springPauseSeconds ?? 0) > 0) {
    block.springPauseSeconds = Math.max(0, (block.springPauseSeconds ?? 0) - dt);
    return true;
  }
  return false;
}

/** Triggers compression when a moving block crosses a spring's active face. */
function startSpringCompression(
  state: GameState,
  block: StoneBlock,
  previousX: number,
  previousY: number,
  dx: number,
  dy: number,
): void {
  const spring = state.springs.find(
    (candidate) =>
      block.springBounceId !== candidate.id &&
      block.slideDir === oppositeDirection(candidate.direction) &&
      isApproachingSpringMechanism(previousX, previousY, block.x, block.y, candidate, dx, dy),
  );
  if (!spring) return;
  spring.animationElapsedSeconds = 0;
  spring.animationPhase = "compressing";
  block.springBounceId = spring.id;
}

/** Resolves spring contact and returns true when the block's frame is complete. */
function handleSpringContact(
  state: GameState,
  block: StoneBlock,
  tileX: number,
  tileY: number,
  dx: number,
  dy: number,
  dt: number,
): boolean {
  const spring = findSpringAt(state.springs, tileX, tileY);
  if (!spring) {
    if (block.springBounceId) block.springBounceId = undefined;
    return false;
  }

  const validApproach =
    findSpringAtMechanism(state.springs, tileX, tileY) === spring &&
    block.slideDir === oppositeDirection(spring.direction);
  const approaching = block.springBounceId === spring.id && validApproach;
  if (approaching && reachSpringMechanism(state, block, spring, dt)) return true;

  const leaving = block.springBounceId === spring.id && block.slideDir === spring.direction;
  if (validApproach || approaching || leaving) return false;
  stopBlockBeforeSpring(block, tileX, tileY, dx, dy);
  return true;
}

/** Parks a block on a spring mechanism and begins its launch phase. */
function reachSpringMechanism(
  state: GameState,
  block: StoneBlock,
  spring: Spring,
  dt: number,
): boolean {
  if (Math.hypot(block.x - spring.mechanism.x, block.y - spring.mechanism.y) > block.speed * dt) {
    return false;
  }
  block.x = spring.mechanism.x;
  block.y = spring.mechanism.y;
  block.tileX = spring.mechanism.x;
  block.tileY = spring.mechanism.y;
  block.slideDir = spring.direction;
  spring.animationPhase = "separating";
  playSpringImpact();
  block.springPauseSeconds = Math.max(
    0,
    SPRING_COMPRESSION_DURATION_SECONDS - (spring.animationElapsedSeconds ?? 0),
  );
  return true;
}

/** Stops a block at the tile before an invalid spring approach. */
function stopBlockBeforeSpring(
  block: StoneBlock,
  tileX: number,
  tileY: number,
  dx: number,
  dy: number,
): void {
  block.x = tileX - dx;
  block.y = tileY - dy;
  block.tileX = tileX - dx;
  block.tileY = tileY - dy;
  block.sliding = false;
  block.slideDir = null;
  playBlockStop();
}

/** Stops a block that hits a hammer and starts its full-turn animation. */
function handleHammerImpact(
  state: GameState,
  block: StoneBlock,
  blockIndex: number,
  previousX: number,
  previousY: number,
  previousTileX: number,
  previousTileY: number,
  tileX: number,
  tileY: number,
): boolean {
  const incomingDirection = block.slideDir;
  if (!incomingDirection) return false;
  const changedTile = previousTileX !== tileX || previousTileY !== tileY;
  const hammer = changedTile
    ? findHammerImpactAt(state.hammers, tileX, tileY, incomingDirection)
    : undefined;
  if (hammer) {
    stopBlockAtHammer(block, tileX, tileY);
    if (findHammerAtCell(state.hammers, tileX, tileY)) {
      if (hammer.rotationAnimation) {
        playHammerImpact();
        hammer.rotation = normalizeRotation(Math.round(getCurrentHammerRotation(hammer) / 90) * 90);
        hammer.rotationAnimation = undefined;
        launchBlockFromHammer(block, hammer);
        return true;
      }

      startHammerSwing(hammer, block.id, incomingDirection);
      return true;
    }
  }

  const handleHammer = state.hammers.find(
    (candidate) =>
      distanceToSegment(
        candidate.centerX,
        candidate.centerY,
        previousX,
        previousY,
        block.x,
        block.y,
      ) < 0.5,
  );
  if (handleHammer) {
    state.blocks.splice(blockIndex, 1);
    return true;
  }

  return false;
}

/** Parks a block at the point where it struck the hammer. */
function stopBlockAtHammer(block: StoneBlock, tileX: number, tileY: number): void {
  block.x = tileX;
  block.y = tileY;
  block.tileX = tileX;
  block.tileY = tileY;
  block.sliding = false;
  block.slideDir = null;
  block.hammerPauseSeconds = undefined;
}

/** Starts the hammer's full revolution using the established impact swing direction. */
export function startHammerSwing(
  hammer: GameState["hammers"][number],
  sourceId: string,
  incomingDirection: Direction,
  sourceKind: "block" | "creature" = "block",
): void {
  playHammerImpact();
  const targetRotation = getHammerImpactRotation(incomingDirection);
  let rotationDelta = ((targetRotation - hammer.rotation + 540) % 360) - 180;
  if (Math.abs(rotationDelta) < 1) rotationDelta = 360;
  else if (Math.abs(rotationDelta) === 90) rotationDelta = rotationDelta > 0 ? -270 : 270;
  hammer.rotationAnimation = {
    startRotation: hammer.rotation,
    rotationDelta: Math.sign(rotationDelta) * 360,
    elapsedSeconds: 0,
    durationSeconds: HAMMER_SWING_DURATION_SECONDS,
    sourceBlockId: sourceKind === "block" ? sourceId : undefined,
    sourceBlockCleared: sourceKind === "block" ? false : undefined,
    sourceCreatureId: sourceKind === "creature" ? sourceId : undefined,
    sourceCreatureCleared: sourceKind === "creature" ? false : undefined,
  };
}

/** Launches a struck block in the direction selected by the hammer's orientation. */
function launchBlockFromHammer(block: StoneBlock, hammer: Hammer): void {
  block.tileX = Math.round(block.x);
  block.tileY = Math.round(block.y);
  block.slideDir = getHammerLaunchDirection(hammer, block.tileX, block.tileY);
  block.sliding = true;
  block.hammerPauseSeconds = undefined;
}

/** Launches a frozen ball in the direction selected by the hammer orientation. */
function launchFrozenBallFromHammer(
  creature: GameState["creatures"][number],
  hammer: Hammer,
): void {
  creature.tileX = Math.round(creature.x);
  creature.tileY = Math.round(creature.y);
  creature.pushedDirection = getHammerLaunchDirection(hammer, creature.tileX, creature.tileY);
  creature.springBounceId = undefined;
  creature.springPauseSeconds = undefined;
}

/** Returns the hammer's currently rendered angle during an active swing. */
function getCurrentHammerRotation(hammer: GameState["hammers"][number]): number {
  const animation = hammer.rotationAnimation;
  if (!animation) return hammer.rotation;
  return (
    animation.startRotation +
    (animation.rotationDelta * animation.elapsedSeconds) / animation.durationSeconds
  );
}

/** Removes creatures hit by the moving block and awards their score. */
function removeHitCreatures(state: GameState, block: StoneBlock): void {
  for (let index = state.creatures.length - 1; index >= 0; index--) {
    const creature = state.creatures[index];
    if (!creature.alive || Math.hypot(block.x - creature.x, block.y - creature.y) >= 0.7) continue;
    creature.alive = false;
    state.creatures.splice(index, 1);
    state.score += 50;
  }
}

/** Fills lava under a block and removes that block from the board. */
function fillLava(
  state: GameState,
  block: StoneBlock,
  blockIndex: number,
  tileX: number,
  tileY: number,
  gridCols: number,
  gridRows: number,
): boolean {
  const inBounds = tileX >= 0 && tileX < gridCols && tileY >= 0 && tileY < gridRows;
  if (!inBounds || state.grid[tileY][tileX] !== "lava" || state.filledLava[tileY][tileX]) {
    return false;
  }
  state.filledLava[tileY][tileX] = true;
  state.score += 100;
  playIceLava();
  state.blocks.splice(blockIndex, 1);
  return true;
}

/** Updates the block tile or stops it against the next solid obstacle. */
function resolveBlockObstacle(
  state: GameState,
  block: StoneBlock,
  tileX: number,
  tileY: number,
  dx: number,
  dy: number,
  gridCols: number,
  gridRows: number,
): void {
  const nextX = tileX + dx;
  const nextY = tileY + dy;
  if (isBlockPathBlocked(state, block, nextX, nextY, gridCols, gridRows)) {
    const direction = block.slideDir;
    const hitBlock = state.blocks.find(
      (other) => other.id !== block.id && other.tileX === nextX && other.tileY === nextY,
    );
    const reachedTile = stopBlockAtTile(block, tileX, tileY);
    if (reachedTile && hitBlock && direction) launchBlockInDirection(hitBlock, direction);
    return;
  }
  block.tileX = tileX;
  block.tileY = tileY;
}

/** Checks bounds, terrain, mounds, and other blocks in the next tile. */
function isBlockPathBlocked(
  state: GameState,
  block: StoneBlock,
  x: number,
  y: number,
  gridCols: number,
  gridRows: number,
): boolean {
  if (x < 0 || x >= gridCols || y < 0 || y >= gridRows) return true;
  const cell = state.grid[y][x];
  return (
    cell === "wall" ||
    cell === "volcano" ||
    isDamagedFloor(state.damagedFloor, x, y) ||
    state.mounds.some((mound) => mound.x === x && mound.y === y) ||
    state.blocks.some((other) => other.id !== block.id && other.tileX === x && other.tileY === y)
  );
}

/** Snaps a block to its current tile when its next tile is obstructed. */
function stopBlockAtTile(block: StoneBlock, tileX: number, tileY: number): boolean {
  block.tileX = tileX;
  block.tileY = tileY;
  block.x = tileX;
  block.y = tileY;
  block.sliding = false;
  block.slideDir = null;
  playBlockStop();
  return true;
}

/** Launches a block in the same direction as the block that struck it. */
function launchBlockInDirection(block: StoneBlock, direction: Direction): void {
  block.slideDir = direction;
  block.sliding = true;
}

/** Applies player damage when a moving block intersects the player. */
function applyBlockPlayerHit(
  state: GameState,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
): void {
  const player = state.player;
  if (player.invincibleTimer > 0 || player.action === "hit") return;
  if (distanceToSegment(player.x, player.y, fromX, fromY, toX, toY) >= 0.7) return;

  player.lives -= 1;
  player.action = "hit";
  player.actionTimer = PLAYER_DEATH_ANIMATION_DURATION_SECONDS;
  player.invincibleTimer = 2.0;
  player.moving = false;
  playHurt();
  if (player.lives <= 0) {
    state.status = "game_over";
  }
}

/** Measures the shortest distance between a point and a movement segment. */
function distanceToSegment(
  pointX: number,
  pointY: number,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
): number {
  const deltaX = endX - startX;
  const deltaY = endY - startY;
  const lengthSquared = deltaX * deltaX + deltaY * deltaY;
  const progress =
    lengthSquared === 0
      ? 0
      : Math.max(
          0,
          Math.min(1, ((pointX - startX) * deltaX + (pointY - startY) * deltaY) / lengthSquared),
        );
  return Math.hypot(pointX - (startX + progress * deltaX), pointY - (startY + progress * deltaY));
}

/** Returns the direction opposite to the spring's launch direction. */
function oppositeDirection(direction: Direction): Direction {
  switch (direction) {
    case "up":
      return "down";
    case "down":
      return "up";
    case "left":
      return "right";
    case "right":
      return "left";
  }
}

/** Detects a block entering the trigger range of a spring mechanism. */
function isApproachingSpringMechanism(
  previousX: number,
  previousY: number,
  blockX: number,
  blockY: number,
  spring: Spring,
  dx: number,
  dy: number,
): boolean {
  const previousDistanceX = spring.mechanism.x - previousX;
  const previousDistanceY = spring.mechanism.y - previousY;
  const distanceX = spring.mechanism.x - blockX;
  const distanceY = spring.mechanism.y - blockY;
  const along = distanceX * dx + distanceY * dy;
  const previousAlong = previousDistanceX * dx + previousDistanceY * dy;
  const across = Math.abs(distanceX * dy - distanceY * dx);
  return (
    previousAlong > SPRING_TRIGGER_DISTANCE_TILES &&
    along <= SPRING_TRIGGER_DISTANCE_TILES &&
    along >= -0.5 &&
    across < 0.5
  );
}
