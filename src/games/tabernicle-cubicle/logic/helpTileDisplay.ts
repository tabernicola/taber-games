import type { LangSlug } from "@/platform/i18n";
import type { GameState, LevelDef } from "./types";

export const HELP_TILE_DISPLAY_DELAY_SECONDS = 0.5;
export const HELP_TILE_VISIBLE_SECONDS = 5;

export interface HelpTileDwell {
  key: string | null;
  elapsedSeconds: number;
}

/**
 * Advances the player's dwell timer and returns help after half a second still,
 * hiding it again after five seconds until the player leaves the tile.
 */
export function advanceHelpTileDisplay(
  state: GameState,
  levels: LevelDef[],
  dwell: HelpTileDwell,
  dt: number,
  canAccumulate: boolean,
  lang: LangSlug,
): string | undefined {
  const { player } = state;
  if (!canAccumulate || player.moving || player.action === "hit") {
    resetDwell(dwell);
    return undefined;
  }

  const key = `${state.levelIndex}:${player.tileX}:${player.tileY}`;
  const tile = levels[state.levelIndex]?.helpTiles?.find(
    (helpTile) => helpTile.x === player.tileX && helpTile.y === player.tileY,
  );
  if (!tile) {
    resetDwell(dwell);
    return undefined;
  }

  if (dwell.key !== key) {
    dwell.key = key;
    dwell.elapsedSeconds = 0;
  }
  dwell.elapsedSeconds += dt;
  if (dwell.elapsedSeconds < HELP_TILE_DISPLAY_DELAY_SECONDS) return undefined;
  if (dwell.elapsedSeconds >= HELP_TILE_DISPLAY_DELAY_SECONDS + HELP_TILE_VISIBLE_SECONDS) {
    return undefined;
  }

  const language = lang === "eus" ? "eu" : lang;
  return tile.text[language].trim() || tile.text.es.trim() || undefined;
}

/** Clears the current tile's dwell time. */
function resetDwell(dwell: HelpTileDwell): void {
  dwell.key = null;
  dwell.elapsedSeconds = 0;
}
