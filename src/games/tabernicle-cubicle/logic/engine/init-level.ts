import type { CellType } from "../types";
import type { Direction } from "../types";
import type { DinoEgg, PrizeCollectible } from "../types";
import type { GameState } from "../types";
import type { Hammer } from "../types";
import type { LavaCreature } from "../types";
import type { LevelDef } from "../types";
import type { Mound } from "../types";
import type { Player } from "../types";
import type { Spring } from "../types";
import type { StoneBlock } from "../types";
import type { VolcanoSpawner } from "../types";
import { LEVELS } from "../levels";
import { GRID_COLS, GRID_ROWS, DEFAULT_LEVEL_TIME_LIMIT_SECONDS } from "../types";
import { getSpringDelta, getSpringDirection } from "../springs";
import { HAMMER_MARKERS, HAMMER_MARKER_ROTATIONS } from "../types";
import {
  getLevelElementDirectionsMap,
  getLevelElementsMap,
  getLevelTerrainMap,
} from "../levelMaps";
import {
  BOMB_MOVE_INTERVAL_SECONDS,
  BOMB_SLOW_MOVE_INTERVAL_SECONDS,
  CREATURE_MOVE_INTERVAL_SECONDS,
  GOLEM_MOVE_INTERVAL_SECONDS,
  PETRIFIED_ROCK_LIFETIME_SECONDS,
  RUNNER_MOVE_INTERVAL_SECONDS,
} from "./constants";
import { getElementDirection, getLegacyElementDirection } from "../elementDirections";
import { getPrizeDefinition } from "../prizes";

export function initLevel(
  levelIndex: number,
  lives = 3,
  score = 0,
  levels: LevelDef[] = LEVELS,
): GameState {
  const activeLevels = levels.length > 0 ? levels : LEVELS;
  const safeIndex = Math.max(0, Math.min(levelIndex, activeLevels.length - 1));
  const levelDef = activeLevels[safeIndex]!;
  const gridCols = levelDef.columns ?? GRID_COLS;
  const gridRows = levelDef.rows ?? GRID_ROWS;

  const grid = buildGrid(levelDef, gridCols, gridRows);
  const elementsMap = getLevelElementsMap(levelDef, gridCols, gridRows);
  const directionsMap = getLevelElementDirectionsMap(levelDef, gridCols, gridRows);
  const filledLava = buildFilledLava(gridRows, gridCols);
  const mounds: Mound[] = [];
  const blocks: StoneBlock[] = [];
  const creatures: LavaCreature[] = [];
  const volcanoes: VolcanoSpawner[] = [];
  const eggs: DinoEgg[] = [];
  const prizes: PrizeCollectible[] = [];
  let startPlayerPos = { x: 2, y: 2, dir: "down" as Direction };

  let creatureCounter = 0;
  let eggCounter = 0;
  let prizeCounter = 0;

  for (let r = 0; r < gridRows; r++) {
    const rowStr = elementsMap[r] || ".".repeat(gridCols);
    for (let c = 0; c < gridCols; c++) {
      const char = rowStr[c] || ".";
      switch (char) {
        case "V":
        case "Z":
          grid[r]![c] = "volcano";
          volcanoes.push({
            x: c,
            y: r,
            spawnType: char === "Z" ? "bomb" : undefined,
            direction: getElementDirection({ elementDirections: directionsMap }, c, r),
            cooldown: levelDef.volcanoCooldown,
            timer: levelDef.volcanoCooldown,
          });
          break;
        case "P":
          startPlayerPos = {
            x: c,
            y: r,
            dir: getElementDirection({ elementDirections: directionsMap }, c, r) ?? "down",
          };
          break;
        case "E":
          eggs.push({
            id: `egg-${++eggCounter}`,
            x: c,
            y: r,
            collected: false,
          });
          break;
        case "B":
          creatures.push({
            id: `creature-${++creatureCounter}`,
            kind: "ball",
            x: c,
            y: r,
            tileX: c,
            tileY: r,
            dir: "down",
            moveCooldown: 0,
            frozenSecondsRemaining: PETRIFIED_ROCK_LIFETIME_SECONDS,
            alive: true,
          });
          break;
        case "C":
        case "N":
        case "X":
        case "G": {
          const direction = getElementDirection({ elementDirections: directionsMap }, c, r);
          const creatureKind =
            char === "N" ? "runner" : char === "X" ? "bomb" : char === "G" ? "golem" : "ball";
          creatures.push({
            id: `creature-${++creatureCounter}`,
            kind: creatureKind,
            x: c,
            y: r,
            tileX: c,
            tileY: r,
            dir:
              direction ??
              getLegacyElementDirection(char) ??
              (["left", "right", "up", "down"] as Direction[])[Math.floor(Math.random() * 4)],
            moveCooldown:
              creatureKind === "runner"
                ? RUNNER_MOVE_INTERVAL_SECONDS
                : creatureKind === "bomb"
                  ? BOMB_SLOW_MOVE_INTERVAL_SECONDS
                  : creatureKind === "golem"
                    ? GOLEM_MOVE_INTERVAL_SECONDS
                    : CREATURE_MOVE_INTERVAL_SECONDS,
            movesSinceRetarget: direction ? 0 : undefined,
            bombPhase: creatureKind === "bomb" ? "running" : undefined,
            bombMoves: creatureKind === "bomb" ? 0 : undefined,
            bombPhaseElapsedSeconds: creatureKind === "bomb" ? 0 : undefined,
            alive: true,
          });
          break;
        }
        case "O":
          mounds.push({ x: c, y: r });
          break;
        case "a":
        case "b":
        case "c":
        case "d":
          if (getPrizeDefinition(char)) {
            prizes.push({
              id: `prize-${++prizeCounter}`,
              x: c,
              y: r,
              marker: char,
              collected: false,
            });
          }
          break;
      }
    }
  }

  const springs = detectSprings(grid, elementsMap, directionsMap, gridRows, gridCols);
  const hammers = detectHammers(elementsMap, directionsMap, gridRows, gridCols);

  const player: Player = createPlayer(startPlayerPos, lives);

  return {
    levelIndex: safeIndex,
    grid,
    filledLava,
    damagedFloor: [],
    player,
    startPlayerPos,
    mounds,
    blocks,
    flames: [],
    blockBreakEffects: [],
    petrifiedSmokeEffects: [],
    creatures,
    volcanoes,
    creatureLimits: {
      ball: levelDef.maxBalls ?? levelDef.maxCreatures,
      runner: levelDef.maxRunners ?? levelDef.maxCreatures,
      bomb: levelDef.maxBombs ?? levelDef.maxCreatures,
      golem: levelDef.maxGolems ?? 0,
    },
    springs,
    hammers,
    eggs,
    prizes,
    prizeScoreEffects: [],
    eggsCollected: 0,
    totalEggs: eggs.length,
    status: "playing",
    score,
    levelTimeSeconds: 0,
    levelTimeLimitSeconds: levelDef.timeLimitSeconds ?? DEFAULT_LEVEL_TIME_LIMIT_SECONDS,
    visualStyleId: levelDef.visualStyleId ?? "classic",
  };
}

