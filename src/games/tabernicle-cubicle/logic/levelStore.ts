import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { LEVELS } from "./levels";
import {
  DEFAULT_LEVEL_TIME_LIMIT_SECONDS,
  GRID_COLS,
  GRID_ROWS,
  MAX_GRID_COLS,
  MAX_GRID_ROWS,
  MIN_GRID_COLS,
  MIN_GRID_ROWS,
  type LevelDef,
  HAMMER_MARKERS,
} from "./types";
import { getSpringDelta, getSpringDirection } from "./springs";
import { isTabernicleVisualStyleId, TABERNICLE_VISUAL_STYLES } from "./visualStyles";
import { composeLegacyMap, getLevelElementsMap, getLevelTerrainMap } from "./levelMaps";
import { getDirectionFromMarker } from "./elementDirections";

export const ALLOWED_TERRAIN_CHARS = new Set(["#", ".", "~", "S", "?"]);
export const ALLOWED_ELEMENT_CHARS = new Set([
  ".",
  "V",
  "W",
  "Z",
  "P",
  "E",
  "B",
  "C",
  "N",
  "X",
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
const ALLOWED_DIRECTION_MARKERS = new Set([".", "^", ">", "v", "<"]);
const DIRECTIONAL_ELEMENT_CHARS = new Set([
  "V",
  "W",
  "Z",
  "P",
  "C",
  "N",
  "X",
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
]);
export const ALLOWED_MAP_CHARS = new Set([
  "#",
  ".",
  "~",
  "V",
  "W",
  "Z",
  "P",
  "E",
  "B",
  "C",
  "N",
  "X",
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
  "S",
  "?",
  "O",
  "a",
  "b",
  "c",
  "d",
]);
export const TABERNICLE_LEVELS_QUERY_KEY = ["tabernicle-levels"] as const;

export interface LoadedLevelsResult {
  levels: LevelDef[];
  overriddenIds: number[];
}

/**
 * Validates a Tabernicle Cubicle level definition before saving or playing.
 * Returns a list of human-readable Spanish error messages (empty when valid).
 */
export function validateLevelDef(def: LevelDef): string[] {
  const errors: string[] = [];

  if (!Number.isInteger(def.id) || def.id < 1) {
    errors.push("El ID del nivel debe ser un entero positivo.");
  }
  if (!def.name.es.trim()) {
    errors.push("El nombre en castellano es obligatorio.");
  }
  if (!Number.isInteger(def.maxCreatures) || def.maxCreatures < 0 || def.maxCreatures > 20) {
    errors.push("El máximo de criaturas debe estar entre 0 y 20.");
  }
  for (const [label, limit] of [
    ["bolas", def.maxBalls],
    ["runners", def.maxRunners],
    ["bombas", def.maxBombs],
    ["gólems", def.maxGolems],
  ] as const) {
    if (limit !== undefined && (!Number.isInteger(limit) || limit < 0 || limit > 20)) {
      errors.push(`El máximo de ${label} debe estar entre 0 y 20.`);
    }
  }
  if (!Number.isFinite(def.volcanoCooldown) || def.volcanoCooldown <= 0) {
    errors.push("El tiempo entre erupciones del volcán debe ser mayor que 0.");
  }
  const timeLimit = def.timeLimitSeconds ?? DEFAULT_LEVEL_TIME_LIMIT_SECONDS;
  if (!Number.isFinite(timeLimit) || timeLimit < 10 || timeLimit > 600) {
    errors.push("El tiempo límite debe estar entre 10 y 600 segundos.");
  }
  if (def.visualStyleId !== undefined && !isTabernicleVisualStyleId(def.visualStyleId)) {
    errors.push("El estilo visual del nivel no es válido.");
  }

  const rows = def.rows ?? GRID_ROWS;
  const columns = def.columns ?? GRID_COLS;
  if (!Number.isInteger(rows) || rows < MIN_GRID_ROWS || rows > MAX_GRID_ROWS) {
    errors.push(`El alto debe estar entre ${MIN_GRID_ROWS} y ${MAX_GRID_ROWS} filas.`);
  }
  if (!Number.isInteger(columns) || columns < MIN_GRID_COLS || columns > MAX_GRID_COLS) {
    errors.push(`El ancho debe estar entre ${MIN_GRID_COLS} y ${MAX_GRID_COLS} columnas.`);
  }
  const acceptsLegacyShortRows =
    !def.terrainMap && !def.elementsMap && def.columns === undefined && def.rows === undefined;
  const terrainMap = getLevelTerrainMap(def, columns, rows);
  const elementsMap = getLevelElementsMap(def, columns, rows);
  const elementDirections = def.elementDirections ?? [];
  validateHelpTiles(def, terrainMap, columns, rows, errors);
  if (!def.terrainMap && !def.elementsMap) {
    def.map.forEach((row, r) =>
      [...row].forEach((char, c) => {
        if (!ALLOWED_MAP_CHARS.has(char)) {
          errors.push(`Carácter no válido "${char}" en (${r + 1}, ${c + 1}).`);
        }
      }),
    );
  }
  validateLayerShape(
    def.terrainMap ?? def.map,
    rows,
    columns,
    acceptsLegacyShortRows,
    "terreno",
    errors,
  );
  if (def.elementsMap) {
    validateLayerShape(def.elementsMap, rows, columns, false, "elementos", errors);
  } else if (def.map.length !== rows) {
    errors.push(`El mapa debe tener exactamente ${rows} filas.`);
  }
  if (def.elementDirections) {
    validateLayerShape(def.elementDirections, rows, columns, false, "direcciones", errors);
  }

  let players = 0;
  let eggs = 0;
  const hammerCells: { x: number; y: number }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const terrainChar = terrainMap[r]?.[c] ?? ".";
      const elementChar = elementsMap[r]?.[c] ?? ".";
      const directionMarker = elementDirections[r]?.[c] ?? ".";
      if (!ALLOWED_TERRAIN_CHARS.has(terrainChar)) {
        errors.push(`Terreno no válido "${terrainChar}" en (${r + 1}, ${c + 1}).`);
      }
      if (!ALLOWED_ELEMENT_CHARS.has(elementChar)) {
        errors.push(`Elemento no válido "${elementChar}" en (${r + 1}, ${c + 1}).`);
      } else if (elementChar === "P") {
        players++;
      } else if (elementChar === "E") {
        eggs++;
      }
      if (!ALLOWED_DIRECTION_MARKERS.has(directionMarker)) {
        errors.push(`Dirección no válida "${directionMarker}" en (${r + 1}, ${c + 1}).`);
      } else if (
        directionMarker !== "." &&
        (!DIRECTIONAL_ELEMENT_CHARS.has(elementChar) ||
          elementChar === "B" ||
          elementChar === "E" ||
          elementChar === "O")
      ) {
        errors.push(`El elemento en (${r + 1}, ${c + 1}) no admite rotación.`);
      }
      if (HAMMER_MARKERS.includes(elementChar as (typeof HAMMER_MARKERS)[number])) {
        hammerCells.push({ x: c, y: r });
      }
      const springMarkerDirection = getSpringDirection(elementChar);
      const springDirection = springMarkerDirection
        ? (getDirectionFromMarker(directionMarker) ?? springMarkerDirection)
        : undefined;
      if (springDirection) {
        const springDelta = getSpringDelta(springDirection);
        const mechanismX = c + springDelta.x;
        const mechanismY = r + springDelta.y;
        const mechanismChar =
          !def.terrainMap && !def.elementsMap
            ? (def.map[mechanismY]?.[mechanismX] ?? ".")
            : (elementsMap[mechanismY]?.[mechanismX] ?? ".");
        if (mechanismX < 0 || mechanismX >= columns || mechanismY < 0 || mechanismY >= rows) {
          errors.push(`El muelle de (${r + 1}, ${c + 1}) no cabe en el tablero.`);
        } else if (mechanismChar !== ".") {
          errors.push(
            `La casilla del mecanismo del muelle en (${mechanismY + 1}, ${mechanismX + 1}) debe estar vacía.`,
          );
        }
      }
      if (elementChar === "M") {
        const hasRightPartner = elementsMap[r]?.[c + 1] === "M";
        const hasDownPartner = elementsMap[r + 1]?.[c] === "M";
        if (hasRightPartner || hasDownPartner) {
          const legacyDirection = hasRightPartner ? "right" : "down";
          const direction = getDirectionFromMarker(directionMarker) ?? legacyDirection;
          const delta = getSpringDelta(direction);
          const mechanismX = c + delta.x;
          const mechanismY = r + delta.y;
          const isLegacyMechanism =
            (mechanismX === c + 1 && mechanismY === r && hasRightPartner) ||
            (mechanismX === c && mechanismY === r + 1 && hasDownPartner);
          if (mechanismX < 0 || mechanismX >= columns || mechanismY < 0 || mechanismY >= rows) {
            errors.push(`El muelle de (${r + 1}, ${c + 1}) no cabe en el tablero.`);
          } else if (elementsMap[mechanismY]?.[mechanismX] !== "." && !isLegacyMechanism) {
            errors.push(
              `La casilla del mecanismo del muelle en (${mechanismY + 1}, ${mechanismX + 1}) debe estar vacía.`,
            );
          }
        }
      }
    }
  }

  for (const cell of hammerCells) {
    if (!isPartOfCompleteHammer(elementsMap, cell.x, cell.y, columns, rows)) {
      errors.push(
        `El martillo en (${cell.y + 1}, ${cell.x + 1}) debe ocupar un área completa de 3x3.`,
      );
    }
  }

  if (players !== 1) {
    errors.push(`Debe haber exactamente 1 posición de inicio de Taber (hay ${players}).`);
  }
  if (eggs < 1) {
    errors.push("Debe haber al menos 1 anillo dorado (E).");
  }
  return errors;
}

