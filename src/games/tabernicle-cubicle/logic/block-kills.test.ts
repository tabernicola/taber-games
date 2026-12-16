import { describe, expect, it } from "vitest";
import { initLevel, stepGame } from "./engine";
import type { GameState } from "./types";

const idle = { direction: null, firePressed: false, clubPressed: false } as const;

/** Runs the simulation for a fixed number of 60 FPS frames. */
function run(state: GameState, frames: number): GameState {
  let next = state;
  for (let frame = 0; frame < frames; frame++) next = stepGame(next, 1 / 60, idle);
  return next;
}

/** Builds a state where a block bounces off the level-10 spring toward x = 12. */
function springBounceState(): GameState {
  const state = initLevel(10);
  state.creatures = [];
  state.volcanoes = [];
  state.blocks = [
    { id: "b", x: 7, y: 3, tileX: 7, tileY: 3, sliding: true, slideDir: "left", speed: 13 },
  ];
  state.player.x = state.player.tileX = 12;
  state.player.y = state.player.tileY = 3;
  return state;
}

describe("launched blocks", () => {
  it("hurt the player after a spring bounce", () => {
    const state = run(springBounceState(), 300);
    expect(state.player.lives).toBe(2);
  });

  it("kill a creature after a spring bounce", () => {
    const base = springBounceState();
    const template = initLevel(0).creatures[0];
    expect(template).toBeDefined();
    base.player.x = base.player.tileX = 1;
    base.player.y = base.player.tileY = 1;
    base.creatures = [{ ...template!, id: "c", x: 12, y: 3, tileX: 12, tileY: 3, alive: true }];
    expect(run(base, 300).creatures).toHaveLength(0);
  });

  it("hurt the player when a pushed frozen ball bounces back", () => {
    const state = springBounceState();
    const template = initLevel(0).creatures[0]!;
    state.blocks = [];
    state.creatures = [
      {
        ...template,
        id: "frozen",
        x: 7,
        y: 3,
        tileX: 7,
        tileY: 3,
        alive: true,
        frozenSecondsRemaining: 30,
        pushedDirection: "left",
      },
    ];
    expect(run(state, 300).player.lives).toBe(2);
  });
});
