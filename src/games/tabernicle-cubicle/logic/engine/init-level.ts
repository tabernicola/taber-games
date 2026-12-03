import type { CellType } from "../types";
import type { Direction } from "../types";
import type { DinoEgg } from "../types";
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
  const filledLava = buildFilledLava(gridRows, gridCols);
  const mounds: Mound[] = [];
  const blocks: StoneBlock[] = [];
  const creatures: LavaCreature[] = [];
  const volcanoes: VolcanoSpawner[] = [];
  const eggs: DinoEgg[] = [];
  let startPlayerPos = { x: 2, y: 2, dir: "down" as Direction };

  let blockCounter = 0;
  let creatureCounter = 0;
  let eggCounter = 0;

  for (let r = 0; r < gridRows; r++) {
    const rowStr = levelDef.map[r] || ".".repeat(gridCols);
    for (let c = 0; c < gridCols; c++) {
      const char = rowStr[c] || ".";
      switch (char) {
        case "V":
          volcanoes.push({
            x: c,
            y: r,
            cooldown: levelDef.volcanoCooldown,
            timer: levelDef.volcanoCooldown,
            maxCreatures: levelDef.maxCreatures,
          });
          break;
        case "P":
          startPlayerPos = { x: c, y: r, dir: "down" };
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
          blocks.push({
            id: `block-${++blockCounter}`,
            x: c,
            y: r,
            tileX: c,
            tileY: r,
            sliding: false,
            slideDir: null,
            speed: 8.5,
          });
          break;
        case "C":
          creatures.push({
            id: `creature-${++creatureCounter}`,
            x: c,
            y: r,
            tileX: c,
            tileY: r,
            dir: (["left", "right", "up", "down"] as Direction[])[Math.floor(Math.random() * 4)],
            moveCooldown: 0.4,
            alive: true,
          });
          break;
        case "O":
          mounds.push({ x: c, y: r });
          break;
      }
    }
  }

  const springs = detectSprings(grid, levelDef.map, gridRows, gridCols);
  const hammers = detectHammers(levelDef.map, gridRows, gridCols);

  // The hammer always sits on rough ground: enemies cannot walk on it,
  // and no mound can be placed on it. Overwrite the grid cells so the
  // ground underneath is rough while the hammer object is still tracked.
  for (const hammer of hammers) {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const r = hammer.centerY + dr;
        const c = hammer.centerX + dc;
        if (r >= 0 && r < gridRows && c >= 0 && c < gridCols) {
          grid[r][c] = "rough";
        }
      }
    }
  }

  const player: Player = createPlayer(startPlayerPos, lives);

  return {
    levelIndex: safeIndex,
    grid,
    filledLava,
    player,
    startPlayerPos,
    mounds,
    blocks,
    flames: [],
    blockBreakEffects: [],
    petrifiedSmokeEffects: [],
    creatures,
    volcanoes,
    springs,
    hammers,
    eggs,
    eggsCollected: 0,
    totalEggs: eggs.length,
    status: "playing",
    score,
    levelTimeSeconds: 0,
    levelTimeLimitSeconds: levelDef.timeLimitSeconds ?? DEFAULT_LEVEL_TIME_LIMIT_SECONDS,
    visualStyleId: levelDef.visualStyleId ?? "classic",
  };
}

function buildGrid(levelDef: LevelDef, gridCols: number, gridRows: number): CellType[][] {
  const grid: CellType[][] = [];
  for (let r = 0; r < gridRows; r++) {
    const rowCells: CellType[] = [];
    const rowStr = levelDef.map[r] || ".".repeat(gridCols);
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
    case "V":
      return "volcano";
    case "P":
      return "empty";
    case "E":
      return "empty";
    case "B":
      return "empty";
    case "C":
      return "empty";
    case "M":
    case "R":
    case "L":
    case "U":
    case "D":
      return "spring";
    case "O":
      return "empty";
    case "H":
    case "I":
    case "J":
    case "K":
      return "hammer";
    case "S":
      return "rough";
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
  gridRows: number,
  gridCols: number,
): Spring[] {
  const springs: Spring[] = [];
  let springCounter = 0;
  const springUsed = new Set<string>();
  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const direction = getSpringDirection(map[r]?.[c] ?? "");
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
      grid[mechanism.y]![mechanism.x] = "spring";
    }
  }

  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const key = `${r},${c}`;
      if (springUsed.has(key) || map[r]?.[c] !== "M") continue;
      if (c + 1 < gridCols && map[r]?.[c + 1] === "M" && !springUsed.has(`${r},${c + 1}`)) {
        const base = { x: c, y: r };
        const mechanism = { x: c + 1, y: r };
        springs.push({
          id: `spring-${++springCounter}`,
          cells: [base, mechanism],
          base,
          mechanism,
          direction: "right",
        });
        springUsed.add(key);
        springUsed.add(`${r},${c + 1}`);
      } else if (r + 1 < gridRows && map[r + 1]?.[c] === "M" && !springUsed.has(`${r + 1},${c}`)) {
        const base = { x: c, y: r };
        const mechanism = { x: c, y: r + 1 };
        springs.push({
          id: `spring-${++springCounter}`,
          cells: [base, mechanism],
          base,
          mechanism,
          direction: "down",
        });
        springUsed.add(key);
        springUsed.add(`${r + 1},${c}`);
      }
    }
  }
  return springs;
}

/**
 * Detects hammers (3x3 blocks of hammer markers) and initializes their facing direction.
 */
function detectHammers(map: string[], gridRows: number, gridCols: number): Hammer[] {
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
        const centerMarker = map[r + 1]?.[c + 1] ?? "H";
        hammers.push({
          id: `hammer-${++hammerCounter}`,
          centerX: c + 1,
          centerY: r + 1,
          rotation: HAMMER_MARKER_ROTATIONS[centerMarker] ?? 0,
        });
      }
    }
  }
  return hammers;
}
