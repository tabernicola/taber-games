import type { Direction, GameState } from "../types";
import { getDirDelta } from "./dir";
import { isWalkableForCreature } from "./collision";
import { rotateDirCW } from "./hammers";
import { displaceEggAt } from "./egg-displacement";
import {
  CREATURE_MOVE_INTERVAL_SECONDS,
  RUNNER_FREEZE_DURATION_SECONDS,
  RUNNER_MOVE_INTERVAL_SECONDS,
} from "./constants";
import { playCalcine, playCreatureSpawn, playHurt } from "../audio";

type Creature = GameState["creatures"][number];
const CREATURE_RETARGET_INTERVAL_MOVES = 3;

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
  if (resetPetrifiedBlock(state, x, y)) return true;
  return calcineTouchedCreature(state, x, y, gridCols, gridRows);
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
    state.mounds.some((mound) => mound.x === tileX && mound.y === tileY)
  );
}

/** Resets a petrified creature's lifetime when struck by a flame. */
function resetPetrifiedBlock(state: GameState, x: number, y: number): boolean {
  const block = state.blocks.find(
    (candidate) =>
      candidate.isPetrifiedCreature && Math.hypot(x - candidate.x, y - candidate.y) < 0.65,
  );
  if (!block) return false;
  block.petrifiedAgeSeconds = 0;
  return true;
}

/** Calcines the first living creature touched by a flame and creates its rock. */
function calcineTouchedCreature(
  state: GameState,
  x: number,
  y: number,
  gridCols: number,
  gridRows: number,
): boolean {
  for (let index = state.creatures.length - 1; index >= 0; index--) {
    const creature = state.creatures[index];
    if (!creature.alive || Math.hypot(x - creature.x, y - creature.y) >= 0.65) continue;
    if (creature.kind === "runner") {
      if ((creature.frozenSecondsRemaining ?? 0) > 0) {
        state.creatures.splice(index, 1);
        state.petrifiedSmokeEffects.push({
          x: creature.x,
          y: creature.y,
          timeRemaining: 0.7,
          duration: 0.7,
          kind: "runner",
        });
        playCalcine();
        state.score += 75;
        return true;
      }
      freezeRunner(creature);
      return true;
    }
    calcineCreature(state, creature, index, gridCols, gridRows);
    return true;
  }
  return false;
}

/** Freezes a runner for the lifetime of a petrified block. */
function freezeRunner(creature: Creature): void {
  creature.frozenSecondsRemaining = RUNNER_FREEZE_DURATION_SECONDS;
}

/** Converts a creature into a petrified block and awards the calcine score. */
function calcineCreature(
  state: GameState,
  creature: Creature,
  creatureIndex: number,
  gridCols: number,
  gridRows: number,
): void {
  creature.alive = false;
  state.creatures.splice(creatureIndex, 1);
  playCalcine();
  state.score += 75;
  const tileX = clampTile(Math.round(creature.x), gridCols);
  const tileY = clampTile(Math.round(creature.y), gridRows);
  state.blocks.push({
    id: `block-${Date.now()}-${Math.random()}`,
    isPetrifiedCreature: true,
    petrifiedAgeSeconds: 0,
    x: tileX,
    y: tileY,
    tileX,
    tileY,
    sliding: false,
    slideDir: null,
    speed: 8.5,
  });
}

/** Keeps a creature's converted tile within the board dimensions. */
function clampTile(tile: number, size: number): number {
  return Math.max(0, Math.min(size - 1, tile));
}

/** Advances volcano timers and spawns creatures into available adjacent tiles. */
export function updateVolcanoes(
  state: GameState,
  dt: number,
  gridCols: number,
  gridRows: number,
): void {
  let activeCount = countActiveCreatures(state);
  for (const volcano of state.volcanoes) {
    volcano.timer -= dt;
    if (volcano.timer > 0) continue;
    volcano.timer = volcano.cooldown;
    if (activeCount >= volcano.maxCreatures) continue;
    if (spawnVolcanoCreature(state, volcano, gridCols, gridRows)) activeCount++;
  }
}

/** Counts living creatures and petrified creatures for volcano spawn limits. */
function countActiveCreatures(state: GameState): number {
  return (
    state.creatures.filter((creature) => creature.alive).length +
    state.blocks.filter((block) => block.isPetrifiedCreature).length
  );
}

