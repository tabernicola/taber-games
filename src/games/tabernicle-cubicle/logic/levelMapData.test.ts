import { describe, expect, it } from "vitest";
import { getBridgePath, getNextMapNode, getPointAlongBridge } from "./levelMapData";

describe("levelMapData navigation", () => {
  it("starts at start and moves right to Training (0) or up to First World (1)", () => {
    expect(getNextMapNode("start", "right", 1)).toBe(0);
    expect(getNextMapNode("start", "up", 1)).toBe(1);
    expect(getNextMapNode("start", "left", 1)).toBe("start");
    expect(getNextMapNode("start", "down", 1)).toBe("start");
  });

  it("allows returning to start or advancing between groups", () => {
    expect(getNextMapNode(0, "left", 1)).toBe("start");
    expect(getNextMapNode(0, "up", 1)).toBe(1);
    expect(getNextMapNode(0, "right", 1)).toBe(1);
    expect(getNextMapNode(1, "down", 1)).toBe("start");
    expect(getNextMapNode(1, "left", 1)).toBe(0);
  });

  it("blocks moving to locked worlds beyond maxUnlockedGroup and allows them when unlocked", () => {
    expect(getNextMapNode(1, "right", 1)).toBe(1);
    expect(getNextMapNode(1, "right", 2)).toBe(2);
    expect(getNextMapNode(2, "right", 3)).toBe(3);
    expect(getNextMapNode(2, "left", 3)).toBe(1);
  });

  it("interpolates bridge path endpoints and direction cleanly", () => {
    const path = getBridgePath("start", 1, 1360, 560);
    const startPos = getPointAlongBridge(path, 0);
    const endPos = getPointAlongBridge(path, 1);

    expect(startPos.direction).toBe("up");
    expect(endPos.y).toBeLessThan(startPos.y);
  });
});
