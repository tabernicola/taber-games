import { describe, expect, it } from "vitest";
import { getFrozenBallFrameIndex } from "./blocks";

describe("getFrozenBallFrameIndex", () => {
  it("uses sprite positions 4 through 7 during the frozen lifetime", () => {
    expect(getFrozenBallFrameIndex(25)).toBe(3);
    expect(getFrozenBallFrameIndex(18.75)).toBe(4);
    expect(getFrozenBallFrameIndex(12.5)).toBe(5);
    expect(getFrozenBallFrameIndex(6.25)).toBe(6);
    expect(getFrozenBallFrameIndex(0.1)).toBe(6);
    expect(getFrozenBallFrameIndex(0)).toBe(6);
  });

  it("clamps remaining time without selecting the disappearance frame", () => {
    expect(getFrozenBallFrameIndex(30)).toBe(3);
    expect(getFrozenBallFrameIndex(-1)).toBe(6);
  });
});
