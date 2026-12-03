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
import { getSpringMarkerDelta } from "./springs";
import { isTabernicleVisualStyleId, TABERNICLE_VISUAL_STYLES } from "./visualStyles";

export const ALLOWED_MAP_CHARS = new Set([
  "#",
  ".",
  "~",
  "V",
  "P",
  "E",
  "B",
  "C",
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
  "O",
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
  if (def.map.length !== rows) {
    errors.push(`El mapa debe tener exactamente ${rows} filas.`);
    return errors;
  }

  const acceptsLegacyShortRows = def.columns === undefined && def.rows === undefined;
  let players = 0;
  let eggs = 0;
  const hammerCells: { x: number; y: number }[] = [];
  for (let r = 0; r < rows; r++) {
    const row = def.map[r] ?? "";
    if (row.length > columns || (!acceptsLegacyShortRows && row.length !== columns)) {
      errors.push(`La fila ${r + 1} debe tener ${columns} columnas.`);
      continue;
    }
    for (let c = 0; c < columns; c++) {
      const ch = row[c] ?? ".";
      if (!ALLOWED_MAP_CHARS.has(ch)) {
        errors.push(`Carácter no válido "${ch}" en (${r + 1}, ${c + 1}).`);
      } else if (ch === "P") {
        players++;
      } else if (ch === "E") {
        eggs++;
      }
      if (HAMMER_MARKERS.includes(ch as (typeof HAMMER_MARKERS)[number])) {
        hammerCells.push({ x: c, y: r });
      }
      const springDelta = getSpringMarkerDelta(ch);
      if (springDelta) {
        const mechanismX = c + springDelta.x;
        const mechanismY = r + springDelta.y;
        const mechanismChar = def.map[mechanismY]?.[mechanismX] ?? ".";
        if (mechanismX < 0 || mechanismX >= columns || mechanismY < 0 || mechanismY >= rows) {
          errors.push(`El muelle de (${r + 1}, ${c + 1}) no cabe en el tablero.`);
        } else if (mechanismChar !== ".") {
          errors.push(
            `La casilla del mecanismo del muelle en (${mechanismY + 1}, ${mechanismX + 1}) debe estar vacía.`,
          );
        }
      }
    }
  }

  for (const cell of hammerCells) {
    if (!isPartOfCompleteHammer(def.map, cell.x, cell.y, columns, rows)) {
      errors.push(
        `El martillo en (${cell.y + 1}, ${cell.x + 1}) debe ocupar un área completa de 3x3.`,
      );
    }
  }

  if (players !== 1) {
    errors.push(`Debe haber exactamente 1 posición de inicio de Taber (hay ${players}).`);
  }
  if (eggs < 1) {
    errors.push("Debe haber al menos 1 huevo de dinosaurio (E).");
  }
  return errors;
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
        ),      ).every((row) => row.every(Boolean));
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
  const map: string[][] = Array.from({ length: GRID_ROWS }, (_, row) =>
    Array.from({ length: GRID_COLS }, (_, column) =>
      row === 0 || column === 0 || row === GRID_ROWS - 1 || column === GRID_COLS - 1 ? "#" : ".",
    ),
  );
  map[1]![1] = "P";
  map[GRID_ROWS - 2]![GRID_COLS - 2] = "E";

  const stageName = `Fase ${id}: Nuevo nivel`;
  return {
    id,
    name: { es: stageName, en: `Stage ${id}: New level`, eu: `${id}. fasea: Maila berria` },
    hint: { es: "", en: "", eu: "" },
    map: map.map((row) => row.join("")),
    columns: GRID_COLS,
    rows: GRID_ROWS,
    maxCreatures: 0,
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
      definition: def as unknown as Json,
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