/** Spawns a creature in the first eligible adjacent tile. */
function spawnVolcanoCreature(
  state: GameState,
  volcano: GameState["volcanoes"][number],
  gridCols: number,
  gridRows: number,
): boolean {
  const directions = getVolcanoSpawnDirections(volcano);
  for (const direction of directions) {
    const { dx, dy } = getDirDelta(direction);
    const x = volcano.x + dx;
    const y = volcano.y + dy;
    if (!canSpawnAt(state, x, y, gridCols, gridRows)) continue;
    addVolcanoCreature(
      state,
      x,
      y,
      volcano.direction ?? direction,
      volcano.kind ?? "ball",
      volcano.direction !== undefined,
    );
    return true;
  }
  return false;
}

/** Starts spawn direction checks at the volcano's selected facing when available. */
function getVolcanoSpawnDirections(volcano: GameState["volcanoes"][number]): Direction[] {
  if (!volcano.direction) return ["down", "left", "right", "up"];
  const directions: Direction[] = ["up", "right", "down", "left"];
  const start = directions.indexOf(volcano.direction);
  return [...directions.slice(start), ...directions.slice(0, start)];
}

/** Checks whether a tile is open for a newly spawned creature. */
function canSpawnAt(
  state: GameState,
  x: number,
  y: number,
  gridCols: number,
  gridRows: number,
): boolean {
  if (x < 0 || x >= gridCols || y < 0 || y >= gridRows) return false;
  const isSpawnFloor = state.grid[y][x] === "empty" || state.filledLava[y][x];
  return (
    isSpawnFloor &&
    !state.mounds.some((mound) => mound.x === x && mound.y === y) &&
    !state.blocks.some((block) => block.tileX === x && block.tileY === y) &&
    !state.creatures.some((creature) => creature.tileX === x && creature.tileY === y)
  );
}

/** Adds a new creature at the selected volcano exit. */
function addVolcanoCreature(
  state: GameState,
  x: number,
  y: number,
  direction: Direction,
  kind: "ball" | "runner",
  honorInitialDirection: boolean,
): void {
  state.creatures.push({
    id: `creature-${Date.now()}-${Math.random()}`,
    kind,
    x,
    y,
    tileX: x,
    tileY: y,
    dir: direction,
    moveCooldown: kind === "runner" ? RUNNER_MOVE_INTERVAL_SECONDS : CREATURE_MOVE_INTERVAL_SECONDS,
    movesSinceRetarget: honorInitialDirection ? 0 : undefined,
    alive: true,
  });
  playCreatureSpawn();
}

/** Moves living creatures toward the player and applies contact damage. */
export function updateCreatures(
  state: GameState,
  dt: number,
  gridCols: number,
  gridRows: number,
): void {
  for (const creature of state.creatures) {
    if (!creature.alive) continue;
    if (advanceFrozenTimer(creature, dt)) continue;
    advanceCreature(state, creature, dt);
    hurtPlayerOnContact(state, creature);
  }
}

/** Decreases a runner's freeze timer and reports whether it remains frozen. */
function advanceFrozenTimer(creature: Creature, dt: number): boolean {
  const remaining = creature.frozenSecondsRemaining ?? 0;
  if (remaining <= 0) return false;
  creature.frozenSecondsRemaining = Math.max(0, remaining - dt);
  return true;
}

/** Updates one creature's target pursuit, cooldown, and interpolated position. */
function advanceCreature(state: GameState, creature: Creature, dt: number): void {
  creature.moveCooldown -= dt;
  if (creature.moveCooldown <= 0) {
    creature.moveCooldown = getCreatureMoveInterval(creature);
    if (creature.kind === "runner" && waitAtPivot(state, creature)) return;
    attemptCreatureStep(state, creature, getCreatureTarget(state, creature));
  }
  moveCreatureTowardTile(creature, dt, getCreatureMoveInterval(creature));
}

/** Returns the movement interval for the ball or for a runner at player speed. */
function getCreatureMoveInterval(creature: Creature): number {
  return creature.kind === "runner" ? RUNNER_MOVE_INTERVAL_SECONDS : CREATURE_MOVE_INTERVAL_SECONDS;
}

