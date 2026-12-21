import { describe, expect, it } from "vitest";
import { LEVELS } from "./levels";
import {
  createTabernicleLevelDraft,
  getNextTabernicleLevelId,
  mergeLevels,
  validateLevelDef,
} from "./levelStore";
import type { LevelDef } from "./types";
import { getTabernicleVisualStyle, TABERNICLE_VISUAL_STYLES } from "./visualStyles";

function cloneFirst(): LevelDef {
  const first = LEVELS[0]!;
  return {
    ...first,
    name: { ...first.name },
    hint: first.hint ? { ...first.hint } : undefined,
    map: [...first.map],
  };
}

describe("validateLevelDef", () => {
  it("accepts all built-in levels", () => {
    for (const lvl of LEVELS) {
      expect(validateLevelDef(lvl)).toEqual([]);
    }
  });

  it("rejects a level without a player start", () => {
    const lvl = cloneFirst();
    lvl.map = lvl.map.map((row) => row.replace("P", "."));
    const errors = validateLevelDef(lvl);
    expect(errors.some((e) => e.includes("Taber"))).toBe(true);
  });

  it("rejects a level without any eggs", () => {
    const lvl = cloneFirst();
    lvl.map = lvl.map.map((row) => row.replace("E", "."));
    const errors = validateLevelDef(lvl);
    expect(errors.some((e) => e.includes("anillo"))).toBe(true);
  });

  it("rejects negative maxCreatures and invalid map dimensions", () => {
    const lvl = cloneFirst();
    lvl.maxCreatures = -1;
    lvl.map = lvl.map.slice(0, 5);
    const errors = validateLevelDef(lvl);
    expect(errors.length).toBeGreaterThanOrEqual(2);
  });

  it("validates separate ball and runner caps", () => {
    const lvl = cloneFirst();
    lvl.maxBalls = 3;
    lvl.maxRunners = 4;
    expect(validateLevelDef(lvl)).toEqual([]);

    lvl.maxRunners = 21;
    expect(validateLevelDef(lvl)).toContain("El máximo de runners debe estar entre 0 y 20.");
  });

  it("accepts a custom board size when map dimensions match", () => {
    const lvl = cloneFirst();
    lvl.columns = 8;
    lvl.rows = 8;
    lvl.map = [
      "########",
      "#P....E#",
      "#......#",
      "#......#",
      "#......#",
      "#......#",
      "#......#",
      "########",
    ];

    expect(validateLevelDef(lvl)).toEqual([]);
  });

  it("validates layered maps with objects placed over any terrain", () => {
    const lvl = cloneFirst();
    lvl.columns = 8;
    lvl.rows = 8;
    lvl.terrainMap = Array.from({ length: 8 }, (_, y) =>
      Array.from({ length: 8 }, (_, x) =>
        x === 0 || x === 7 || y === 0 || y === 7 ? "#" : ".",
      ).join(""),
    );
    lvl.elementsMap = Array.from({ length: 8 }, () => "........");
    lvl.terrainMap[1] = "#S.....#";
    lvl.terrainMap[6] = "#....~.#";
    lvl.elementsMap[1] = ".P......";
    lvl.elementsMap[6] = "......E.";
    lvl.map = lvl.terrainMap;

    expect(validateLevelDef(lvl)).toEqual([]);
  });

  it("accepts each single-cell dessert prize marker in the element layer", () => {
    const lvl = cloneFirst();
    lvl.columns = 8;
    lvl.rows = 8;
    lvl.terrainMap = [
      "########",
      "#......#",
      "#......#",
      "#......#",
      "#......#",
      "#......#",
      "#......#",
      "########",
    ];
    lvl.elementsMap = [
      "........",
      ".P......",
      "..abcd..",
      "........",
      "........",
      "........",
      "......E.",
      "........",
    ];
    lvl.map = lvl.terrainMap;

    expect(validateLevelDef(lvl)).toEqual([]);
  });

  it("accepts serialized prize markers in a legacy combined map", () => {
    const lvl = cloneFirst();
    lvl.columns = 8;
    lvl.rows = 8;
    const map: string[][] = Array.from({ length: 8 }, (_, y) =>
      Array.from({ length: 8 }, (_, x) => (x === 0 || x === 7 || y === 0 || y === 7 ? "#" : ".")),
    );
    map[1]![1] = "P";
    map[2]![2] = "a";
    map[2]![3] = "b";
    map[2]![4] = "c";
    map[2]![5] = "d";
    map[6]![6] = "E";
    lvl.map = map.map((row) => row.join(""));

    expect(validateLevelDef(lvl)).toEqual([]);
  });

  it("accepts a help-floor cell with its own localized text", () => {
    const lvl = cloneFirst();
    lvl.map = lvl.map.map((row, index) => (index === 1 ? row.replace(".", "?") : row));
    lvl.helpTiles = [
      {
        x: 1,
        y: 1,
        text: { es: "Empuja el bloque", en: "Push the block", eu: "Bultzatu blokea" },
      },
    ];

    expect(validateLevelDef(lvl)).toEqual([]);
  });

  it("requires a message for each help-floor cell", () => {
    const lvl = cloneFirst();
    lvl.map = lvl.map.map((row, index) => (index === 1 ? row.replace(".", "?") : row));

    expect(validateLevelDef(lvl).some((error) => error.includes("necesita un texto"))).toBe(true);
  });

  it("accepts runner enemies and runner volcanoes in layered levels", () => {
    const lvl = cloneFirst();
    lvl.columns = 8;
    lvl.rows = 8;
    lvl.terrainMap = Array.from({ length: 8 }, (_, y) =>
      Array.from({ length: 8 }, (_, x) =>
        x === 0 || x === 7 || y === 0 || y === 7 ? "#" : ".",
      ).join(""),
    );
    lvl.elementsMap = Array.from({ length: 8 }, () => "........");
    lvl.elementsMap[1] = ".P......";
    lvl.elementsMap[2] = "..N.WV..";
    lvl.elementsMap[6] = "......E.";

    expect(validateLevelDef(lvl)).toEqual([]);
  });

  it("validates rotated spring placement and rejects rotations on blocks", () => {
    const lvl = cloneFirst();
    lvl.columns = 8;
    lvl.rows = 8;
    lvl.terrainMap = Array.from({ length: 8 }, (_, y) =>
      Array.from({ length: 8 }, (_, x) =>
        x === 0 || x === 7 || y === 0 || y === 7 ? "#" : ".",
      ).join(""),
    );
    const elements = Array.from({ length: 8 }, () => "........".split(""));
    const directions = Array.from({ length: 8 }, () => "........".split(""));
    elements[1]![1] = "P";
    elements[1]![5] = "E";
    elements[3]![3] = "U";
    directions[3]![3] = ">";
    lvl.elementsMap = elements.map((row) => row.join(""));
    lvl.elementDirections = directions.map((row) => row.join(""));

    expect(validateLevelDef(lvl)).toEqual([]);

    elements[3]![3] = ".";
    elements[3]![4] = "B";
    directions[3]![3] = ".";
    directions[3]![4] = ">";
    lvl.elementsMap = elements.map((row) => row.join(""));
    expect(validateLevelDef(lvl).some((error) => error.includes("no admite rotación"))).toBe(true);
  });

  it("rejects custom board dimensions that do not match the map", () => {
    const lvl = cloneFirst();
    lvl.columns = 12;
    lvl.rows = 8;
    lvl.map = Array.from({ length: 8 }, () => "..........");

    expect(validateLevelDef(lvl).some((error) => error.includes("columnas"))).toBe(true);
    expect(validateLevelDef(lvl).some((error) => error.includes("Taber"))).toBe(true);
  });

  it("accepts oriented springs when both occupied tiles fit the board", () => {
    const lvl = cloneFirst();
    lvl.columns = 8;
    lvl.rows = 8;
    lvl.map = [
      "########",
      "#P....E#",
      "#......#",
      "#..R...#",
      "#......#",
      "#......#",
      "#......#",
      "########",
    ];

    expect(validateLevelDef(lvl)).toEqual([]);
  });

  it("rejects oriented springs that extend outside the board or over another tile", () => {
    const lvl = cloneFirst();
    lvl.columns = 8;
    lvl.rows = 8;
    lvl.map = [
      "########",
      "#P....E#",
      "#......#",
      "#.....R#",
      "#......#",
      "#......#",
      "#......#",
      "########",
    ];

    expect(validateLevelDef(lvl).some((error) => error.includes("debe estar vacía"))).toBe(true);

    lvl.map[3] = "#......R";
    expect(validateLevelDef(lvl).some((error) => error.includes("no cabe"))).toBe(true);
  });

  it("accepts only complete 3x3 hammer footprints", () => {
    const lvl = cloneFirst();
    lvl.map = lvl.map.map((row) => row.replace("B", "."));
    lvl.map[3] = `${lvl.map[3]!.slice(0, 5)}H${lvl.map[3]!.slice(6)}`;

    expect(validateLevelDef(lvl).some((error) => error.includes("3x3"))).toBe(true);

    lvl.map[3] = lvl.map[3]!.replace("H", ".");
    for (let row = 4; row <= 6; row++) {
      lvl.map[row] = `${lvl.map[row]!.slice(5, 5)}HHH${lvl.map[row]!.slice(8)}`;
    }
    expect(validateLevelDef(lvl).some((error) => error.includes("3x3"))).toBe(false);
  });

  it("creates a valid new level draft with a unique ID", () => {
    const id = getNextTabernicleLevelId([...LEVELS, { ...cloneFirst(), id: 20 }]);
    const draft = createTabernicleLevelDraft(id);

    expect(id).toBe(21);
    expect(draft.id).toBe(id);
    expect(draft.visualStyleId).toBe("classic");
    expect(draft.elementDirections?.[1]?.[1]).toBe("^");
    expect(draft.maxBalls).toBe(0);
    expect(draft.maxRunners).toBe(0);
    expect(draft.maxBombs).toBe(0);
    expect(validateLevelDef(draft)).toEqual([]);
  });

  it("accepts bomb enemies (X) and bomb volcanoes (Z) in layered levels", () => {
    const lvl = createTabernicleLevelDraft(99);
    lvl.maxBombs = 2;
    const row2 = lvl.elementsMap![2]!.split("");
    row2[3] = "Z";
    row2[6] = "X";
    lvl.elementsMap![2] = row2.join("");
    expect(validateLevelDef(lvl)).toEqual([]);
  });

  it("provides five palettes and uses the classic colors for legacy levels", () => {
    expect(Object.keys(TABERNICLE_VISUAL_STYLES)).toHaveLength(5);
    expect(getTabernicleVisualStyle().floor).toEqual(["#5c4333", "#533c2d"]);
    expect(getTabernicleVisualStyle("ice").wall.base).toBe("#526d79");
    for (const style of Object.values(TABERNICLE_VISUAL_STYLES)) {
      expect(style.rough.base).toBe(style.floor[1]);
    }
  });

  it("rejects unknown visual style IDs", () => {
    const lvl = cloneFirst();
    lvl.visualStyleId = "unknown" as LevelDef["visualStyleId"];

    expect(validateLevelDef(lvl).some((error) => error.includes("estilo visual"))).toBe(true);
  });
});

describe("mergeLevels", () => {
  it("overrides a built-in level by id while keeping others intact", () => {
    const edited = cloneFirst();
    edited.name.es = "Fase 1 Editada";
    const merged = mergeLevels([edited]);
    expect(merged.length).toBe(LEVELS.length);
    expect(merged[0]?.name.es).toBe("Fase 1 Editada");
    expect(merged[1]?.id).toBe(LEVELS[1]?.id);
  });
});
