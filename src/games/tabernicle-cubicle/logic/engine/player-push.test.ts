import { describe, expect, it } from "vitest";
import { initLevel } from "./init-level";
import { stepGame } from "./step-game";
import {
  PLAYER_PUSH_ANIMATION_DURATION_SECONDS,
  PLAYER_PUSH_IMPACT_TIME_SECONDS,
} from "./constants";
import type { GameState } from "../types";

const idle = { direction: null, firePressed: false, clubPressed: false } as const;
const fire = { ...idle, firePressed: true };

/** Builds an isolated board with an adjacent stationary block. */
function blockScenario(): GameState {
  const state = initLevel(0);
  Object.assign(state.player, { x: 5, y: 5, tileX: 5, tileY: 5, dir: "right" });
  state.grid[5][6] = "empty";
  state.grid[5][7] = "empty";
  state.mounds = [];
  state.creatures = [];
  state.volcanoes = [];
  state.hammers = [];
  state.blocks = [
    { id: "block", x: 6, y: 5, tileX: 6, tileY: 5, sliding: false, slideDir: null, speed: 0 },
  ];
  return state;
}

/** Replaces the block with a hammer whose head is adjacent to Taber. */
function hammerScenario(): GameState {
  const state = blockScenario();
  state.blocks = [];
  state.hammers = [{ id: "hammer", centerX: 6, centerY: 6, rotation: 0 }];
  return state;
}

/** Replaces the block with a stationary petrified ball. */
function frozenBallScenario(): GameState {
  const state = blockScenario();
  state.blocks = [];
  state.creatures = [
    {
      id: "ball",
      kind: "ball",
      x: 6,
      y: 5,
      tileX: 6,
      tileY: 5,
      dir: "left",
      moveCooldown: 10,
      frozenSecondsRemaining: 25,
      alive: true,
    },
  ];
  return state;
}

