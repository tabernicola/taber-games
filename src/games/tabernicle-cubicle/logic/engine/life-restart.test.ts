import { describe, expect, it } from "vitest";
import { LEVELS } from "../levels";
import type { LevelDef } from "../types";
import { initLevel, restartLevelAfterLifeLost } from "./init-level";

/** Creates a small level with rings, prizes, and a lava cell. */
function createProgressLevel(): LevelDef {
  const terrainMap = [
    "########",
    "#......#",
    "#......#",
    "#..~...#",
    "#......#",
    "#......#",
    "#......#",
    "########",
  ];
  return {
    ...LEVELS[0]!,
    columns: 8,
    rows: 8,
    terrainMap,
    elementsMap: [
      "........",
      ".P......",
      "..Eab...",
      ".....E..",
      "........",
      "........",
      "........",
      "........",
    ],
    map: terrainMap,
  };
}

describe("restartLevelAfterLifeLost", () => {
  it("keeps collected rings, prizes, and newly filled lava tiles", () => {
    const level = createProgressLevel();
    const state = initLevel(0, 3, 250, [level]);
    state.player.lives = 2;
    state.eggs[0]!.collected = true;
    state.eggsCollected = 1;
    state.prizes[0]!.collected = true;
    state.filledLava[3]![3] = true;

    const restarted = restartLevelAfterLifeLost(state, [level]);

    expect(restarted.player.lives).toBe(2);
    expect(restarted.score).toBe(250);
    expect(restarted.eggs.map((egg) => egg.collected)).toEqual([true, false]);
    expect(restarted.eggsCollected).toBe(1);
    expect(restarted.prizes.map((prize) => prize.collected)).toEqual([true, false]);
    expect(restarted.filledLava[3]![3]).toBe(true);
    expect(restarted.filledLava[3]![2]).toBe(false);
    expect(restarted.status).toBe("playing");
  });
});
