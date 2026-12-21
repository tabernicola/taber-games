import type { CreatureKind, Direction, GameState } from "../types";
import { getDirDelta } from "./dir";
import { isWalkableForCreature } from "./collision";
import {
  findHammerAtCell,
  findHammerImpactAt,
  findSpringAt,
  findSpringAtMechanism,
  getHammerLaunchDirection,
  rotateDirCW,
} from "./hammers";
import { displaceEggAt } from "./egg-displacement";
import { startHammerSwing } from "./block-simulation";
import {
  BOMB_EXPLOSION_DURATION_SECONDS,
  BOMB_MOVE_INTERVAL_SECONDS,
  BOMB_EXPLOSION_MOVE_COUNT,
  BOMB_PRE_EXPLOSION_DURATION_SECONDS,
  BOMB_SLOW_MOVE_COUNT,
  BOMB_SLOW_MOVE_INTERVAL_SECONDS,
  CREATURE_MOVE_INTERVAL_SECONDS,
  ENEMY_BREAK_ANIMATION_DURATION_SECONDS,
  GOLEM_KICK_ANIMATION_DURATION_SECONDS,
  GOLEM_KICK_IMPACT_TIME_SECONDS,
  GOLEM_MOVE_INTERVAL_SECONDS,
  PLAYER_DEATH_ANIMATION_DURATION_SECONDS,
  RUNNER_FREEZE_DURATION_SECONDS,
  RUNNER_MOVE_INTERVAL_SECONDS,
} from "./constants";
import {
  playBlockBreak,
  playCalcine,
  playHammerImpact,
  playHurt,
  playIceLava,
  playSpringImpact,
} from "../audio";
import { PETRIFIED_ROCK_LIFETIME_SECONDS } from "./constants";
import { SPRING_COMPRESSION_DURATION_SECONDS, SPRING_TRIGGER_DISTANCE_TILES } from "../springs";
import { collectPrizeAt } from "./prize-collection";
import { damageFloorInBlast, isDamagedFloor } from "./damaged-floor";
import { isInBombBlast } from "./bomb-blast";

type Creature = GameState["creatures"][number];
const CREATURE_RETARGET_INTERVAL_MOVES = 3;
const BALL_RETARGET_INTERVAL_MOVES = 4;
const DIRECTIONS: Direction[] = ["up", "right", "down", "left"];

/** Moves flames and removes them after their first terrain or creature collision. */
export function updateFlames(
  state: GameState,
  dt: number,
  gridCols: number,
  gridRows: number,
): void {
  for (let index = state.flames.length - 1; index >= 0; index--) {
    const flame = state.flames[index];
    const { dx, dy } = getDirDelta(flame.dir);
    flame.x += dx * flame.speed * dt;
    flame.y += dy * flame.speed * dt;
    if (advanceFlame(state, flame.x, flame.y, gridCols, gridRows)) {
      state.flames.splice(index, 1);
      continue;
    }
    const traveled = Math.hypot(flame.x - flame.originX, flame.y - flame.originY);
    if (traveled >= 6) state.flames.splice(index, 1);
  }
}

/** Checks a flame's current position and applies any hit. */
function advanceFlame(
  state: GameState,
  x: number,
  y: number,
  gridCols: number,
  gridRows: number,
): boolean {
  const tileX = Math.floor(x + 0.5);
  const tileY = Math.floor(y + 0.5);
  if (isFlameBlocked(state, tileX, tileY, gridCols, gridRows)) return true;
  if (resetFrozenBall(state, x, y)) return true;
  return calcineTouchedCreature(state, x, y);
}

/** Detects flame contact with the board boundary, blocking terrain, or mounds. */
function isFlameBlocked(
  state: GameState,
  tileX: number,
  tileY: number,
  gridCols: number,
  gridRows: number,
): boolean {
  if (tileX < 0 || tileX >= gridCols || tileY < 0 || tileY >= gridRows) return true;
  const cell = state.grid[tileY][tileX];
  return (
    cell === "wall" ||
    cell === "volcano" ||
    state.mounds.some((mound) => mound.x === tileX && mound.y === tileY) ||
    state.prizes.some((prize) => !prize.collected && prize.x === tileX && prize.y === tileY)
  );
}

/** Resets a frozen ball's lifetime when struck by another flame. */
function resetFrozenBall(state: GameState, x: number, y: number): boolean {
  const creature = state.creatures.find(
    (candidate) =>
      candidate.alive &&
      candidate.kind === "ball" &&
      (candidate.frozenSecondsRemaining ?? 0) > 0 &&
      Math.hypot(x - candidate.x, y - candidate.y) < 0.65,
  );
  if (!creature) return false;
  creature.frozenSecondsRemaining = PETRIFIED_ROCK_LIFETIME_SECONDS;
  return true;
}

/** Calcines the first living creature touched by a flame. */
function calcineTouchedCreature(state: GameState, x: number, y: number): boolean {
  for (let index = state.creatures.length - 1; index >= 0; index--) {
    const creature = state.creatures[index];
    if (!creature.alive || Math.hypot(x - creature.x, y - creature.y) >= 0.65) continue;
    if (creature.kind === "bomb") return true;
    if (creature.kind === "runner" || creature.kind === "golem") {
      if (isPetrifiedEnemy(creature)) {
        if (creature.petrifiedBreakSecondsRemaining !== undefined) return true;
        if (isPlayerAdjacentToEnemy(state, creature)) {
          creature.frozenSecondsRemaining = 0;
          creature.thawingSecondsRemaining = undefined;
          creature.petrifiedBreakSecondsRemaining = ENEMY_BREAK_ANIMATION_DURATION_SECONDS;
          playCalcine();
        } else {
          freezeEnemyTemporarily(creature);
        }
        return true;
      }
      freezeEnemyTemporarily(creature);
      return true;
    }
    freezeBall(state, creature);
    return true;
  }
  return false;
}

