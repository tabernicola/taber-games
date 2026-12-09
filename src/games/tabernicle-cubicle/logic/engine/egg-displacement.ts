import { GRID_COLS, type DinoEgg, type GameState } from "../types";
import { EGG_FLY_DURATION_SECONDS } from "./constants";

/** Returns whether a collectible ring is currently mid-flight. */
export function isEggFlying(egg: DinoEgg): boolean {
  return (
    egg.flyDurationSeconds !== undefined && (egg.flyElapsedSeconds ?? 0) < egg.flyDurationSeconds
  );
}

/** Launches a ring at target coordinates in a spinning arc back to the mover's previous tile. */
export function displaceEggAt(
  state: GameState,
  targetX: number,
  targetY: number,
  fromX: number,
  fromY: number,
): void {
  if (fromX === targetX && fromY === targetY) return;
  const gridCols = state.grid[0]?.length ?? GRID_COLS;
  const gridRows = state.grid.length;
  if (fromX < 0 || fromX >= gridCols || fromY < 0 || fromY >= gridRows) return;

  const egg = state.eggs.find(
    (candidate) =>
      !candidate.collected &&
      candidate.x === targetX &&
      candidate.y === targetY &&
      !isEggFlying(candidate),
  );
  if (!egg) return;

  egg.flyFromX = targetX;
  egg.flyFromY = targetY;
  egg.x = fromX;
  egg.y = fromY;
  egg.flyElapsedSeconds = 0;
  egg.flyDurationSeconds = EGG_FLY_DURATION_SECONDS;
}

/** Advances flying ring animations and clears flight metadata upon landing. */
export function advanceFlyingEggs(state: GameState, dt: number): void {
  for (const egg of state.eggs) {
    if (!isEggFlying(egg)) continue;
    egg.flyElapsedSeconds = (egg.flyElapsedSeconds ?? 0) + dt;
    if (egg.flyElapsedSeconds < egg.flyDurationSeconds!) continue;

    egg.flyFromX = undefined;
    egg.flyFromY = undefined;
    egg.flyElapsedSeconds = undefined;
    egg.flyDurationSeconds = undefined;
  }
}
