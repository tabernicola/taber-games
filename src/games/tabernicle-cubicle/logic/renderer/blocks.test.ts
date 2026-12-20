import { describe, expect, it } from "vitest";
import {
  getFrozenBallFrameIndex,
  getPetrifiedBreakFrameIndex,
  getPetrifiedFrameIndex,
  getPetrifiedThawFrameIndex,
} from "./blocks";
import { ENEMY_FREEZE_ANIMATION_DURATION_SECONDS } from "../engine/constants";

describe("getFrozenBallFrameIndex", () => {
  it("uses sprite positions 4 through 7 during the frozen lifetime", () => {
    expect(getFrozenBallFrameIndex(25)).toBe(3);
    expect(getFrozenBallFrameIndex(18.75)).toBe(4);
    expect(getFrozenBallFrameIndex(12.5)).toBe(5);
    expect(getFrozenBallFrameIndex(6.25)).toBe(6);
    expect(getFrozenBallFrameIndex(0.1)).toBe(6);
    expect(getFrozenBallFrameIndex(0)).toBe(6);
  });

  describe("enemy petrification animation frames", () => {
    it("uses the first four frames for freezing and reverses them during thaw", () => {
      const duration = ENEMY_FREEZE_ANIMATION_DURATION_SECONDS;
      expect(getPetrifiedFrameIndex(0)).toBe(0);
      expect(getPetrifiedFrameIndex(duration / 4)).toBe(1);
      expect(getPetrifiedFrameIndex(duration / 2)).toBe(2);
      expect(getPetrifiedFrameIndex(duration)).toBe(3);
      expect(getPetrifiedThawFrameIndex(25)).toBe(3);
      expect(getPetrifiedThawFrameIndex(20)).toBe(3);
      expect(getPetrifiedThawFrameIndex(15)).toBe(2);
      expect(getPetrifiedThawFrameIndex(10)).toBe(1);
      expect(getPetrifiedThawFrameIndex(5)).toBe(0);
      expect(getPetrifiedThawFrameIndex(0)).toBe(0);
    });

    it("uses the last four frames while a statue is being broken", () => {
      expect(getPetrifiedBreakFrameIndex(0)).toBe(4);
      expect(getPetrifiedBreakFrameIndex(0.25)).toBe(5);
      expect(getPetrifiedBreakFrameIndex(0.5)).toBe(6);
      expect(getPetrifiedBreakFrameIndex(0.75)).toBe(7);
      expect(getPetrifiedBreakFrameIndex(1)).toBe(7);
    });
  });

  it("clamps remaining time without selecting the disappearance frame", () => {
    expect(getFrozenBallFrameIndex(30)).toBe(3);
    expect(getFrozenBallFrameIndex(-1)).toBe(6);
  });
});
