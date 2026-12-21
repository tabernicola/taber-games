import { describe, expect, it } from "vitest";
import { composeLegacyMap, getLevelElementsMap } from "./levelMaps";
import type { LevelDef } from "./types";
import { PRIZE_DEFINITIONS } from "./prizes";

describe("prize map serialization", () => {
  it("uses distinct single-cell markers for the four emoji prizes", () => {
    const markers = Object.keys(PRIZE_DEFINITIONS);
    expect(new Set(markers).size).toBe(4);
    expect(markers.every((marker) => [...marker].length === 1)).toBe(true);

    const level = {
      map: ["........"],
      elementsMap: ["." + markers.join("") + "..."],
    } as LevelDef;
    expect(getLevelElementsMap(level, 8, 1)).toEqual([".abcd..."]);
    expect(composeLegacyMap(["........"], level.elementsMap!)).toEqual([".abcd..."]);
  });

  it("continues to read prize markers from legacy combined maps", () => {
    const level = { map: [".abcd..."] } as LevelDef;
    expect(getLevelElementsMap(level, 8, 1)).toEqual([".abcd..."]);
  });

  it("preserves bomb-volcano markers in legacy combined maps", () => {
    const level = { map: ["..Z..."] } as LevelDef;
    expect(getLevelElementsMap(level, 6, 1)).toEqual(["..Z..."]);
  });
});
