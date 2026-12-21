import type { CreatureKind, Direction, GameState, VolcanoSpawn } from "../types";
import { getDirDelta } from "./dir";
import { isDamagedFloor } from "./damaged-floor";
import {
  BOMB_MOVE_INTERVAL_SECONDS,
  BOMB_SLOW_MOVE_INTERVAL_SECONDS,
  CREATURE_MOVE_INTERVAL_SECONDS,
  GOLEM_MOVE_INTERVAL_SECONDS,
  RUNNER_MOVE_INTERVAL_SECONDS,
  VOLCANO_OPEN_DURATION_SECONDS,
} from "./constants";
import { playCreatureSpawn } from "../audio";

type Volcano = GameState["volcanoes"][number];

/**
 * Advances every volcano: cooldown timers start the opening animation, the creature
 * appears on the volcano tile once it is open, and it walks out while the volcano closes.
 */
export function updateVolcanoes(
  state: GameState,
  dt: number,
  gridCols: number,
  gridRows: number,
): void {
  for (const volcano of state.volcanoes) {
    if (volcano.spawn) {
      advanceVolcanoSpawn(state, volcano, volcano.spawn, dt, gridCols, gridRows);
      continue;
    }
    volcano.timer -= dt;
    if (volcano.timer > 0) continue;
    volcano.timer = volcano.cooldown;
    beginVolcanoSpawn(state, volcano, gridCols, gridRows);
  }
}

/** Counts living creatures of one type, including frozen ones. */
function countActiveCreatures(state: GameState, kind: CreatureKind): number {
  return state.creatures.filter((creature) => creature.alive && (creature.kind ?? "ball") === kind)
    .length;
}

/** Counts creatures of one kind that other volcanoes are already in the middle of spawning. */
function countPendingSpawns(state: GameState, kind: CreatureKind): number {
  return state.volcanoes.filter(
    (volcano) => volcano.spawn?.phase === "opening" && volcano.spawn.kind === kind,
  ).length;
}

/**
 * Chooses the most-needed standard creature, or a bomb for a bomb-specific volcano.
 * Returns undefined when the volcano's eligible creature limits are met.
 */
function pickMissingKind(state: GameState, volcano: Volcano): CreatureKind | undefined {
  const kinds: CreatureKind[] =
    volcano.spawnType === "bomb" ? ["bomb"] : ["ball", "runner", "golem"];
  let best: CreatureKind | undefined;
  let bestShortfall = 0;
  for (const kind of kinds) {
    const missing =
      state.creatureLimits[kind] -
      countActiveCreatures(state, kind) -
      countPendingSpawns(state, kind);
    if (missing > bestShortfall) {
      best = kind;
      bestShortfall = missing;
    }
  }
  return best;
}

/** Reserves an exit tile and starts the opening animation. Returns false when none is free. */
function beginVolcanoSpawn(
  state: GameState,
  volcano: Volcano,
  gridCols: number,
  gridRows: number,
): boolean {
  const kind = pickMissingKind(state, volcano);
  if (!kind) return false;
  const exit = findVolcanoExit(state, volcano, gridCols, gridRows);
  if (!exit) return false;
  volcano.spawn = {
    phase: "opening",
    kind,
    elapsedSeconds: 0,
    exitX: exit.x,
    exitY: exit.y,
    direction: volcano.direction ?? exit.direction,
  };
  return true;
}

/** Moves the open/close animation forward and triggers the creature at the right moment. */
function advanceVolcanoSpawn(
  state: GameState,
  volcano: Volcano,
  spawn: VolcanoSpawn,
  dt: number,
  gridCols: number,
  gridRows: number,
): void {
  const elapsedSeconds = spawn.elapsedSeconds + dt;
  if (elapsedSeconds < VOLCANO_OPEN_DURATION_SECONDS) {
    volcano.spawn = { ...spawn, elapsedSeconds };
    return;
  }
  if (spawn.phase === "closing") {
    volcano.spawn = undefined;
    return;
  }
  if (canSpawnAt(state, spawn.exitX, spawn.exitY, gridCols, gridRows)) {
    addVolcanoCreature(state, volcano, spawn);
  }
  volcano.spawn = {
    ...spawn,
    phase: "closing",
    elapsedSeconds: elapsedSeconds - VOLCANO_OPEN_DURATION_SECONDS,
  };
}

/** Finds the first eligible adjacent tile, starting at the volcano's selected facing. */
function findVolcanoExit(
  state: GameState,
  volcano: Volcano,
  gridCols: number,
  gridRows: number,
): { x: number; y: number; direction: Direction } | undefined {
  for (const direction of getVolcanoSpawnDirections(volcano)) {
    const { dx, dy } = getDirDelta(direction);
    const x = volcano.x + dx;
    const y = volcano.y + dy;
    if (canSpawnAt(state, x, y, gridCols, gridRows)) return { x, y, direction };
  }
  return undefined;
}

/** Starts spawn direction checks at the volcano's selected facing when available. */
function getVolcanoSpawnDirections(volcano: Volcano): Direction[] {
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
    !isDamagedFloor(state.damagedFloor, x, y) &&
    !state.mounds.some((mound) => mound.x === x && mound.y === y) &&
    !state.prizes.some((prize) => !prize.collected && prize.x === x && prize.y === y) &&
    !state.blocks.some((block) => block.tileX === x && block.tileY === y) &&
    !state.creatures.some((creature) => creature.tileX === x && creature.tileY === y)
  );
}

/** Adds a creature on the volcano tile that immediately walks toward the reserved exit. */
function addVolcanoCreature(state: GameState, volcano: Volcano, spawn: VolcanoSpawn): void {
  const kind = spawn.kind;
  state.creatures.push({
    id: `creature-${Date.now()}-${Math.random()}`,
    kind,
    x: volcano.x,
    y: volcano.y,
    tileX: spawn.exitX,
    tileY: spawn.exitY,
    dir: spawn.direction,
    moveCooldown: getSpawnMoveInterval(kind),
    movesSinceRetarget: volcano.direction !== undefined ? 0 : undefined,
    bombPhase: kind === "bomb" ? "running" : undefined,
    bombMoves: kind === "bomb" ? 0 : undefined,
    bombPhaseElapsedSeconds: kind === "bomb" ? 0 : undefined,
    alive: true,
  });
  playCreatureSpawn();
}

/** Returns the time a new creature needs to leave the volcano tile. */
function getSpawnMoveInterval(kind: CreatureKind): number {
  if (kind === "runner") return RUNNER_MOVE_INTERVAL_SECONDS;
  if (kind === "golem") return GOLEM_MOVE_INTERVAL_SECONDS;
  return kind === "bomb" ? BOMB_SLOW_MOVE_INTERVAL_SECONDS : CREATURE_MOVE_INTERVAL_SECONDS;
}
