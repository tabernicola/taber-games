import type { GameState } from "../types";
import { GRID_COLS } from "../types";
import type { InputState } from "./dir";
import {
  advancePlayerMovement,
  advancePlayerTimers,
  advancePlayerPush,
  collectEggAtPlayer,
  collectPrizesAtPlayer,
  handleClubSmash,
  handlePlayerActions,
} from "./player-actions";
import { updateBlocks, updateHammerSwings } from "./block-simulation";
import { advanceFrozenBalls, updateCreatures, updateFlames } from "./creature-simulation";
import { updateVolcanoes } from "./volcano-spawn";
import { advanceFlyingEggs } from "./egg-displacement";

export {
  advancePlayerTimers,
  advancePlayerMovement,
  collectPrizesAtPlayer,
  handleClubSmash,
  handlePlayerActions,
  handlePlayerHitHammer,
  handlePlayerPushBlock,
  handlePlayerShootFlame,
} from "./player-actions";
export { updateBlocks } from "./block-simulation";
export { advanceFrozenBalls } from "./creature-simulation";
export { updateCreatures, updateFlames } from "./creature-simulation";
export { updateVolcanoes } from "./volcano-spawn";

/**
 * Advances the game by one frame, returning the original state when it is not playing.
 */
export function stepGame(
  state: GameState,
  dt: number,
  input: InputState,
  continueAfterTimeLimit = false,
): GameState {
  if (state.status !== "playing") return state;

  const gridCols = state.grid[0]?.length ?? GRID_COLS;
  const gridRows = state.grid.length;
  const nextState = cloneGameState(state, dt);
  if (!continueAfterTimeLimit && nextState.levelTimeSeconds >= state.levelTimeLimitSeconds) {
    nextState.status = "game_over";
    return nextState;
  }

  advanceWorld(nextState, dt, input, gridCols, gridRows);
  return nextState;
}

/**
 * Clones the mutable frame state and advances its clock and transient effects.
 */
function cloneGameState(state: GameState, dt: number): GameState {
  return {
    ...state,
    levelTimeSeconds: Math.min(state.levelTimeSeconds + dt, state.levelTimeLimitSeconds),
    player: { ...state.player },
    mounds: [...state.mounds],
    blocks: state.blocks.map((block) => ({ ...block })),
    flames: state.flames.map((flame) => ({ ...flame })),
    blockBreakEffects: advanceEffects(state.blockBreakEffects, dt),
    petrifiedSmokeEffects: advanceEffects(state.petrifiedSmokeEffects, dt),
    creatures: state.creatures.map((creature) => ({ ...creature })),
    volcanoes: state.volcanoes.map((volcano) => ({ ...volcano })),
    hammers: state.hammers.map((hammer) => ({
      ...hammer,
      rotationAnimation: hammer.rotationAnimation ? { ...hammer.rotationAnimation } : undefined,
    })),
    springs: state.springs.map((spring) => ({ ...spring })),
    eggs: state.eggs.map((egg) => ({ ...egg })),
    prizes: state.prizes.map((prize) => ({ ...prize })),
    prizeScoreEffects: advanceEffects(state.prizeScoreEffects, dt),
    grid: state.grid,
    filledLava: state.filledLava.map((row) => [...row]),
    damagedFloor: advanceEffects(state.damagedFloor, dt).filter(
      (tile) => tile.timeRemaining > 1e-9,
    ),
  };
}

/**
 * Reduces each transient effect's lifetime and removes expired effects.
 */
function advanceEffects<T extends { timeRemaining: number }>(effects: T[], dt: number): T[] {
  return effects
    .map((effect) => ({ ...effect, timeRemaining: effect.timeRemaining - dt }))
    .filter((effect) => effect.timeRemaining > 0);
}

/**
 * Runs player input and each world simulation in the established frame order.
 */
function advanceWorld(
  state: GameState,
  dt: number,
  input: InputState,
  gridCols: number,
  gridRows: number,
): void {
  updateHammerSwings(state, dt);
  advanceFrozenBalls(state, dt);
  const newlyPushedBlock = advancePlayerPush(state, dt, gridCols, gridRows);
  advancePlayerTimers(state.player, dt);
  handlePlayerActions(state, input, state.player, gridCols, gridRows);
  handleClubSmash(state, input, state.player, gridCols, gridRows);
  advancePlayerMovement(state, input, state.player, dt);
  updateFlames(state, dt, gridCols, gridRows);
  updateBlocks(state, dt, gridCols, gridRows, newlyPushedBlock);
  updateVolcanoes(state, dt, gridCols, gridRows);
  updateCreatures(state, dt, gridCols, gridRows);
  advanceFlyingEggs(state, dt);
  if (!state.player.moving) {
    collectEggAtPlayer(state, state.player);
    collectPrizesAtPlayer(state, state.player);
  }
}