/**
 * Validates per-cell help text coordinates and requires a Spanish fallback.
 */
function validateHelpTiles(
  def: LevelDef,
  terrainMap: string[],
  columns: number,
  rows: number,
  errors: string[],
): void {
  const seen = new Set<string>();
  for (const tile of def.helpTiles ?? []) {
    const key = `${tile.x},${tile.y}`;
    if (
      !Number.isInteger(tile.x) ||
      !Number.isInteger(tile.y) ||
      tile.x < 0 ||
      tile.x >= columns ||
      tile.y < 0 ||
      tile.y >= rows
    ) {
      errors.push(`La casilla de ayuda (${tile.x + 1}, ${tile.y + 1}) está fuera del tablero.`);
      continue;
    }
    if (seen.has(key)) {
      errors.push(`Hay más de un texto de ayuda en (${tile.y + 1}, ${tile.x + 1}).`);
      continue;
    }
    seen.add(key);
    if (terrainMap[tile.y]?.[tile.x] !== "?") {
      errors.push(`El texto de ayuda en (${tile.y + 1}, ${tile.x + 1}) no tiene su casilla.`);
    }
    if (!tile.text.es.trim()) {
      errors.push(`El texto de ayuda en (${tile.y + 1}, ${tile.x + 1}) requiere texto en español.`);
    }
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      if (terrainMap[y]?.[x] === "?" && !seen.has(`${x},${y}`)) {
        errors.push(`La casilla de ayuda en (${y + 1}, ${x + 1}) necesita un texto.`);
      }
    }
  }
}

