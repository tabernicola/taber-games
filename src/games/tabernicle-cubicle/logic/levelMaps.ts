import type { LevelDef } from "./types";

const TERRAIN_CHARS = new Set(["#", ".", "~", "S", "?"]);
const ELEMENT_CHARS = new Set([
  ".",
  "V",
  "Z",
  "W",
  "P",
  "E",
  "B",
  "C",
  "N",
  "G",
  "M",
  "R",
  "L",
  "U",
  "D",
  "H",
  "I",
  "J",
  "K",
  "O",
  "a",
  "b",
  "c",
  "d",
]);

/**
 * Normalizes a layer to the requested dimensions, filling missing cells with its default.
 */
function resizeLayer(layer: string[], columns: number, rows: number): string[] {
  return Array.from({ length: rows }, (_, row) =>
    (layer[row] ?? "").padEnd(columns, ".").slice(0, columns),
  );
}

/**
 * Returns the terrain layer, extracting terrain from legacy combined maps when needed.
 */
export function getLevelTerrainMap(level: LevelDef, columns: number, rows: number): string[] {
  if (level.terrainMap) return resizeLayer(level.terrainMap, columns, rows);
  return resizeLayer(
    level.map.map((row) => [...row].map((cell) => (TERRAIN_CHARS.has(cell) ? cell : ".")).join("")),
    columns,
    rows,
  );
}

/**
 * Returns the element layer, extracting objects from legacy combined maps when needed.
 */
export function getLevelElementsMap(level: LevelDef, columns: number, rows: number): string[] {
  if (level.elementsMap) return resizeLayer(level.elementsMap, columns, rows);
  return resizeLayer(
    level.map.map((row) => [...row].map((cell) => (ELEMENT_CHARS.has(cell) ? cell : ".")).join("")),
    columns,
    rows,
  );
}

/**
 * Returns the element orientation layer, using empty markers for legacy levels.
 */
export function getLevelElementDirectionsMap(
  level: LevelDef,
  columns: number,
  rows: number,
): string[] {
  return resizeLayer(level.elementDirections ?? [], columns, rows);
}

/**
 * Creates a legacy-compatible combined map; the separate layers remain authoritative.
 */
export function composeLegacyMap(terrainMap: string[], elementsMap: string[]): string[] {
  return terrainMap.map((row, y) =>
    [...row]
      .map((terrain, x) =>
        elementsMap[y]?.[x] && elementsMap[y][x] !== "." ? elementsMap[y][x] : terrain,
      )
      .join(""),
  );
}