/** Temporarily freezes a runner or golem. */
function freezeEnemyTemporarily(creature: Creature): void {
  creature.x = Math.round(creature.x);
  creature.y = Math.round(creature.y);
  creature.tileX = creature.x;
  creature.tileY = creature.y;
  creature.frozenSecondsRemaining = RUNNER_FREEZE_DURATION_SECONDS;
  creature.thawingSecondsRemaining = undefined;
  creature.petrifiedBreakSecondsRemaining = undefined;
}

/** Whether a runner or golem is frozen, thawing, or playing its break animation. */
function isPetrifiedEnemy(creature: Creature): boolean {
  return (
    (creature.frozenSecondsRemaining ?? 0) > 0 ||
    creature.thawingSecondsRemaining !== undefined ||
    creature.petrifiedBreakSecondsRemaining !== undefined
  );
}

/** Checks whether Taber occupies a cardinally adjacent tile to the statue. */
function isPlayerAdjacentToEnemy(state: GameState, creature: Creature): boolean {
  const playerTileX = Math.round(state.player.x);
  const playerTileY = Math.round(state.player.y);
  return Math.abs(playerTileX - creature.tileX) + Math.abs(playerTileY - creature.tileY) === 1;
}

/** Converts a ball into an immobile petrified creature. */
function freezeBall(state: GameState, creature: Creature): void {
  creature.x = Math.round(creature.x);
  creature.y = Math.round(creature.y);
  creature.tileX = creature.x;
  creature.tileY = creature.y;
  creature.frozenSecondsRemaining = PETRIFIED_ROCK_LIFETIME_SECONDS;
  playCalcine();
  state.score += 75;
}

/** Freezes balls until they expire and removes them with their smoke effect. */
export function advanceFrozenBalls(state: GameState, dt: number): void {
  for (let index = state.creatures.length - 1; index >= 0; index--) {
    const creature = state.creatures[index];
    if (!creature) continue;
    const remaining = creature.frozenSecondsRemaining ?? 0;
    if (creature.kind !== "ball" || remaining <= 0) continue;
    if (creature.pushedDirection) {
      advancePushedFrozenBall(state, creature, dt);
      hurtPlayerOnContact(state, creature);
    }
    if (!state.creatures.includes(creature)) continue;
    creature.frozenSecondsRemaining = Math.max(0, remaining - dt);
    if (creature.frozenSecondsRemaining > 0) continue;
    state.petrifiedSmokeEffects.push({
      x: creature.x,
      y: creature.y,
      timeRemaining: 0.7,
      duration: 0.7,
      kind: "rock",
    });
    state.creatures.splice(index, 1);
  }
}

/** Starts pushing a frozen ball, breaking it immediately if an obstacle is adjacent. */
export function pushFrozenBall(
  state: GameState,
  creature: Creature,
  direction: Direction,
): boolean {
  const { dx, dy } = getDirDelta(direction);
  const nextX = creature.tileX + dx;
  const nextY = creature.tileY + dy;
  if (isDamagedFloor(state.damagedFloor, nextX, nextY)) {
    destroyPushedFrozenBall(state, creature, direction);
    return false;
  }
  if (findFrozenBallAt(state, creature, nextX, nextY)) {
    creature.pushedDirection = direction;
    return true;
  }
  if (destroyEnemyAhead(state, creature, nextX, nextY)) {
    creature.pushedDirection = direction;
    return true;
  }
  if (isFrozenBallPathBlocked(state, creature, nextX, nextY)) {
    destroyPushedFrozenBall(state, creature, direction);
    return false;
  }
  creature.pushedDirection = direction;
  return true;
}

/** Removes a living enemy directly ahead of a frozen ball being pushed by the player. */
function destroyEnemyAhead(
  state: GameState,
  source: Creature,
  tileX: number,
  tileY: number,
): boolean {
  const enemyIndex = state.creatures.findIndex(
    (creature) =>
      creature.id !== source.id &&
      creature.alive &&
      creature.tileX === tileX &&
      creature.tileY === tileY &&
      (creature.kind === "runner" ||
        creature.kind === "golem" ||
        (creature.frozenSecondsRemaining ?? 0) <= 0),
  );
  if (enemyIndex < 0) return false;
  const enemy = state.creatures[enemyIndex];
  if (!enemy) return false;
  addEnemySmoke(state, enemy);
  state.creatures.splice(enemyIndex, 1);
  state.score += 50;
  return true;
}

/** Adds the matching petrified smoke effect where a frozen ball destroys an enemy. */
function addEnemySmoke(state: GameState, enemy: Creature): void {
  const kind = enemy.kind === "runner" ? "runner" : enemy.kind === "golem" ? "golem" : "rock";
  state.petrifiedSmokeEffects.push({
    x: enemy.tileX,
    y: enemy.tileY,
    timeRemaining: 0.7,
    duration: 0.7,
    kind,
  });
}

