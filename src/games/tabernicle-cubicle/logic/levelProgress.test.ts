import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getGroupRange,
  getLevelAdvance,
  getLevelGroup,
  getLevelLabel,
  isGroupCompleted,
  readCompletedLevels,
  saveCompletedLevels,
} from "./levelProgress";

/** Provides isolated browser storage for progress migration tests. */
function mockStorage(initial: Record<string, string> = {}): Map<string, string> {
  const data = new Map(Object.entries(initial));
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  });
  return data;
}

afterEach(() => vi.unstubAllGlobals());

describe("island levels", () => {
  it.each([
    [0, "1-1"],
    [4, "1-5"],
    [5, "2-1"],
    [9, "2-5"],
    [10, "2-6"],
  ])("formats level %i as %s", (index, label) => expect(getLevelLabel(index)).toBe(label));

  it("uses the same boundaries for direct access and island selection", () => {
    expect(getLevelGroup(4)).toBe("tutorial");
    expect(getLevelGroup(5)).toBe("world");
    expect(getGroupRange("tutorial", 10)).toEqual({ start: 0, end: 5 });
    expect(getGroupRange("world", 10)).toEqual({ start: 5, end: 10 });
    expect(getGroupRange("tutorial", 3)).toEqual({ start: 0, end: 3 });
  });

  it("advances inside an island and returns to the map after each island", () => {
    expect(getLevelAdvance(3, 10, 5)).toBe("next");
    expect(getLevelAdvance(4, 10, 5)).toBe("map");
    expect(getLevelAdvance(8, 10, 10)).toBe("next");
    expect(getLevelAdvance(9, 10, 10)).toBe("map");
    expect(getLevelAdvance(9, 10)).toBe("game_completed");
  });

  it("only completes a nonempty island when every level has been won", () => {
    expect(isGroupCompleted([0, 1, 2, 3], { start: 0, end: 5 })).toBe(false);
    expect(isGroupCompleted([0, 1, 2, 3, 4], { start: 0, end: 5 })).toBe(true);
    expect(isGroupCompleted([5, 6, 7, 8, 9], { start: 0, end: 5 })).toBe(false);
    expect(isGroupCompleted([], { start: 5, end: 5 })).toBe(false);
  });
});

describe("persistent progress", () => {
  it("migrates the old highest unlocked level without marking the next level complete", () => {
    mockStorage({ tabernicle_max_level: "5" });
    expect(readCompletedLevels()).toEqual([0, 1, 2, 3]);
  });

  it("preserves old fully completed progress, including the final level", () => {
    mockStorage({ tabernicle_max_level: "11" });
    expect(readCompletedLevels()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("stores exact completions even when the tutorial is skipped", () => {
    const data = mockStorage();
    saveCompletedLevels([5, 6], 6);
    expect(readCompletedLevels()).toEqual([5, 6]);
    expect(data.get("tabernicle_max_level")).toBe("8");
    expect(isGroupCompleted(readCompletedLevels(), getGroupRange("tutorial", 10))).toBe(false);
  });

  it("validates stored data and keeps valid levels beyond the default catalog size", () => {
    mockStorage({ tabernicle_completed_levels: '[0,10,10,-1,1.5,"2",null]' });
    expect(readCompletedLevels()).toEqual([0, 10]);
  });

  it("falls back to legacy data for malformed progress and tolerates disabled storage", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockStorage({ tabernicle_completed_levels: "{", tabernicle_max_level: "3" });
    expect(readCompletedLevels()).toEqual([0, 1]);
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("disabled");
      },
      setItem: () => {
        throw new Error("disabled");
      },
    });
    expect(readCompletedLevels()).toEqual([]);
    expect(() => saveCompletedLevels([0], 0)).not.toThrow();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
