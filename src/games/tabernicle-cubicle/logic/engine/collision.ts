import type { CellType, DamagedFloor, PrizeCollectible } from "../types";
import type { Direction } from "../types";
import type { Hammer } from "../types";
import type { Mound } from "../types";
import type { Player } from "../types";
import type { StoneBlock } from "../types";
import { getDirDelta } from "./dir";
import { isHammerOccupiedAt } from "./hammers";
import { isDamagedFloor } from "./damaged-floor";

import type { LavaCreature } from "../types";

/** Frozen enemies occupy their tile until their freeze ends or they expire. */
function isFrozenObstacle(creature: LavaCreature, x: number, y: number): boolean {
  const enemyFreezeActive =
    (creature.kind === "runner" || creature.kind === "golem") &&
    (creature.thawingSecondsRemaining !== undefined ||
      creature.petrifiedBreakSecondsRemaining !== undefined);
  return (
    creature.alive &&
    ((creature.frozenSecondsRemaining ?? 0) > 0 || enemyFreezeActive) &&
    creature.tileX === x &&
    creature.tileY === y
  );
}

export function isWalkableForPlayer(
  x: number,
  y: number,
  grid: CellType[][],
  filledLava: boolean[][],
  mounds: Mound[],
  blocks: StoneBlock[],
  hammers: Hammer[] = [],
  creatures: LavaCreature[] = [],
  damagedFloor: DamagedFloor[] = [],
): boolean {
  if (x < 0 || x >= (grid[0]?.length ?? 0) || y < 0 || y >= grid.length) return false;
  const cell = grid[y][x];
  if (isDamagedFloor(damagedFloor, x, y)) return false;

  // Wall, Volcano, or unfilled Lava blocks Taber
  if (cell === "wall" || cell === "volcano" || cell === "spring") return false;
  if (cell === "lava" && !filledLava[y][x]) return false;
  // Mound blocks Taber
  if (mounds.some((m) => m.x === x && m.y === y)) return false;

  // StoneBlock blocks Taber from directly walking onto it (he pushes it instead)
  if (blocks.some((b) => b.tileX === x && b.tileY === y)) return false;
  if (creatures.some((creature) => isFrozenObstacle(creature, x, y))) return false;
  // Only the hammer's moving head and central handle block the player.
  if (hammers.some((hammer) => isHammerOccupiedAt(hammer, x, y))) return false;

  return true;
}

export function isWalkableForCreature(
  x: number,
  y: number,
  grid: CellType[][],
  filledLava: boolean[][],
  mounds: Mound[],
  blocks: StoneBlock[],
  hammers: Hammer[] = [],
  creatures: LavaCreature[] = [],
  prizes: PrizeCollectible[] = [],
  damagedFloor: DamagedFloor[] = [],
): boolean {
  if (x < 0 || x >= (grid[0]?.length ?? 0) || y < 0 || y >= grid.length) return false;
  const cell = grid[y][x];
  if (isDamagedFloor(damagedFloor, x, y)) return false;

  if (cell === "wall" || cell === "volcano" || cell === "spring") return false;
  if (cell === "lava" && !filledLava[y][x]) return false;
  if (cell === "rough") return false;
  if (mounds.some((m) => m.x === x && m.y === y)) return false;
  if (blocks.some((b) => b.tileX === x && b.tileY === y)) return false;
  if (creatures.some((creature) => isFrozenObstacle(creature, x, y))) return false;
  if (
    hammers.some((hammer) => Math.abs(hammer.centerX - x) <= 1 && Math.abs(hammer.centerY - y) <= 1)
  ) {
    return false;
  }
  if (prizes.some((prize) => !prize.collected && prize.x === x && prize.y === y)) return false;

  return true;
}

export function findDirectionToPlayer(
  creature: LavaCreature,
  player: Player,
  grid: CellType[][],
  filledLava: boolean[][],
  mounds: Mound[],
  blocks: StoneBlock[],
  creatures: LavaCreature[],
  hammers: Hammer[] = [],
): Direction | null {
  const gridCols = grid[0]?.length ?? 0;
  const startIndex = creature.tileY * gridCols + creature.tileX;
  const targetIndex = player.tileY * gridCols + player.tileX;
  if (startIndex === targetIndex) return null;
  const occupiedCells = new Set(
    creatures
      .filter((other) => other.alive && other.id !== creature.id)
      .map((other) => other.tileY * gridCols + other.tileX),
  );

  const queue = [startIndex];
  const visited = new Set(queue);
  const firstDirection = new Map<number, Direction>();
  const directions: Direction[] = ["up", "left", "right", "down"];

  for (let cursor = 0; cursor < queue.length; cursor++) {
    const index = queue[cursor];
    const x = index % gridCols;
    const y = Math.floor(index / gridCols);

    for (const direction of directions) {
      const { dx, dy } = getDirDelta(direction);
      const nextX = x + dx;
      const nextY = y + dy;
      if (!isWalkableForCreature(nextX, nextY, grid, filledLava, mounds, blocks, hammers)) {
        continue;
      }

      const nextIndex = nextY * gridCols + nextX;
      if (visited.has(nextIndex) || occupiedCells.has(nextIndex)) {
        continue;
      }

      visited.add(nextIndex);
      firstDirection.set(nextIndex, index === startIndex ? direction : firstDirection.get(index)!);
      if (nextIndex === targetIndex) return firstDirection.get(nextIndex)!;
      queue.push(nextIndex);
    }
  }

  return null;
}