describe("player push timing", () => {
  it("plays twice as fast while keeping impact on the fourth frame", () => {
    expect(PLAYER_PUSH_ANIMATION_DURATION_SECONDS).toBe(0.36);
    expect(PLAYER_PUSH_IMPACT_TIME_SECONDS).toBeCloseTo(0.135);
  });

  it.each(["block", "hammer"] as const)(
    "impacts a %s exactly on frame four and not again",
    (kind) => {
      let state = kind === "block" ? blockScenario() : hammerScenario();
      state = stepGame(state, 0.016, fire);
      expect(state.player.action).toBe("pushing");
      expect(state.flames).toHaveLength(0);
      state = stepGame(state, PLAYER_PUSH_IMPACT_TIME_SECONDS - 0.001, idle);
      expect(state.blocks[0]?.sliding ?? false).toBe(false);
      expect(state.hammers[0]?.rotationAnimation).toBeUndefined();
      state = stepGame(state, 0.001, idle);
      expect(state.player.push?.impactApplied).toBe(true);
      if (kind === "block") expect(state.blocks[0]?.slideDir).toBe("right");
      else expect(state.hammers[0]?.rotationAnimation?.elapsedSeconds).toBe(0);
      state = stepGame(state, 0.01, { ...fire, clubPressed: true, direction: "up" });
      expect(state.player.action).toBe("pushing");
      expect(state.player.dir).toBe("right");
      expect(state.player.moving).toBe(false);
      expect(state.mounds).toHaveLength(0);
      if (kind === "hammer")
        expect(state.hammers[0]?.rotationAnimation?.elapsedSeconds).toBeCloseTo(0.01);
    },
  );

  it("applies a skipped impact once and clears the action when the animation ends", () => {
    let state = stepGame(blockScenario(), 0, fire);
    state = stepGame(state, PLAYER_PUSH_ANIMATION_DURATION_SECONDS + 0.1, idle);
    expect(state.blocks[0]?.sliding).toBe(true);
    expect(state.player.action).toBe("idle");
    expect(state.player.push).toBeUndefined();
  });

  it("only moves a block for the portion of a step after impact", () => {
    const initial = blockScenario();
    initial.blocks[0].speed = 2;
    let state = stepGame(initial, 0, fire);
    state = stepGame(state, PLAYER_PUSH_IMPACT_TIME_SECONDS, idle);
    expect(state.blocks[0].x).toBe(6);
    state = stepGame(state, 0.02, idle);
    expect(state.blocks[0].x).toBeCloseTo(6.04);

    state = stepGame(initial, 0, fire);
    state = stepGame(state, PLAYER_PUSH_IMPACT_TIME_SECONDS + 0.02, idle);
    expect(state.blocks[0].x).toBeCloseTo(6.04);
  });

  it("cancels the pending impact when Taber is hit", () => {
    let state = stepGame(blockScenario(), 0, fire);
    state.player.action = "hit";
    state.player.actionTimer = 0.8;
    state = stepGame(state, PLAYER_PUSH_IMPACT_TIME_SECONDS + 0.01, idle);
    expect(state.blocks[0]?.sliding).toBe(false);
    expect(state.player.push).toBeUndefined();
  });

  it("cancels a pending impact when an enemy actually hits Taber", () => {
    let state = stepGame(blockScenario(), 0, fire);
    state.creatures = [
      {
        id: "enemy",
        kind: "ball",
        x: 5,
        y: 5,
        tileX: 5,
        tileY: 5,
        dir: "left",
        moveCooldown: 10,
        alive: true,
      },
    ];
    state = stepGame(state, 0.01, idle);
    expect(state.player.action).toBe("hit");
    state.creatures = [];
    state = stepGame(state, PLAYER_PUSH_IMPACT_TIME_SECONDS, idle);
    expect(state.blocks[0].sliding).toBe(false);
    expect(state.player.push).toBeUndefined();
  });

  it("pushes a frozen ball at impact, but not if it thaws or moves first", () => {
    let state = stepGame(frozenBallScenario(), 0, fire);
    state = stepGame(state, PLAYER_PUSH_IMPACT_TIME_SECONDS - 0.001, idle);
    expect(state.creatures[0].pushedDirection).toBeUndefined();
    state = stepGame(state, 0.001, idle);
    expect(state.creatures[0].pushedDirection).toBe("right");

    for (const change of ["thawed", "moved"] as const) {
      state = stepGame(frozenBallScenario(), 0, fire);
      if (change === "thawed") state.creatures[0].frozenSecondsRemaining = 0;
      else state.creatures[0].tileX = 7;
      state = stepGame(state, PLAYER_PUSH_IMPACT_TIME_SECONDS, idle);
      expect(state.creatures[0]?.pushedDirection).toBeUndefined();
    }
  });

  it.each(["removed", "moved", "replaced", "sliding"] as const)(
    "does not impact a block that was %s during the wind-up",
    (change) => {
      let state = stepGame(blockScenario(), 0, fire);
      if (change === "removed") state.blocks = [];
      if (change === "moved") state.blocks[0].tileX = 7;
      if (change === "replaced") state.blocks[0].id = "replacement";
      if (change === "sliding") state.blocks[0].sliding = true;
      state = stepGame(state, PLAYER_PUSH_IMPACT_TIME_SECONDS, idle);
      if (change !== "removed") expect(state.blocks[0]?.slideDir).toBeNull();
      else expect(state.blocks).toHaveLength(0);
      expect(state.player.push?.impactApplied).toBe(true);
    },
  );

  it("does not delay a target already launched by something else", () => {
    let state = stepGame(blockScenario(), 0, fire);
    Object.assign(state.blocks[0], { sliding: true, slideDir: "right", speed: 1 });
    state = stepGame(state, PLAYER_PUSH_IMPACT_TIME_SECONDS, idle);
    expect(state.blocks[0].x).toBeCloseTo(6 + PLAYER_PUSH_IMPACT_TIME_SECONDS);
  });

  it("does not rotate a hammer whose head moved or is already swinging", () => {
    for (const change of ["rotated", "swinging"] as const) {
      let state = stepGame(hammerScenario(), 0, fire);
      if (change === "rotated") state.hammers[0].rotation = 90;
      else
        state.hammers[0].rotationAnimation = {
          startRotation: 0,
          rotationDelta: 90,
          elapsedSeconds: 0,
          durationSeconds: 10,
        };
      state = stepGame(state, PLAYER_PUSH_IMPACT_TIME_SECONDS, idle);
      if (change === "rotated") expect(state.hammers[0].rotationAnimation).toBeUndefined();
      else expect(state.hammers[0].rotationAnimation?.durationSeconds).toBe(10);
    }
  });

  it("does not start a push while moving or advance it while paused", () => {
    const moving = blockScenario();
    moving.player.moving = true;
    expect(stepGame(moving, 0, fire).player.action).not.toBe("pushing");
    const paused = stepGame(blockScenario(), 0, fire);
    paused.status = "paused";
    expect(stepGame(paused, 1, idle)).toBe(paused);
    expect(paused.blocks[0].sliding).toBe(false);
  });

  it("prioritizes the push over a simultaneous club press and allows normal attacks afterward", () => {
    let state = stepGame(blockScenario(), 0, { ...fire, clubPressed: true });
    expect(state.player.action).toBe("pushing");
    expect(state.mounds).toHaveLength(0);
    state = stepGame(state, PLAYER_PUSH_ANIMATION_DURATION_SECONDS, idle);
    state = stepGame(state, 0, { ...idle, clubPressed: true });
    expect(state.player.action).toBe("smashing");
  });
});