/** Slides a pushed frozen ball until it reaches an obstacle. */
function advancePushedFrozenBall(state: GameState, creature: Creature, dt: number): void {
  const speed = 8.5;
  if ((creature.springPauseSeconds ?? 0) > 0) {
    creature.springPauseSeconds = Math.max(0, (creature.springPauseSeconds ?? 0) - dt);
    if (creature.springPauseSeconds > 0) return;
  }
  let timeRemaining = dt;
  while (timeRemaining > 0 && creature.pushedDirection) {
    const targetDistance = Math.hypot(creature.tileX - creature.x, creature.tileY - creature.y);
    if (targetDistance > 0) {
      const previousX = creature.x;
      const previousY = creature.y;
      const stepDistance = Math.min(targetDistance, speed * timeRemaining);
      creature.x += (creature.tileX - creature.x) * (stepDistance / targetDistance);
      creature.y += (creature.tileY - creature.y) * (stepDistance / targetDistance);
      startFrozenSpringCompression(state, creature, previousX, previousY, creature.x, creature.y);
      timeRemaining -= stepDistance / speed;
      if (stepDistance < targetDistance) return;
    }
    if (fillLavaUnderFrozenBall(state, creature)) return;
    if (resolveFrozenSpringMechanism(state, creature)) return;

    const { dx, dy } = getDirDelta(creature.pushedDirection);
    const nextX = creature.tileX + dx;
    const nextY = creature.tileY + dy;
    if (isDamagedFloor(state.damagedFloor, nextX, nextY)) {
      creature.pushedDirection = undefined;
      return;
    }
    if (handleFrozenBallHammerImpact(state, creature, nextX, nextY, creature.pushedDirection)) {
      return;
    }
    if (resolvePushedFrozenBallCreatureCollision(state, creature, nextX, nextY)) return;
    if (!canEnterFrozenSpringCell(state, creature, nextX, nextY, creature.pushedDirection)) {
      creature.pushedDirection = undefined;
      return;
    }
    if (isFrozenBallPathBlocked(state, creature, nextX, nextY)) {
      creature.pushedDirection = undefined;
      return;
    }
    const previousX = creature.tileX;
    const previousY = creature.tileY;
    creature.tileX = nextX;
    creature.tileY = nextY;
    collectPrizeAt(state, nextX, nextY, 2);
    displaceEggAt(state, nextX, nextY, previousX, previousY);
  }
  fillLavaUnderFrozenBall(state, creature);
}

/** Destroys ordinary enemies or transfers momentum to a struck frozen ball. */
function resolvePushedFrozenBallCreatureCollision(
  state: GameState,
  source: Creature,
  tileX: number,
  tileY: number,
): boolean {
  const target = state.creatures.find(
    (creature) =>
      creature.id !== source.id &&
      creature.alive &&
      creature.tileX === tileX &&
      creature.tileY === tileY,
  );
  if (!target) return false;

  if (target.kind !== "runner" && (target.frozenSecondsRemaining ?? 0) > 0) {
    target.pushedDirection = source.pushedDirection;
    source.pushedDirection = undefined;
    return true;
  }

  addEnemySmoke(state, target);
  state.creatures.splice(state.creatures.indexOf(target), 1);
  state.score += 50;
  return false;
}

/** Checks terrain and occupants before a pushed frozen ball enters a tile. */
function isFrozenBallPathBlocked(
  state: GameState,
  creature: Creature,
  x: number,
  y: number,
): boolean {
  if (x < 0 || x >= (state.grid[0]?.length ?? 0) || y < 0 || y >= state.grid.length) return true;
  const cell = state.grid[y][x];
  const isBlockedTerrain = cell === "wall" || cell === "volcano";
  return (
    isBlockedTerrain ||
    state.creatures.some(
      (other) => other.id !== creature.id && other.alive && other.tileX === x && other.tileY === y,
    ) ||
    state.mounds.some((mound) => mound.x === x && mound.y === y) ||
    state.blocks.some((block) => block.tileX === x && block.tileY === y)
  );
}

/** Starts spring compression while a frozen block approaches the active mechanism. */
function startFrozenSpringCompression(
  state: GameState,
  creature: Creature,
  previousX: number,
  previousY: number,
  x: number,
  y: number,
): void {
  const direction = creature.pushedDirection;
  if (!direction) return;
  const { dx, dy } = getDirDelta(direction);
  const spring = state.springs.find((candidate) => {
    if (
      creature.springBounceId === candidate.id ||
      direction !== oppositeDirection(candidate.direction)
    ) {
      return false;
    }
    const previousAlong =
      (candidate.mechanism.x - previousX) * dx + (candidate.mechanism.y - previousY) * dy;
    const along = (candidate.mechanism.x - x) * dx + (candidate.mechanism.y - y) * dy;
    const across = Math.abs((candidate.mechanism.x - x) * dy - (candidate.mechanism.y - y) * dx);
    return (
      previousAlong > SPRING_TRIGGER_DISTANCE_TILES &&
      along <= SPRING_TRIGGER_DISTANCE_TILES &&
      along >= -0.5 &&
      across < 0.5
    );
  });
  if (!spring) return;
  spring.animationElapsedSeconds = 0;
  spring.animationPhase = "compressing";
  creature.springBounceId = spring.id;
}

/** Allows only valid approaches and departures through a spring's footprint. */
function canEnterFrozenSpringCell(
  state: GameState,
  creature: Creature,
  x: number,
  y: number,
  direction: Direction,
): boolean {
  const spring = findSpringAt(state.springs, x, y);
  if (!spring) {
    if (creature.springBounceId) creature.springBounceId = undefined;
    return true;
  }
  const validApproach =
    findSpringAtMechanism(state.springs, x, y) === spring &&
    direction === oppositeDirection(spring.direction);
  const approaching = creature.springBounceId === spring.id && validApproach;
  const leaving = creature.springBounceId === spring.id && direction === spring.direction;
  return validApproach || approaching || leaving;
}