/**
 * Adds validation errors for malformed map layer dimensions.
 */
function validateLayerShape(
  map: string[],
  rows: number,
  columns: number,
  acceptsShortRows: boolean,
  label: string,
  errors: string[],
): void {
  if (map.length !== rows) {
    errors.push(`La capa de ${label} debe tener exactamente ${rows} filas.`);
  }
  map.forEach((row, index) => {
    if (row.length > columns || (!acceptsShortRows && row.length !== columns)) {
      errors.push(`La fila ${index + 1} de ${label} debe tener ${columns} columnas.`);
    }
  });
}

/**
 * Checks that an H map cell belongs to at least one complete 3x3 hammer.
 */
function isPartOfCompleteHammer(
  map: string[],
  x: number,
  y: number,
  columns: number,
  rows: number,
): boolean {
  for (let top = Math.max(0, y - 2); top <= Math.min(y, rows - 3); top++) {
    for (let left = Math.max(0, x - 2); left <= Math.min(x, columns - 3); left++) {
      if (x < left || x > left + 2 || y < top || y > top + 2) continue;
      const complete = Array.from({ length: 3 }, (_, dy) =>
        Array.from({ length: 3 }, (_, dx) =>
          HAMMER_MARKERS.includes(map[top + dy]?.[left + dx] as (typeof HAMMER_MARKERS)[number]),
        ),
      ).every((row) => row.every(Boolean));
      if (complete) return true;
    }
  }
  return false;
}

/**
 * Merges database level overrides onto the built-in default LEVELS list.
 * Preserves built-in order and appends any extra custom levels sorted by id.
 */
