import { describe, expect, it } from "vitest";
import { initLevel } from "./engine/init-level";
import { LEVELS } from "./levels";
import {
  advanceHelpTileDisplay,
  HELP_TILE_DISPLAY_DELAY_SECONDS,
  type HelpTileDwell,
} from "./helpTileDisplay";

function createHelpState() {
  const level = {
    ...LEVELS[0]!,
    helpTiles: [{ x: 2, y: 2, text: { es: "Ayuda", en: "Help", eu: "Laguntza" } }],
  };
  const state = initLevel(0, 3, 0, [level]);
  state.player.tileX = 2;
  state.player.tileY = 2;
  state.player.x = 2;
  state.player.y = 2;
  const dwell: HelpTileDwell = { key: null, elapsedSeconds: 0 };
  return { state, level, dwell };
}

describe("help tile display timing", () => {
  it("shows localized help after the player stands still for half a second", () => {
    const { state, level, dwell } = createHelpState();

    expect(advanceHelpTileDisplay(state, [level], dwell, 0.25, true, "en")).toBeUndefined();
    expect(
      advanceHelpTileDisplay(
        state,
        [level],
        dwell,
        HELP_TILE_DISPLAY_DELAY_SECONDS - 0.25,
        true,
        "en",
      ),
    ).toBe("Help");
  });

  it("hides immediately on movement and restarts the delay after stopping", () => {
    const { state, level, dwell } = createHelpState();
    advanceHelpTileDisplay(state, [level], dwell, 0.5, true, "es");

    state.player.moving = true;
    expect(advanceHelpTileDisplay(state, [level], dwell, 0.02, true, "es")).toBeUndefined();
    state.player.moving = false;

    expect(advanceHelpTileDisplay(state, [level], dwell, 0.49, true, "es")).toBeUndefined();
    expect(advanceHelpTileDisplay(state, [level], dwell, 0.01, true, "es")).toBe("Ayuda");
  });
});
