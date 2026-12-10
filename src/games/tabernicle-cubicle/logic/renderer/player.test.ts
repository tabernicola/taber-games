import { describe, expect, it } from "vitest";
import { getPlayerDeathFrameCol } from "./player";

describe("getPlayerDeathFrameCol", () => {
  it("maps the hit animation duration across all ten frames", () => {
    expect(getPlayerDeathFrameCol(0.8)).toBe(0);
    expect(getPlayerDeathFrameCol(0.72)).toBe(1);
    expect(getPlayerDeathFrameCol(0.08)).toBe(9);
    expect(getPlayerDeathFrameCol(0)).toBe(9);
  });

  it("clamps action timers outside the animation duration", () => {
    expect(getPlayerDeathFrameCol(1)).toBe(0);
    expect(getPlayerDeathFrameCol(-1)).toBe(9);
  });
});