/** Returns the targeted mound for a runner, or the player position otherwise. */
function getCreatureTarget(state: GameState, creature: Creature): { x: number; y: number } {
  if (creature.kind !== "runner") {
    return { x: state.player.tileX, y: state.player.tileY };
  }
  const currentPivot = state.mounds.find(
    (mound) => mound.x === creature.targetPivotX && mound.y === creature.targetPivotY,
  );
  const targetPivot =
    currentPivot ??
    [...state.mounds].sort(
      (a, b) =>
        Math.abs(a.x - creature.tileX) +
        Math.abs(a.y - creature.tileY) -
        (Math.abs(b.x - creature.tileX) + Math.abs(b.y - creature.tileY)),
    )[0];
  if (!targetPivot) {
    creature.targetPivotX = undefined;
    creature.targetPivotY = undefined;
    creature.turnsBesidePivot = 0;
    return { x: state.player.tileX, y: state.player.tileY };
  }
  if (!currentPivot) {
    creature.targetPivotX = targetPivot.x;
    creature.targetPivotY = targetPivot.y;
    creature.turnsBesidePivot = 0;
  }
  return targetPivot;
}

/** Holds a runner beside its selected pivot and removes it after three turns. */
function waitAtPivot(state: GameState, creature: Creature): boolean {
  const target = getCreatureTarget(state, creature);
  const distance = Math.abs(target.x - creature.tileX) + Math.abs(target.y - creature.tileY);
  if (distance !== 1) {
    creature.turnsBesidePivot = 0;
    return false;
  }
  const deltaX = target.x - creature.tileX;
  const deltaY = target.y - creature.tileY;
  const requiredDir: Direction =
    deltaX > 0 ? "right" : deltaX < 0 ? "left" : deltaY > 0 ? "down" : "up";
  if (creature.dir !== requiredDir) {
    creature.dir = requiredDir;
    creature.turnsBesidePivot = 0;
    return true;
  }
  creature.turnsBesidePivot = (creature.turnsBesidePivot ?? 0) + 1;
  if (creature.turnsBesidePivot > 2) {
    const moundIndex = state.mounds.findIndex(
      (mound) => mound.x === target.x && mound.y === target.y,
    );
    if (moundIndex >= 0) state.mounds.splice(moundIndex, 1);
    creature.targetPivotX = undefined;
    creature.targetPivotY = undefined;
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
  const movesSinceRetarget = creature.movesSinceRetarget ?? CREATURE_RETARGET_INTERVAL_MOVES;
  if (movesSinceRetarget >= CREATURE_RETARGET_INTERVAL_MOVES) {
    creature.dir = getDirectChaseDirection(creature, target.x, target.y);
    creature.movesSinceRetarget = 0;
  }

  const { dx, dy } = getDirDelta(creature.dir);
  const nextX = creature.tileX + dx;
  const nextY = creature.tileY + dy;
  const occupiedByCreature = state.creatures.some(
    (other) =>
      other.alive && other.id !== creature.id && other.tileX === nextX && other.tileY === nextY,
  );
  const canMove =
    !occupiedByCreature &&
    isWalkableForCreature(
      nextX,
      nextY,
      state.grid,
      state.filledLava,
      state.mounds,
      state.blocks,
      state.hammers,
      state.creatures,
    );
  if (!canMove) {
    creature.dir = rotateDirCW(creature.dir);
    creature.movesSinceRetarget = 0;
    return;
  }

  const prevX = creature.tileX;
  const prevY = creature.tileY;
  creature.tileX = nextX;
  creature.tileY = nextY;
  creature.movesSinceRetarget = (creature.movesSinceRetarget ?? 0) + 1;
  displaceEggAt(state, nextX, nextY, prevX, prevY);
}

/** Chooses the cardinal direction that most directly reduces distance to the player. */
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
  player.actionTimer = 0.8;
  player.invincibleTimer = 2.0;
  playHurt();
  respawnPlayer(state);
}

/** Sets game over at zero lives or returns the player to the starting tile. */
function respawnPlayer(state: GameState): void {
  const player = state.player;
  if (player.lives <= 0) {
    state.status = "game_over";
    return;
  }
  player.x = state.startPlayerPos.x;
  player.y = state.startPlayerPos.y;
  player.tileX = state.startPlayerPos.x;
  player.tileY = state.startPlayerPos.y;
  player.moving = false;
}