/** Restarts after losing a life while retaining items and filled lava from the current attempt. */
export function restartLevelAfterLifeLost(
  state: GameState,
  levels: LevelDef[] = LEVELS,
): GameState {
  const restarted = initLevel(state.levelIndex, state.player.lives, state.score, levels);
  const collectedEggs = new Set(
    state.eggs.filter((egg) => egg.collected).map((egg) => `${egg.x},${egg.y}`),
  );
  const collectedPrizes = new Set(
    state.prizes.filter((prize) => prize.collected).map((prize) => `${prize.x},${prize.y}`),
  );

  restarted.eggs = restarted.eggs.map((egg) => ({
    ...egg,
    collected: collectedEggs.has(`${egg.x},${egg.y}`),
  }));
  restarted.eggsCollected = restarted.eggs.filter((egg) => egg.collected).length;
  restarted.prizes = restarted.prizes.map((prize) => ({
    ...prize,
    collected: collectedPrizes.has(`${prize.x},${prize.y}`),
  }));
  restarted.filledLava = restarted.filledLava.map((row, y) =>
    row.map((filled, x) => filled || (state.filledLava[y]?.[x] ?? false)),
  );
  return restarted;
}

function buildGrid(levelDef: LevelDef, gridCols: number, gridRows: number): CellType[][] {
  const terrainMap = getLevelTerrainMap(levelDef, gridCols, gridRows);
  const grid: CellType[][] = [];
  for (let r = 0; r < gridRows; r++) {
    const rowCells: CellType[] = [];
    const rowStr = terrainMap[r] || ".".repeat(gridCols);
    for (let c = 0; c < gridCols; c++) {
      const char = rowStr[c] || ".";
      rowCells.push(charToCellType(char));
    }
    grid.push(rowCells);
  }
  return grid;
}

function charToCellType(char: string): CellType {
  switch (char) {
    case "#":
      return "wall";
    case "~":
      return "lava";
    case "S":
      return "rough";
    case "?":
      return "help";
    default:
      return "empty";
  }
}

function buildFilledLava(gridRows: number, gridCols: number): boolean[][] {
  const filledLava: boolean[][] = [];
  for (let r = 0; r < gridRows; r++) {
    filledLava.push(new Array(gridCols).fill(false));
  }
  return filledLava;
}

