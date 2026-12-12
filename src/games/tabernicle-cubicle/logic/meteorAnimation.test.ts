import { describe, expect, it } from "vitest";
import {
  getMeteorAnimationFrame,
  getMeteorFallDurationSeconds,
  getMeteorPath,
  METEOR_EXPLOSION_DURATION_SECONDS,
} from "./meteorAnimation";

describe("meteor sprite animation", () => {
  it("uses the farthest screen corner as the entry point", () => {
    const path = getMeteorPath(80, 60, 800, 600);

    expect(path).toEqual({ startX: 800, startY: 600, targetX: 80, targetY: 60 });
  });

  it("adapts fall time to path length while keeping explosion duration fixed", () => {
    const shortFall = getMeteorFallDurationSeconds({
      startX: 0,
      startY: 0,
      targetX: 100,
      targetY: 100,
    });
    const longFall = getMeteorFallDurationSeconds({
      startX: 0,
      startY: 0,
      targetX: 800,
      targetY: 600,
    });

    expect(longFall).toBeGreaterThan(shortFall);
    expect(METEOR_EXPLOSION_DURATION_SECONDS).toBe(0.6);
  });

  it("uses the first three frames for flight and the remaining five for explosion", () => {
    expect(getMeteorAnimationFrame(0.2, 1).frame).toBe(0);
    expect(getMeteorAnimationFrame(0.5, 1).frame).toBe(1);
    expect(getMeteorAnimationFrame(0.9, 1).frame).toBe(2);
    expect(getMeteorAnimationFrame(1, 1).frame).toBe(3);
    expect(getMeteorAnimationFrame(1.59, 1).frame).toBe(7);
  });
});
