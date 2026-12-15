import type { DamagedFloor, GameState } from "../types";
import {
  BOMB_BLAST_DOWN,
  BOMB_BLAST_LEFT,
  BOMB_BLAST_RIGHT,
  BOMB_BLAST_UP,
  DAMAGED_FLOOR_DURATION_SECONDS,
} from "./constants";
import { isInBombBlast } from "./bomb-blast";

/** Returns whether a tile is still being reconstructed. */
export function isDamagedFloor(floor: DamagedFloor[], x: number, y: number): boolean {
  return floor.some((tile) => tile.x === x && tile.y === y);
}

/** Damages floor in the rounded blast area and restarts overlapping tiles' timers. */
export function damageFloorInBlast(state: GameState, x: number, y: number): void {
  for (
    let row = Math.max(0, y - BOMB_BLAST_UP);
    row <= Math.min(state.grid.length - 1, y + BOMB_BLAST_DOWN);
    row++
  ) {
    for (
      let col = Math.max(0, x - BOMB_BLAST_LEFT);
      col <= Math.min(state.grid[row].length - 1, x + BOMB_BLAST_RIGHT);
      col++
    ) {
      if (!isInBombBlast(x, y, col, row)) continue;
      const cell = state.grid[row][col];
      if (
        cell !== "empty" &&
        cell !== "rough" &&
        cell !== "help" &&
        !(cell === "lava" && state.filledLava[row][col])
      )
        continue;
      const existing = state.damagedFloor.find((tile) => tile.x === col && tile.y === row);
      if (existing) existing.timeRemaining = DAMAGED_FLOOR_DURATION_SECONDS;
      else
        state.damagedFloor.push({ x: col, y: row, timeRemaining: DAMAGED_FLOOR_DURATION_SECONDS });
    }
  }
}