function createPlayer(
  startPlayerPos: { x: number; y: number; dir: Direction },
  lives: number,
): Player {
  return {
    x: startPlayerPos.x,
    y: startPlayerPos.y,
    tileX: startPlayerPos.x,
    tileY: startPlayerPos.y,
    dir: startPlayerPos.dir,
    moving: false,
    moveProgress: 0,
    startX: startPlayerPos.x,
    startY: startPlayerPos.y,
    targetX: startPlayerPos.x,
    targetY: startPlayerPos.y,
    action: "idle",
    actionTimer: 0,
    lives,
    invincibleTimer: 0,
    sameDirTime: 0,
  };
}

/**
 * Detects oriented spring markers and legacy adjacent spring pairs.
 */
function detectSprings(
  grid: CellType[][],
  map: string[],
  directionsMap: string[],
  gridRows: number,
  gridCols: number,
): Spring[] {
  const springs: Spring[] = [];
  let springCounter = 0;
  const springUsed = new Set<string>();
  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const markerDirection = getSpringDirection(map[r]?.[c] ?? "");
      if (!markerDirection) continue;
      const direction =
        getElementDirection({ elementDirections: directionsMap }, c, r) ?? markerDirection;
      if (!direction) continue;

      const base = { x: c, y: r };
      const delta = getSpringDelta(direction);
      const mechanism = { x: c + delta.x, y: r + delta.y };
      if (
        mechanism.x < 0 ||
        mechanism.x >= gridCols ||
        mechanism.y < 0 ||
        mechanism.y >= gridRows
      ) {
        continue;
      }

      springs.push({
        id: `spring-${++springCounter}`,
        cells: [base, mechanism],
        base,
        mechanism,
        direction,
      });
      springUsed.add(`${r},${c}`);
      springUsed.add(`${mechanism.y},${mechanism.x}`);
      grid[r]![c] = "spring";
      grid[mechanism.y]![mechanism.x] = "spring";
    }
  }

  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const key = `${r},${c}`;
      if (springUsed.has(key) || map[r]?.[c] !== "M") continue;
      const rightPartner = c + 1 < gridCols && map[r]?.[c + 1] === "M";
      const downPartner = r + 1 < gridRows && map[r + 1]?.[c] === "M";
      const legacyDirection = rightPartner ? "right" : downPartner ? "down" : undefined;
      if (!legacyDirection) continue;

      const direction =
        getElementDirection({ elementDirections: directionsMap }, c, r) ?? legacyDirection;
      const delta = getSpringDelta(direction);
      const mechanism = { x: c + delta.x, y: r + delta.y };
      if (
        mechanism.x < 0 ||
        mechanism.x >= gridCols ||
        mechanism.y < 0 ||
        mechanism.y >= gridRows
      ) {
        continue;
      }

      const base = { x: c, y: r };
      springs.push({
        id: `spring-${++springCounter}`,
        cells: [base, mechanism],
        base,
        mechanism,
        direction,
      });
      springUsed.add(key);
      springUsed.add(`${mechanism.y},${mechanism.x}`);
      if (rightPartner) springUsed.add(`${r},${c + 1}`);
      if (downPartner) springUsed.add(`${r + 1},${c}`);
      grid[r]![c] = "spring";
      grid[mechanism.y]![mechanism.x] = "spring";
    }
  }
  return springs;
}

/**
 * Detects hammers (3x3 blocks of hammer markers) and initializes their facing direction.
 */
function detectHammers(
  map: string[],
  directionsMap: string[],
  gridRows: number,
  gridCols: number,
): Hammer[] {
  const hammers: Hammer[] = [];
  let hammerCounter = 0;
  const hammerUsed = new Set<string>();
  for (let r = 0; r <= gridRows - 3; r++) {
    for (let c = 0; c <= gridCols - 3; c++) {
      const topLeft = `${r},${c}`;
      if (hammerUsed.has(topLeft)) continue;
      let isHammerBlock = true;
      for (let dr = 0; dr < 3 && isHammerBlock; dr++) {
        for (let dc = 0; dc < 3; dc++) {
          if (!HAMMER_MARKERS.includes(map[r + dr]?.[c + dc] as (typeof HAMMER_MARKERS)[number])) {
            isHammerBlock = false;
            break;
          }
        }
      }
      if (isHammerBlock) {
        for (let dr = 0; dr < 3; dr++) {
          for (let dc = 0; dc < 3; dc++) {
            hammerUsed.add(`${r + dr},${c + dc}`);
          }
        }
        const centerX = c + 1;
        const centerY = r + 1;
        const centerMarker = map[centerY]?.[centerX] ?? "H";
        const direction = getElementDirection(
          { elementDirections: directionsMap },
          centerX,
          centerY,
        );
        const rotationFromDirection: Record<Direction, number> = {
          up: 0,
          right: 90,
          down: 180,
          left: 270,
        };
        hammers.push({
          id: `hammer-${++hammerCounter}`,
          centerX,
          centerY,
          rotation: direction
            ? rotationFromDirection[direction]
            : (HAMMER_MARKER_ROTATIONS[centerMarker] ?? 0),
        });
      }
    }
  }
  return hammers;
}