export function mergeLevels(overrides: LevelDef[], base: LevelDef[] = LEVELS): LevelDef[] {
  const byId = new Map<number, LevelDef>();
  for (const lvl of base) byId.set(lvl.id, lvl);
  for (const ov of overrides) byId.set(ov.id, ov);
  return Array.from(byId.values()).sort((a, b) => a.id - b.id);
}

/**
 * Returns the next unused positive level ID.
 */
export function getNextTabernicleLevelId(levels: LevelDef[]): number {
  return Math.max(0, ...levels.map((level) => level.id)) + 1;
}

/**
 * Builds a playable blank level draft with a bordered map and required start and egg.
 */
export function createTabernicleLevelDraft(id: number): LevelDef {
  const terrainMap: string[][] = Array.from({ length: GRID_ROWS }, (_, row) =>
    Array.from({ length: GRID_COLS }, (_, column) =>
      row === 0 || column === 0 || row === GRID_ROWS - 1 || column === GRID_COLS - 1 ? "#" : ".",
    ),
  );
  const elementsMap: string[][] = Array.from({ length: GRID_ROWS }, () =>
    Array.from({ length: GRID_COLS }, () => "."),
  );
  const elementDirections: string[][] = Array.from({ length: GRID_ROWS }, () =>
    Array.from({ length: GRID_COLS }, () => "."),
  );
  elementsMap[1]![1] = "P";
  elementDirections[1]![1] = "^";
  elementsMap[GRID_ROWS - 2]![GRID_COLS - 2] = "E";
  const terrainRows = terrainMap.map((row) => row.join(""));
  const elementsRows = elementsMap.map((row) => row.join(""));

  const stageName = `Fase ${id}: Nuevo nivel`;
  return {
    id,
    name: { es: stageName, en: `Stage ${id}: New level`, eu: `${id}. fasea: Maila berria` },
    hint: { es: "", en: "", eu: "" },
    map: composeLegacyMap(terrainRows, elementsRows),
    terrainMap: terrainRows,
    elementsMap: elementsRows,
    elementDirections: elementDirections.map((row) => row.join("")),
    columns: GRID_COLS,
    rows: GRID_ROWS,
    maxCreatures: 0,
    maxBalls: 0,
    maxRunners: 0,
    maxBombs: 0,
    maxGolems: 0,
    volcanoCooldown: 10,
    timeLimitSeconds: DEFAULT_LEVEL_TIME_LIMIT_SECONDS,
    visualStyleId: "classic",
  };
}

/**
 * Fetches all saved level overrides from Supabase and merges them with defaults.
 */
export async function fetchTabernicleLevels(): Promise<LoadedLevelsResult> {
  const { data, error } = await supabase
    .from("tabernicle_levels")
    .select("level_id, definition")
    .order("level_id", { ascending: true });

  if (error) {
    throw error;
  }

  const overrides: LevelDef[] = [];
  const overriddenIds: number[] = [];
  for (const row of data ?? []) {
    const def = row.definition as unknown as LevelDef;
    if (def && typeof def === "object" && Array.isArray(def.map)) {
      overrides.push({ ...def, id: row.level_id });
      overriddenIds.push(row.level_id);
    }
  }

  return { levels: mergeLevels(overrides), overriddenIds };
}

/**
 * Validates and upserts a level definition into Supabase (admin-only via RLS).
 */
export async function saveTabernicleLevel(def: LevelDef): Promise<void> {
  const errors = validateLevelDef(def);
  if (errors.length > 0) {
    throw new Error(errors[0]);
  }
  const { error } = await supabase.from("tabernicle_levels").upsert(
    {
      level_id: def.id,
      definition: def as unknown as NonNullable<Json>,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "level_id" },
  );
  if (error) throw error;
}

/**
 * Removes a saved level override from Supabase so the level reverts to its default.
 */
export async function resetTabernicleLevel(levelId: number): Promise<void> {
  const { error } = await supabase.from("tabernicle_levels").delete().eq("level_id", levelId);
  if (error) throw error;
}

/**
 * React Query hook returning the merged Tabernicle Cubicle levels (with instant fallback to defaults).
 */
export function useTabernicleLevels() {
  return useQuery({
    queryKey: TABERNICLE_LEVELS_QUERY_KEY,
    queryFn: fetchTabernicleLevels,
    placeholderData: { levels: LEVELS, overriddenIds: [] },
    staleTime: 60_000,
  });
}
