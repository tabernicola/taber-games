import { describe, expect, it } from "vitest";
import { initLevel } from "./engine";
import {
  createMeteorShower,
  getVisibleMeteors,
  hasPlayerMeteorHit,
  METEOR_IMPACT_INTERVAL_SECONDS,
} from "./meteorShower";
import { METEOR_EXPLOSION_DURATION_SECONDS } from "./meteorAnimation";

/** Creates a repeatable timeout shower using the first built-in board. */
function fixture(width = 1050, height = 700) {
  const state = initLevel(0, 3, 0);
  return { state, shower: createMeteorShower(state, width, height, () => 0.42) };
}

describe("timeout meteor shower", () => {
  it("adds 24 meteors on distinct cells besides the player meteor", () => {
    const { state, shower } = fixture();
    expect(shower.meteors).toHaveLength(25);
    const cells = shower.meteors.map((meteor) => `${meteor.targetX},${meteor.targetY}`);
    expect(new Set(cells).size).toBe(25);
    expect(shower.meteors[12]).toMatchObject({ targetX: state.player.x, targetY: state.player.y });
    shower.meteors.forEach((meteor) => {
      expect(meteor.targetX).toBeGreaterThanOrEqual(0);
      expect(meteor.targetX).toBeLessThan(state.grid[0]!.length);
      expect(meteor.targetY).toBeGreaterThanOrEqual(0);
      expect(meteor.targetY).toBeLessThan(state.grid.length);
    });
  });

  it("spaces all 25 impacts even when their flight distances differ", () => {
    for (const [width, height] of [
      [1050, 700],
      [360, 240],
      [2000, 350],
    ]) {
      const { shower } = fixture(width, height);
      shower.meteors.forEach((meteor, index) => {
        expect(meteor.startSeconds).toBeGreaterThanOrEqual(0);
        expect(meteor.startSeconds + meteor.fallDurationSeconds).toBeCloseTo(meteor.impactSeconds);
        if (index > 0) {
          expect(meteor.impactSeconds - shower.meteors[index - 1]!.impactSeconds).toBeCloseTo(
            METEOR_IMPACT_INTERVAL_SECONDS,
          );
        }
      });
      expect(new Set(shower.meteors.map((meteor) => meteor.startSeconds)).size).toBeGreaterThan(1);
    }
  });

  it("hits the player exactly on impact 13 and not during the first twelve", () => {
    const { shower } = fixture();
    shower.elapsedSeconds = shower.playerImpactSeconds - 0.001;
    expect(hasPlayerMeteorHit(shower)).toBe(false);
    expect(
      shower.meteors.filter((meteor) => meteor.impactSeconds <= shower.elapsedSeconds),
    ).toHaveLength(12);
    shower.elapsedSeconds = shower.playerImpactSeconds;
    expect(hasPlayerMeteorHit(shower)).toBe(true);
    expect(
      shower.meteors.filter((meteor) => meteor.impactSeconds <= shower.elapsedSeconds),
    ).toHaveLength(13);
  });

  it("keeps the final meteor visible through its explosion and then ends", () => {
    const { shower } = fixture();
    const last = shower.meteors[24]!;
    expect(shower.durationSeconds).toBeCloseTo(
      last.impactSeconds + METEOR_EXPLOSION_DURATION_SECONDS,
    );
    shower.elapsedSeconds = shower.durationSeconds - 0.001;
    expect(getVisibleMeteors(shower)).toHaveLength(1);
    expect(getVisibleMeteors(shower)[0]).toMatchObject({
      targetX: last.targetX,
      targetY: last.targetY,
    });
    shower.elapsedSeconds = shower.durationSeconds + 0.001;
    expect(getVisibleMeteors(shower)).toEqual([]);
  });

  it("supports a minimum 5 by 5 board without repeating a target", () => {
    const state = initLevel(0, 3, 0);
    state.grid = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => "empty"));
    state.player.x = state.player.tileX = 2;
    state.player.y = state.player.tileY = 2;
    const shower = createMeteorShower(state, 250, 250, () => 0.42);
    expect(shower.meteors).toHaveLength(25);
    expect(
      new Set(shower.meteors.map((meteor) => `${meteor.targetX},${meteor.targetY}`)).size,
    ).toBe(25);
  });
});
