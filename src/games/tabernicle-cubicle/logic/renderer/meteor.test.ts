import { describe, expect, it } from "vitest";
import { getMeteorPath, getMeteorPosition } from "../meteorAnimation";

describe("meteor path position", () => {
  it("travels from a screen corner to the player's tile center", () => {
    const path = getMeteorPath(90, 195, 800, 600);

    expect(getMeteorPosition(path, 0)).toEqual({ x: 800, y: 600 });
    expect(getMeteorPosition(path, 1)).toEqual({ x: 90, y: 195 });
  });

  it("clamps animation progress to both path endpoints", () => {
    const path = getMeteorPath(4, 4, 10, 10);

    expect(getMeteorPosition(path, -1)).toEqual({ x: 10, y: 10 });
    expect(getMeteorPosition(path, 2)).toEqual({ x: 4, y: 4 });
  });
});
