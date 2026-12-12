import {
  getMeteorFallDurationSeconds,
  getMeteorPath,
  METEOR_EXPLOSION_DURATION_SECONDS,
} from "./meteorAnimation";
import type { GameState } from "./types";

export const METEOR_COUNT = 25;
export const PLAYER_METEOR_INDEX = 12;
export const METEOR_IMPACT_INTERVAL_SECONDS = 0.25;

export interface ScheduledMeteor {
  targetX: number;
  targetY: number;
  fallDurationSeconds: number;
  startSeconds: number;
  impactSeconds: number;
}

export interface MeteorShower {
  elapsedSeconds: number;
  durationSeconds: number;
  playerImpactSeconds: number;
  meteors: ScheduledMeteor[];
}

export interface VisibleMeteor {
  targetX: number;
  targetY: number;
  elapsedSeconds: number;
  fallDurationSeconds: number;
}

/** Chooses distinct board cells, excluding the player's occupied cell. */
function selectOtherCells(state: GameState, random: () => number) {
  const cells = state.grid.flatMap((row, y) =>
    row.flatMap((_, x) => (x === state.player.tileX && y === state.player.tileY ? [] : [{ x, y }])),
  );
  for (let index = cells.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    const current = cells[index];
    const replacement = cells[other];
    if (current && replacement) {
      cells[index] = replacement;
      cells[other] = current;
    }
  }
  return cells.slice(0, METEOR_COUNT - 1);
}

/** Schedules impacts, not just launches, so varying flight lengths preserve their order. */
export function createMeteorShower(
  state: GameState,
  width: number,
  height: number,
  random: () => number = Math.random,
): MeteorShower {
  const targets = selectOtherCells(state, random);
  targets.splice(PLAYER_METEOR_INDEX, 0, { x: state.player.x, y: state.player.y });
  const cellW = width / (state.grid[0]?.length ?? 1);
  const cellH = height / state.grid.length;
  const flights = targets.map(({ x, y }) => ({
    targetX: x,
    targetY: y,
    fallDurationSeconds: getMeteorFallDurationSeconds(
      getMeteorPath((x + 0.5) * cellW, (y + 0.5) * cellH, width, height),
    ),
  }));
  const firstImpact = Math.max(...flights.map((flight) => flight.fallDurationSeconds));
  const meteors = flights.map((flight, index) => {
    const impactSeconds = firstImpact + index * METEOR_IMPACT_INTERVAL_SECONDS;
    return { ...flight, impactSeconds, startSeconds: impactSeconds - flight.fallDurationSeconds };
  });
  return {
    elapsedSeconds: 0,
    meteors,
    playerImpactSeconds: firstImpact + PLAYER_METEOR_INDEX * METEOR_IMPACT_INTERVAL_SECONDS,
    durationSeconds:
      firstImpact +
      (meteors.length - 1) * METEOR_IMPACT_INTERVAL_SECONDS +
      METEOR_EXPLOSION_DURATION_SECONDS,
  };
}

/** Returns only launched meteors whose explosions have not finished, including during pause. */
export function getVisibleMeteors(shower: MeteorShower): VisibleMeteor[] {
  return shower.meteors.flatMap((meteor) => {
    const elapsedSeconds = shower.elapsedSeconds - meteor.startSeconds;
    if (
      elapsedSeconds < 0 ||
      elapsedSeconds >= meteor.fallDurationSeconds + METEOR_EXPLOSION_DURATION_SECONDS
    )
      return [];
    return [{ ...meteor, elapsedSeconds }];
  });
}

/** The player's hit starts exactly at the thirteenth impact, never at an earlier launch. */
export function hasPlayerMeteorHit(shower: MeteorShower): boolean {
  return shower.elapsedSeconds >= shower.playerImpactSeconds;
}
