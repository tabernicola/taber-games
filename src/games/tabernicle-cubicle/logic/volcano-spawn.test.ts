import { describe, expect, it } from "vitest";
import { initLevel } from "./engine";
import { VOLCANO_OPEN_DURATION_SECONDS } from "./engine/constants";
import { updateVolcanoes } from "./engine/volcano-spawn";
import { getVolcanoFrameIndex } from "./renderer/volcanoes";
import type { GameState } from "./types";

/** Builds a state with a single due ball volcano at (3, 2) facing down. */
function createVolcanoState(): GameState {
  const state = initLevel(0);
  state.creatures = [];
  state.creatureLimits = { ball: 1, runner: 0, bomb: 0, golem: 0 };
  state.volcanoes = [{ x: 3, y: 2, direction: "down", cooldown: 5, timer: 0 }];
  return state;
}

describe("volcano spawn animation", () => {
  it("opens first, then spawns the creature on the volcano tile and closes", () => {
    const state = createVolcanoState();
    updateVolcanoes(state, 0.01, 21, 14);
    expect(state.volcanoes[0]?.spawn?.phase).toBe("opening");
    expect(state.creatures).toHaveLength(0);

    updateVolcanoes(state, VOLCANO_OPEN_DURATION_SECONDS, 21, 14);
    const creature = state.creatures[0]!;
    expect(state.volcanoes[0]?.spawn?.phase).toBe("closing");
    expect([creature.x, creature.y]).toEqual([3, 2]);
    expect([creature.tileX, creature.tileY]).toEqual([3, 3]);

    updateVolcanoes(state, VOLCANO_OPEN_DURATION_SECONDS, 21, 14);
    expect(state.volcanoes[0]?.spawn).toBeUndefined();
  });

  it("does not spawn a second creature while the animation is running", () => {
    const state = createVolcanoState();
    state.creatureLimits.ball = 5;
    state.volcanoes[0]!.cooldown = 0.01;
    updateVolcanoes(state, 0.01, 21, 14);
    updateVolcanoes(state, VOLCANO_OPEN_DURATION_SECONDS, 21, 14);
    expect(state.creatures).toHaveLength(1);
  });
});

describe("volcano frames", () => {
  it("plays the sprite forwards while opening and backwards while closing", () => {
    const frame = (phase: "opening" | "closing", elapsedSeconds: number) =>
      getVolcanoFrameIndex({
        phase,
        kind: "ball",
        elapsedSeconds,
        exitX: 0,
        exitY: 0,
        direction: "down",
      });
    expect(getVolcanoFrameIndex(undefined)).toBe(0);
    expect(frame("opening", 0)).toBe(0);
    expect(frame("opening", VOLCANO_OPEN_DURATION_SECONDS * 0.99)).toBe(7);
    expect(frame("closing", 0)).toBe(7);
    expect(frame("closing", VOLCANO_OPEN_DURATION_SECONDS * 0.99)).toBe(0);
  });
});

describe("volcano enemy selection", () => {
  it("does not spawn anything once every limit is met", () => {
    const state = createVolcanoState();
    state.creatureLimits = { ball: 0, runner: 0, bomb: 0, golem: 0 };
    updateVolcanoes(state, 0.01, 21, 14);
    expect(state.volcanoes[0]?.spawn).toBeUndefined();
  });

  it("spawns the kind that is most missing", () => {
    const state = createVolcanoState();
    state.creatureLimits = { ball: 1, runner: 3, bomb: 0, golem: 0 };
    updateVolcanoes(state, 0.01, 21, 14);
    expect(state.volcanoes[0]?.spawn?.kind).toBe("runner");
    updateVolcanoes(state, VOLCANO_OPEN_DURATION_SECONDS, 21, 14);
    expect(state.creatures[0]?.kind).toBe("runner");
  });

  it("spawns a golem when the level still needs one", () => {
    const state = createVolcanoState();
    state.creatureLimits = { ball: 0, runner: 0, bomb: 0, golem: 1 };
    updateVolcanoes(state, 0.01, 21, 14);
    expect(state.volcanoes[0]?.spawn?.kind).toBe("golem");
    updateVolcanoes(state, VOLCANO_OPEN_DURATION_SECONDS, 21, 14);
    expect(state.creatures[0]?.kind).toBe("golem");
  });

  it("does not let a standard volcano generate bombs", () => {
    const state = createVolcanoState();
    state.creatureLimits = { ball: 0, runner: 0, bomb: 1, golem: 0 };

    updateVolcanoes(state, 0.01, 21, 14);

    expect(state.volcanoes[0]?.spawn).toBeUndefined();
    expect(state.creatures).toHaveLength(0);
  });

  it("reserves bomb generation for bomb-specific volcanoes", () => {
    const state = createVolcanoState();
    state.creatureLimits = { ball: 1, runner: 0, bomb: 1, golem: 0 };
    state.volcanoes[0]!.spawnType = "bomb";

    updateVolcanoes(state, 0.01, 21, 14);
    expect(state.volcanoes[0]?.spawn?.kind).toBe("bomb");

    updateVolcanoes(state, VOLCANO_OPEN_DURATION_SECONDS, 21, 14);
    expect(state.creatures[0]?.kind).toBe("bomb");
  });
});
