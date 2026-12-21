import type { GameState } from "./types";
import { LEVELS } from "./levels";
import { getDirDelta } from "./engine/dir";
import { initLevel, restartLevelAfterLifeLost } from "./engine/init-level";
import {
  isWalkableForPlayer,
  isWalkableForCreature,
  findDirectionToPlayer,
} from "./engine/collision";
import {
  findHammerAt,
  findHammerAtCell,
  findHammerImpactAt,
  findSpringAt,
  getHammerHeadPosition,
  getHammerImpactRotation,
  isHammerOccupiedAt,
  rotateDirCW,
} from "./engine/hammers";
import { stepGame } from "./engine/step-game";

export type { InputState } from "./engine/dir";
export { getDirDelta };
export { initLevel };
export { restartLevelAfterLifeLost };
export { isWalkableForPlayer };
export { isWalkableForCreature };
export { findDirectionToPlayer };
export { findHammerAt };
export { findHammerAtCell };
export { findHammerImpactAt };
export { findSpringAt };
export { getHammerHeadPosition };
export { getHammerImpactRotation };
export { isHammerOccupiedAt };
export { rotateDirCW };
export { stepGame };

export const DIRECTION_HOLD_TO_MOVE_SECONDS = 0.08;
export const CREATURE_MOVE_INTERVAL_SECONDS = 0.9;
export const PETRIFIED_ROCK_LIFETIME_SECONDS = 25;
export const PETRIFIED_SMOKE_DURATION_SECONDS = 0.7;
export const HAMMER_SWING_DURATION_SECONDS = 0.42;
export const TIME_BONUS_SECONDS_PER_TICK = 5;
export const TIME_BONUS_TICK_INTERVAL_SECONDS = 0.1;
export const TIME_BONUS_POINTS_PER_SECOND = 100;

export function applyTimeBonusTick(state: GameState): GameState {
  if (state.status !== "level_won") return state;

  const remainingSeconds = Math.max(0, state.levelTimeLimitSeconds - state.levelTimeSeconds);
  const convertedSeconds = Math.min(TIME_BONUS_SECONDS_PER_TICK, remainingSeconds);
  if (convertedSeconds === 0) return state;

  return {
    ...state,
    levelTimeSeconds: Math.min(
      state.levelTimeLimitSeconds,
      state.levelTimeSeconds + convertedSeconds,
    ),
    score: state.score + Math.round(convertedSeconds * TIME_BONUS_POINTS_PER_SECOND),
  };
}
