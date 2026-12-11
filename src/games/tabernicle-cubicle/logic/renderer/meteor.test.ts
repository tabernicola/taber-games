import { describe, expect, it } from "vitest";
import { getMeteorPosition } from "./meteor";

describe("getMeteorPosition", () => {
  it("falls from above the player to their tile center", () => {
    expect(getMeteorPosition(4, 6, 20, 30, 0)).toEqual({ x: 90, y: 90 });
    expect(getMeteorPosition(4, 6, 20, 30, 1)).toEqual({ x: 90, y: 195 });
  });

  it("clamps animation progress to the fall endpoints", () => {
    expect(getMeteorPosition(0, 0, 10, 10, -1)).toEqual({ x: 5, y: -30 });
    expect(getMeteorPosition(0, 0, 10, 10, 2)).toEqual({ x: 5, y: 5 });
  });
});