/** Redirects a frozen block after it reaches a spring mechanism. */
function resolveFrozenSpringMechanism(state: GameState, creature: Creature): boolean {
  const spring = findSpringAtMechanism(state.springs, creature.tileX, creature.tileY);
  if (
    !spring ||
    creature.springBounceId !== spring.id ||
    creature.pushedDirection !== oppositeDirection(spring.direction)
  ) {
    return false;
  }
  creature.pushedDirection = spring.direction;
  creature.springPauseSeconds = Math.max(
    0,
    SPRING_COMPRESSION_DURATION_SECONDS - (spring.animationElapsedSeconds ?? 0),
  );
  spring.animationPhase = "separating";
  playSpringImpact();
  return true;
}

/** Applies the hammer head's impact, launching or stopping a pushed frozen block. */
function handleFrozenBallHammerImpact(
  state: GameState,
  creature: Creature,
  tileX: number,
  tileY: number,
  direction: Direction,
): boolean {
  const hammer = findHammerImpactAt(state.hammers, tileX, tileY, direction);
  if (!hammer) {
    const handle = state.hammers.find(
      (candidate) => candidate.centerX === tileX && candidate.centerY === tileY,
    );
    if (!handle) return false;
    state.creatures.splice(state.creatures.indexOf(creature), 1);
    return true;
  }
  if (!findHammerAtCell(state.hammers, tileX, tileY)) return false;

  creature.x = tileX;
  creature.y = tileY;
  creature.tileX = tileX;
  creature.tileY = tileY;
  creature.pushedDirection = undefined;
  creature.springBounceId = undefined;
  creature.springPauseSeconds = undefined;

  if (hammer.rotationAnimation) {
    playHammerImpact();
    const animation = hammer.rotationAnimation;
    hammer.rotation =
      animation.startRotation +
      (animation.rotationDelta * animation.elapsedSeconds) / animation.durationSeconds;
    hammer.rotation = (((Math.round(hammer.rotation / 90) * 90) % 360) + 360) % 360;
    hammer.rotationAnimation = undefined;
    creature.pushedDirection = getHammerLaunchDirection(hammer, tileX, tileY);
  } else {
    startHammerSwing(hammer, creature.id, direction, "creature");
  }
  return true;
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

/** Finds another living frozen ball occupying the requested tile. */
function findFrozenBallAt(
  state: GameState,
  creature: Creature,
  x: number,
  y: number,
): Creature | undefined {
  return state.creatures.find(
    (other) =>
      other.id !== creature.id &&
      other.alive &&
      other.kind === "ball" &&
      (other.frozenSecondsRemaining ?? 0) > 0 &&
      other.tileX === x &&
      other.tileY === y,
  );
}

/** Fills lava reached by a pushed frozen ball and removes the ball. */
function fillLavaUnderFrozenBall(state: GameState, creature: Creature): boolean {
  const { tileX, tileY } = creature;
  if (Math.hypot(creature.x - tileX, creature.y - tileY) > 1e-6) return false;
  if (state.grid[tileY]?.[tileX] !== "lava" || state.filledLava[tileY]?.[tileX]) return false;
  state.filledLava[tileY][tileX] = true;
  state.score += 100;
  playIceLava();
  state.creatures.splice(state.creatures.indexOf(creature), 1);
  return true;
}

/** Breaks a frozen ball pushed directly into an obstacle. */
function destroyPushedFrozenBall(state: GameState, creature: Creature, direction: Direction): void {
  const index = state.creatures.indexOf(creature);
  if (index < 0) return;
  state.creatures.splice(index, 1);
  state.blockBreakEffects.push({
    x: creature.x,
    y: creature.y,
    dir: direction,
    timeRemaining: 0.4,
    duration: 0.4,
  });
  playBlockBreak();
}

/** Moves living creatures toward the player and applies contact damage. */
export function updateCreatures(
  state: GameState,
  dt: number,
  gridCols: number,
  gridRows: number,
): void {
  for (let index = state.creatures.length - 1; index >= 0; index--) {
    const creature = state.creatures[index];
    if (!creature || !creature.alive) continue;
    if (advancePetrifiedBreak(state, creature, index, dt)) continue;
    if (creature.kind === "bomb") {
      updateBombCreature(state, creature, index, dt);
      continue;
    }
    if (
      creature.kind !== "runner" &&
      creature.kind !== "golem" &&
      (creature.frozenSecondsRemaining ?? 0) > 0
    )
      continue;
    if (advanceFrozenTimer(creature, dt)) continue;
    advanceCreature(state, creature, dt);
    hurtPlayerOnContact(state, creature);
  }
}

/** Advances a bomb enemy through erratic running, pre-explosion priming, and explosion blast. */
function updateBombCreature(state: GameState, creature: Creature, index: number, dt: number): void {
  const phase = creature.bombPhase ?? "running";
  creature.bombPhase = phase;

  if (phase === "running") {
    advanceBombMovement(state, creature, dt);
    hurtPlayerOnContact(state, creature);
    if ((creature.bombMoves ?? 0) >= BOMB_EXPLOSION_MOVE_COUNT) {
      creature.x = creature.tileX;
      creature.y = creature.tileY;
      creature.bombPhase = "priming";
      creature.bombPhaseElapsedSeconds = 0;
    }
    return;
  }

  creature.bombPhaseElapsedSeconds = (creature.bombPhaseElapsedSeconds ?? 0) + dt;
  if (phase === "priming") {
    hurtPlayerOnContact(state, creature);
    if (creature.bombPhaseElapsedSeconds >= BOMB_PRE_EXPLOSION_DURATION_SECONDS) {
      creature.bombPhase = "exploding";
      creature.bombPhaseElapsedSeconds = 0;
      applyBombExplosion(state, creature);
    }
    return;
  }

  if (creature.bombPhaseElapsedSeconds >= BOMB_EXPLOSION_DURATION_SECONDS) {
    state.creatures.splice(index, 1);
  }
}

/** Moves a bomb erratically side-to-side without chasing the player or mounds. */
function advanceBombMovement(state: GameState, creature: Creature, dt: number): void {
  const moveInterval = getBombMoveInterval(creature);
  creature.moveCooldown -= dt;
  if (creature.moveCooldown <= 0) {
    attemptErraticBombStep(state, creature);
    creature.moveCooldown = getBombMoveInterval(creature);
  }
  moveCreatureTowardTile(creature, dt, moveInterval);
}

/** Returns the current bomb movement interval, slowing its first five steps. */
function getBombMoveInterval(creature: Creature): number {
  return (creature.bombMoves ?? 0) < BOMB_SLOW_MOVE_COUNT
    ? BOMB_SLOW_MOVE_INTERVAL_SECONDS
    : BOMB_MOVE_INTERVAL_SECONDS;
}

/** Picks a random walkable tile direction to create erratic darting movement. */
function attemptErraticBombStep(state: GameState, creature: Creature): void {
  const walkableDirs = (["left", "right", "up", "down"] as Direction[]).filter((dir) => {
    const { dx, dy } = getDirDelta(dir);
    return canBombEnterTile(state, creature, creature.tileX + dx, creature.tileY + dy);
  });
  if (walkableDirs.length === 0) return;

  const canKeepDir = walkableDirs.includes(creature.dir);
  const chosenDir =
    canKeepDir && Math.random() > 0.45
      ? creature.dir
      : walkableDirs[Math.floor(Math.random() * walkableDirs.length)]!;

  const { dx, dy } = getDirDelta(chosenDir);
  const prevX = creature.tileX;
  const prevY = creature.tileY;
  creature.dir = chosenDir;
  creature.tileX = prevX + dx;
  creature.tileY = prevY + dy;
  creature.bombMoves = (creature.bombMoves ?? 0) + 1;
  displaceEggAt(state, creature.tileX, creature.tileY, prevX, prevY);
}

/** Checks whether a bomb can walk into the specified tile. */
function canBombEnterTile(state: GameState, creature: Creature, x: number, y: number): boolean {
  const occupiedByCreature = state.creatures.some(
    (other) => other.alive && other.id !== creature.id && other.tileX === x && other.tileY === y,
  );
  return (
    !occupiedByCreature &&
    isWalkableForCreature(
      x,
      y,
      state.grid,
      state.filledLava,
      state.mounds,
      state.blocks,
      state.hammers,
      state.creatures,
      state.prizes,
      state.damagedFloor,
    )
  );
}

/** Applies one-time explosion damage to all occupants of the rounded blast area. */
function applyBombExplosion(state: GameState, bomb: Creature): void {
  if (bomb.bombBlastApplied) return;
  bomb.bombBlastApplied = true;
  playBlockBreak();
  damageFloorInBlast(state, bomb.tileX, bomb.tileY);

  const player = state.player;
  const playerInBlast = isInBombBlast(bomb.tileX, bomb.tileY, player.tileX, player.tileY);
  if (playerInBlast && player.invincibleTimer <= 0 && player.action !== "hit") {
    player.lives--;
    player.action = "hit";
    player.actionTimer = PLAYER_DEATH_ANIMATION_DURATION_SECONDS;
    player.invincibleTimer = 2.0;
    player.moving = false;
    playHurt();
    if (player.lives <= 0) {
      state.status = "game_over";
    }
  }

  for (let i = state.creatures.length - 1; i >= 0; i--) {
    const other = state.creatures[i];
    if (!other || other.id === bomb.id || !other.alive) continue;
    const inBlast = isInBombBlast(bomb.tileX, bomb.tileY, other.tileX, other.tileY);
    if (inBlast) {
      state.creatures.splice(i, 1);
    }
  }
}

/** Decreases a temporarily frozen runner or golem's timer. */
function advanceFrozenTimer(creature: Creature, dt: number): boolean {
  if (creature.kind !== "runner" && creature.kind !== "golem") return false;
  if (creature.thawingSecondsRemaining !== undefined) {
    creature.thawingSecondsRemaining = undefined;
    return false;
  }
  const remaining = creature.frozenSecondsRemaining ?? 0;
  if (remaining <= 0) return false;
  creature.frozenSecondsRemaining = Math.max(0, remaining - dt);
  if (creature.frozenSecondsRemaining === 0) {
    creature.thawingSecondsRemaining = 0;
  }
  return true;
}

/** Finishes the statue-breaking animation and removes the defeated creature. */
function advancePetrifiedBreak(
  state: GameState,
  creature: Creature,
  index: number,
  dt: number,
): boolean {
  const remaining = creature.petrifiedBreakSecondsRemaining;
  if (remaining === undefined) return false;
  creature.petrifiedBreakSecondsRemaining = Math.max(0, remaining - dt);
  if (creature.petrifiedBreakSecondsRemaining > 0) return true;
  state.petrifiedSmokeEffects.push({
    x: creature.x,
    y: creature.y,
    timeRemaining: 0.7,
    duration: 0.7,
    kind: creature.kind === "golem" ? "golem" : "runner",
  });
  state.creatures.splice(index, 1);
  state.score += 75;
  return true;
}

/** Updates one creature's target pursuit, cooldown, and interpolated position. */
function advanceCreature(state: GameState, creature: Creature, dt: number): void {
  if (creature.kind === "golem") {
    if ((creature.golemKickSecondsRemaining ?? 0) > 0) {
      advanceGolemKick(state, creature, dt);
      return;
    }
    clearGolemKick(creature);
    if (strikeAdjacentFrozenBall(state, creature)) return;
  }
  creature.moveCooldown -= dt;
  if (creature.moveCooldown <= 0) {
    creature.moveCooldown = getCreatureMoveInterval(creature);
    if (creature.kind === "runner" && breakPivotWhenBlocked(state, creature)) return;
    attemptCreatureStep(state, creature, getCreatureTarget(state));
  }
  moveCreatureTowardTile(creature, dt, getCreatureMoveInterval(creature));
}

/** Makes a golem launch an adjacent frozen ball away from itself. */
function strikeAdjacentFrozenBall(state: GameState, golem: Creature): boolean {
  const golemTileX = Math.round(golem.x);
  const golemTileY = Math.round(golem.y);
  for (const direction of DIRECTIONS) {
    const { dx, dy } = getDirDelta(direction);
    const ball = state.creatures.find(
      (candidate) =>
        candidate.alive &&
        candidate.kind === "ball" &&
        (candidate.frozenSecondsRemaining ?? 0) > 0 &&
        !candidate.pushedDirection &&
        candidate.tileX === golemTileX + dx &&
        candidate.tileY === golemTileY + dy &&
        Math.hypot(candidate.x - golem.x, candidate.y - golem.y) <= 1.15,
    );
    if (!ball) continue;
    golem.dir = direction;
    golem.golemKickSecondsRemaining = GOLEM_KICK_ANIMATION_DURATION_SECONDS;
    golem.golemKickTargetId = ball.id;
    golem.golemKickDirection = direction;
    golem.golemKickImpactApplied = false;
    golem.moveCooldown = getCreatureMoveInterval(golem);
    return true;
  }
  return false;
}

/** Applies the ball launch and impact sound when the kick reaches its fourth frame. */
function advanceGolemKick(state: GameState, golem: Creature, dt: number): void {
  const remaining = golem.golemKickSecondsRemaining ?? 0;
  const elapsedBefore = GOLEM_KICK_ANIMATION_DURATION_SECONDS - remaining;
  golem.golemKickSecondsRemaining = Math.max(0, remaining - dt);
  const elapsedAfter = GOLEM_KICK_ANIMATION_DURATION_SECONDS - golem.golemKickSecondsRemaining;
  if (
    golem.golemKickImpactApplied ||
    elapsedBefore >= GOLEM_KICK_IMPACT_TIME_SECONDS ||
    elapsedAfter < GOLEM_KICK_IMPACT_TIME_SECONDS
  ) {
    return;
  }

  const target = state.creatures.find(
    (creature) =>
      creature.id === golem.golemKickTargetId &&
      creature.alive &&
      creature.kind === "ball" &&
      (creature.frozenSecondsRemaining ?? 0) > 0 &&
      !creature.pushedDirection,
  );
  golem.golemKickImpactApplied = true;
  if (!target || !golem.golemKickDirection) return;
  pushFrozenBall(state, target, golem.golemKickDirection);
  playHammerImpact();
}

/** Clears the previous kick target after the attack animation finishes. */
function clearGolemKick(golem: Creature): void {
  golem.golemKickTargetId = undefined;
  golem.golemKickDirection = undefined;
  golem.golemKickImpactApplied = undefined;
}

/** Returns the movement interval for the ball or for a runner at player speed. */
function getCreatureMoveInterval(creature: Creature): number {
  if (creature.kind === "runner") return RUNNER_MOVE_INTERVAL_SECONDS;
  if (creature.kind === "golem") return GOLEM_MOVE_INTERVAL_SECONDS;
  return CREATURE_MOVE_INTERVAL_SECONDS;
}

/** Returns the player's tile: every creature, runners included, always chases the player. */
function getCreatureTarget(state: GameState): { x: number; y: number } {
  return { x: state.player.tileX, y: state.player.tileY };
}

/** Checks whether a creature could step onto the given tile. */
function canCreatureEnter(state: GameState, creature: Creature, x: number, y: number): boolean {
  const occupied = state.creatures.some(
    (other) => other.alive && other.id !== creature.id && other.tileX === x && other.tileY === y,
  );
  return (
    !occupied &&
    isWalkableForCreature(
      x,
      y,
      state.grid,
      state.filledLava,
      state.mounds,
      state.blocks,
      state.hammers,
      state.creatures,
      state.prizes,
      state.damagedFloor,
    )
  );
}

/** Checks that the creature cannot move in any of the four directions. */
function isBlockedOnAllSides(state: GameState, creature: Creature): boolean {
  return DIRECTIONS.every((direction) => {
    const { dx, dy } = getDirDelta(direction);
    return !canCreatureEnter(state, creature, creature.tileX + dx, creature.tileY + dy);
  });
}

/** Returns the direction of a mound adjacent to the creature, if any. */
function findAdjacentMoundDirection(state: GameState, creature: Creature): Direction | undefined {
  return DIRECTIONS.find((direction) => {
    const { dx, dy } = getDirDelta(direction);
    return state.mounds.some(
      (mound) => mound.x === creature.tileX + dx && mound.y === creature.tileY + dy,
    );
  });
}

/**
 * Handles a runner enclosed on every side: it faces an adjacent pivot and removes it
 * after three turns. Returns true while the runner is stuck and must not chase.
 */
function breakPivotWhenBlocked(state: GameState, creature: Creature): boolean {
  if (!isBlockedOnAllSides(state, creature)) {
    creature.turnsBesidePivot = 0;
    return false;
  }
  const direction = findAdjacentMoundDirection(state, creature);
  if (!direction) return true;
  if (creature.dir !== direction) {
    creature.dir = direction;
    creature.turnsBesidePivot = 0;
    return true;
  }
  creature.turnsBesidePivot = (creature.turnsBesidePivot ?? 0) + 1;
  if (creature.turnsBesidePivot > 2) {
    const { dx, dy } = getDirDelta(direction);
    const x = creature.tileX + dx;
    const y = creature.tileY + dy;
    state.mounds = state.mounds.filter((mound) => mound.x !== x || mound.y !== y);
    creature.turnsBesidePivot = 0;
  }
  return true;
}

/** Tries one tile toward its selected target and retargets every three moves. */
function attemptCreatureStep(
  state: GameState,
  creature: Creature,
  target: { x: number; y: number },
): void {
  if (creature.kind === "runner") {
    creature.dir = getRunnerChaseDirection(state, creature, target);
  } else if (creature.kind === "ball" || creature.kind === undefined) {
    const movesSinceRetarget = creature.movesSinceRetarget ?? BALL_RETARGET_INTERVAL_MOVES;
    if (movesSinceRetarget >= BALL_RETARGET_INTERVAL_MOVES) {
      creature.dir =
        getBallChaseDirection(state, creature, target) ??
        getDirectChaseDirection(creature, target.x, target.y);
      creature.movesSinceRetarget = 0;
    }
  } else {
    const movesSinceRetarget = creature.movesSinceRetarget ?? CREATURE_RETARGET_INTERVAL_MOVES;
    if (movesSinceRetarget >= CREATURE_RETARGET_INTERVAL_MOVES) {
      creature.dir = getDirectChaseDirection(creature, target.x, target.y);
      creature.movesSinceRetarget = 0;
    }
  }

  const { dx, dy } = getDirDelta(creature.dir);
  const nextX = creature.tileX + dx;
  const nextY = creature.tileY + dy;
  if (!canCreatureEnter(state, creature, nextX, nextY)) {
    if (creature.kind === "ball" || creature.kind === undefined) {
      creature.dir = getBallDetourDirection(state, creature) ?? creature.dir;
      return;
    }
    if (creature.kind !== "runner") {
      creature.dir = rotateDirCW(creature.dir);
      creature.movesSinceRetarget = 0;
      return;
    }
    creature.dir = getClosestOpenDirection(state, creature, target);
    creature.movesSinceRetarget = 0;
    return;
  }

  const prevX = creature.tileX;
  const prevY = creature.tileY;
  creature.previousTileX = prevX;
  creature.previousTileY = prevY;
  creature.tileX = nextX;
  creature.tileY = nextY;
  creature.movesSinceRetarget = (creature.movesSinceRetarget ?? 0) + 1;
  displaceEggAt(state, nextX, nextY, prevX, prevY);
}

/** Finds the ball's first step along a shortest walkable path to the player. */
function getBallChaseDirection(
  state: GameState,
  creature: Creature,
  target: { x: number; y: number },
): Direction | null {
  const startKey = `${creature.tileX},${creature.tileY}`;
  const targetKey = `${target.x},${target.y}`;
  const queue: { x: number; y: number }[] = [{ x: creature.tileX, y: creature.tileY }];
  const visited = new Set([startKey]);
  const firstStep = new Map<string, Direction>();

  for (let index = 0; index < queue.length; index++) {
    const current = queue[index]!;
    const currentKey = `${current.x},${current.y}`;
    if (currentKey === targetKey) return firstStep.get(currentKey) ?? creature.dir;

    for (const direction of getPreferredDirections(current, target)) {
      const { dx, dy } = getDirDelta(direction);
      const nextX = current.x + dx;
      const nextY = current.y + dy;
      const nextKey = `${nextX},${nextY}`;
      if (visited.has(nextKey)) continue;
      if (nextKey !== targetKey && !canCreatureEnter(state, creature, nextX, nextY)) continue;

      visited.add(nextKey);
      firstStep.set(nextKey, currentKey === startKey ? direction : firstStep.get(currentKey)!);
      if (nextKey === targetKey) return firstStep.get(nextKey)!;
      queue.push({ x: nextX, y: nextY });
    }
  }

  return null;
}

/** Turns a ball toward a free side when its current straight-line route is blocked. */
function getBallDetourDirection(state: GameState, creature: Creature): Direction | null {
  const clockwise = rotateDirCW(creature.dir);
  const counterclockwise = rotateDirCW(rotateDirCW(rotateDirCW(creature.dir)));
  const reverse = rotateDirCW(rotateDirCW(creature.dir));
  return (
    [clockwise, counterclockwise, reverse].find((direction) => {
      const { dx, dy } = getDirDelta(direction);
      return canCreatureEnter(state, creature, creature.tileX + dx, creature.tileY + dy);
    }) ?? null
  );
}

/**
 * Finds a shortest cardinal path to the player using BFS and returns the runner's
 * first step. This avoids clockwise turns that cause the runner to patrol a dead end.
 */
function getRunnerChaseDirection(
  state: GameState,
  creature: Creature,
  target: { x: number; y: number },
): Direction {
  const startKey = `${creature.tileX},${creature.tileY}`;
  const targetKey = `${target.x},${target.y}`;
  const queue: { x: number; y: number }[] = [{ x: creature.tileX, y: creature.tileY }];
  const visited = new Set([startKey]);
  const firstStep = new Map<string, Direction>();

  for (let index = 0; index < queue.length; index++) {
    const current = queue[index]!;
    const currentKey = `${current.x},${current.y}`;
    if (currentKey === targetKey) {
      const direction = firstStep.get(currentKey);
      if (direction) return direction;
      return creature.dir;
    }

    for (const direction of getPreferredDirections(current, target)) {
      const { dx, dy } = getDirDelta(direction);
      const nextX = current.x + dx;
      const nextY = current.y + dy;
      const nextKey = `${nextX},${nextY}`;
      if (visited.has(nextKey)) continue;
      if (
        currentKey === startKey &&
        nextKey !== targetKey &&
        isPreviousTile(creature, nextX, nextY) &&
        hasAlternativeRunnerExit(state, creature, target)
      ) {
        continue;
      }
      if (nextKey !== targetKey && !canCreatureEnter(state, creature, nextX, nextY)) continue;

      visited.add(nextKey);
      firstStep.set(nextKey, currentKey === startKey ? direction : firstStep.get(currentKey)!);
      queue.push({ x: nextX, y: nextY });
    }
  }

  return getClosestOpenDirection(state, creature, target);
}

/** Returns whether a tile is the runner's immediately previous tile. */
function isPreviousTile(creature: Creature, x: number, y: number): boolean {
  return creature.previousTileX === x && creature.previousTileY === y;
}

/** Checks whether a runner has an open exit other than its previous tile. */
function hasAlternativeRunnerExit(
  state: GameState,
  creature: Creature,
  target: { x: number; y: number },
): boolean {
  return DIRECTIONS.some((direction) => {
    const { dx, dy } = getDirDelta(direction);
    const x = creature.tileX + dx;
    const y = creature.tileY + dy;
    return (
      (x === target.x && y === target.y) ||
      (!isPreviousTile(creature, x, y) && canCreatureEnter(state, creature, x, y))
    );
  });
}

/** Orders directions toward the target first, while keeping a stable fallback. */
function getPreferredDirections(
  position: { x: number; y: number },
  target: { x: number; y: number },
): Direction[] {
  const byDistance = (direction: Direction): number => {
    const { dx, dy } = getDirDelta(direction);
    return Math.abs(target.x - (position.x + dx)) + Math.abs(target.y - (position.y + dy));
  };
  return [...DIRECTIONS].sort((first, second) => {
    const distanceDifference = byDistance(first) - byDistance(second);
    return distanceDifference !== 0
      ? distanceDifference
      : DIRECTIONS.indexOf(first) - DIRECTIONS.indexOf(second);
  });
}

/** Chooses the open neighbour that is geographically closest to the target. */
function getClosestOpenDirection(
  state: GameState,
  creature: Creature,
  target: { x: number; y: number },
): Direction {
  let openDirections = DIRECTIONS.filter((direction) => {
    const { dx, dy } = getDirDelta(direction);
    return canCreatureEnter(state, creature, creature.tileX + dx, creature.tileY + dy);
  });
  if (creature.previousTileX !== undefined && creature.previousTileY !== undefined) {
    const withoutPrevious = openDirections.filter((direction) => {
      const { dx, dy } = getDirDelta(direction);
      return (
        creature.tileX + dx !== creature.previousTileX ||
        creature.tileY + dy !== creature.previousTileY
      );
    });
    if (withoutPrevious.length > 0) openDirections = withoutPrevious;
  }
  if (openDirections.length === 0) return creature.dir;

  return openDirections.sort((first, second) => {
    const firstDelta = getDirDelta(first);
    const secondDelta = getDirDelta(second);
    const firstDistance =
      Math.abs(target.x - (creature.tileX + firstDelta.dx)) +
      Math.abs(target.y - (creature.tileY + firstDelta.dy));
    const secondDistance =
      Math.abs(target.x - (creature.tileX + secondDelta.dx)) +
      Math.abs(target.y - (creature.tileY + secondDelta.dy));
    return firstDistance - secondDistance;
  })[0]!;
}

/** Chooses the cardinal direction that most directly reduces distance to a target. */
function getDirectChaseDirection(
  creature: Creature,
  playerTileX: number,
  playerTileY: number,
): Direction {
  const deltaX = playerTileX - creature.tileX;
  const deltaY = playerTileY - creature.tileY;
  if (Math.abs(deltaX) >= Math.abs(deltaY) && deltaX !== 0) {
    return deltaX > 0 ? "right" : "left";
  }
  if (deltaY !== 0) return deltaY > 0 ? "down" : "up";
  return creature.dir;
}

/** Interpolates a creature toward its destination tile at its movement rate. */
function moveCreatureTowardTile(creature: Creature, dt: number, moveInterval: number): void {
  const remainingX = creature.tileX - creature.x;
  const remainingY = creature.tileY - creature.y;
  const remainingDistance = Math.hypot(remainingX, remainingY);
  const movementDistance = dt / moveInterval;
  if (remainingDistance <= movementDistance) {
    creature.x = creature.tileX;
    creature.y = creature.tileY;
    return;
  }
  if (remainingDistance === 0) return;
  creature.x += (remainingX / remainingDistance) * movementDistance;
  creature.y += (remainingY / remainingDistance) * movementDistance;
}

/** Applies one hit and respawns the player when a creature reaches them. */
function hurtPlayerOnContact(state: GameState, creature: Creature): void {
  const player = state.player;
  if (player.invincibleTimer > 0 || player.action === "hit") return;
  if (Math.hypot(creature.x - player.x, creature.y - player.y) >= 0.7) return;
  player.lives--;
  player.action = "hit";
  player.actionTimer = PLAYER_DEATH_ANIMATION_DURATION_SECONDS;
  player.invincibleTimer = 2.0;
  player.moving = false;
  playHurt();
  if (player.lives <= 0) {
    state.status = "game_over";
  }
}
