import type { GameState } from "../types";
import { getPrizeDefinition } from "../prizes";

const PRIZE_SCORE_EFFECT_DURATION_SECONDS = 1.1;

/** Collects a prize on a tile, awards its multiplied score, and creates a popup. */
export function collectPrizeAt(state: GameState, x: number, y: number, multiplier: 1 | 2): boolean {
  const prize = state.prizes.find(
    (candidate) => !candidate.collected && candidate.x === x && candidate.y === y,
  );
  if (!prize) return false;

  const definition = getPrizeDefinition(prize.marker);
  if (!definition) return false;

  const score = definition.score * multiplier;
  prize.collected = true;
  state.score += score;
  state.prizeScoreEffects.push({
    x: prize.x,
    y: prize.y,
    text: multiplier === 2 ? `2 x ${definition.score}` : `${definition.score}`,
    timeRemaining: PRIZE_SCORE_EFFECT_DURATION_SECONDS,
    duration: PRIZE_SCORE_EFFECT_DURATION_SECONDS,
  });
  return true;
}
