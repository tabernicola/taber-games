import { useState } from "react";
import { RotateCw, Trash2 } from "lucide-react";
import { GRID_COLS } from "../logic/types";
import { getSpringDelta, getSpringDirection, SPRING_MARKERS } from "../logic/springs";
import type { Direction } from "../logic/types";
import { HAMMER_MARKERS } from "../logic/types";
import {
  getDirectionFromMarker,
  getDirectionMarker,
  getLegacyElementDirection,
  rotateElementDirection,
} from "../logic/elementDirections";
import { LevelEditorIcon } from "./LevelEditorIcon";

interface TileTool {
  char: string;
  label: string;
  cellClass: string;
  rotatable?: boolean;
}

const TERRAIN_TOOLS: TileTool[] = [
  { char: "#", label: "Muro", cellClass: "bg-stone-700 text-stone-200" },
  { char: ".", label: "Suelo", cellClass: "bg-amber-950/40 text-stone-500" },
  { char: "~", label: "Lava", cellClass: "bg-orange-600/80 text-yellow-100" },
  { char: "S", label: "Suelo rocoso", cellClass: "bg-stone-600 text-stone-200" },
  { char: "?", label: "Suelo de ayuda", cellClass: "bg-amber-800 text-amber-100" },
];
const ELEMENT_TOOLS: TileTool[] = [
  {
    char: "V",
    label: "Volcán de bolas",
    cellClass: "bg-red-800 text-amber-200",
    rotatable: true,
  },
  {
    char: "W",
    label: "Volcán de runners",
    cellClass: "bg-blue-800 text-cyan-100",
    rotatable: true,
  },
  {
    char: "Z",
    label: "Volcán de bombas",
    cellClass: "bg-fuchsia-950 text-rose-200",
    rotatable: true,
  },
  {
    char: "P",
    label: "Taber",
    cellClass: "bg-amber-500 text-stone-950",
    rotatable: true,
  },
  { char: "E", label: "Anillo", cellClass: "bg-amber-700 text-amber-100" },
  { char: "B", label: "Bloque", cellClass: "bg-stone-500 text-stone-100" },
  {
    char: "C",
    label: "Bola",
    cellClass: "bg-rose-700 text-rose-100",
    rotatable: true,
  },
  {
    char: "N",
    label: "Runner",
    cellClass: "bg-orange-700 text-orange-100",
    rotatable: true,
  },
  {
    char: "X",
    label: "Bomba",
    cellClass: "bg-rose-950 text-rose-200",
    rotatable: true,
  },
  {
    char: "U",
    label: "Muelle",
    cellClass: "bg-yellow-800 text-yellow-100",
    rotatable: true,
  },
  {
    char: "H",
    label: "Martillo",
    cellClass: "bg-orange-800 text-orange-100",
    rotatable: true,
  },
  { char: "O", label: "Montículo", cellClass: "bg-emerald-800 text-emerald-100" },
  { char: "a", label: "Helado · 400 puntos", cellClass: "bg-sky-800 text-sky-100" },
  { char: "b", label: "Dónut · 600 puntos", cellClass: "bg-pink-800 text-pink-100" },
  { char: "c", label: "Pastel · 1000 puntos", cellClass: "bg-rose-800 text-rose-100" },
  { char: "d", label: "Copa de helado · 1500 puntos", cellClass: "bg-violet-800 text-violet-100" },
];
const TERRAIN_TOOL_BY_CHAR = new Map(TERRAIN_TOOLS.map((tool) => [tool.char, tool]));
const LEGACY_ELEMENT_TOOLS: TileTool[] = [
  {
    char: "R",
    label: "Muelle",
    cellClass: "bg-yellow-800 text-yellow-100",
    rotatable: true,
  },
  {
    char: "L",
    label: "Muelle",
    cellClass: "bg-yellow-800 text-yellow-100",
    rotatable: true,
  },
  {
    char: "D",
    label: "Muelle",
    cellClass: "bg-yellow-800 text-yellow-100",
    rotatable: true,
  },
  {
    char: "I",
    label: "Martillo",
    cellClass: "bg-orange-800 text-orange-100",
    rotatable: true,
  },
  {
    char: "J",
    label: "Martillo",
    cellClass: "bg-orange-800 text-orange-100",
    rotatable: true,
  },
  {
    char: "K",
    label: "Martillo",
    cellClass: "bg-orange-800 text-orange-100",
    rotatable: true,
  },
  {
    char: "M",
    label: "Muelle",
    cellClass: "bg-yellow-800 text-yellow-100",
    rotatable: true,
  },
];
const ELEMENT_TOOL_BY_CHAR = new Map(
  [...ELEMENT_TOOLS, ...LEGACY_ELEMENT_TOOLS].map((tool) => [tool.char, tool]),
);
const ROTATABLE_CHARS = new Set([
  "V",
  "W",
  "Z",
  "P",
  "C",
  "N",
  "X",
  "U",
  "R",
  "L",
  "D",
  "H",
  "I",
  "J",
  "K",
  "M",
]);
interface LevelEditorGridProps {
  terrainMap: string[];
  elementsMap: string[];
  elementDirections: string[];
  columns: number;
  rows: number;
  selectedTool: string;
  onSelectTool: (char: string) => void;
  onChangeTerrainMap: (nextMap: string[]) => void;
  onChangeElementsMap: (nextMap: string[]) => void;
  onChangeElementDirections: (nextMap: string[]) => void;
}

type EditorLayer = "terrain" | "elements";

/**
 * Replaces one cell while keeping map rows at the configured width.
 */
function paintCell(
  map: string[],
  elementDirections: string[],
  row: number,
  col: number,
  char: string,
  columns: number,
  rows: number,
): string[] {
  const cells = Array.from({ length: rows }, (_, r) =>
    (map[r] ?? "").padEnd(columns, ".").slice(0, columns).split(""),
  );
  const clearSpringsAt = (x: number, y: number) => {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < columns; c++) {
        const springMarker = cells[r]![c] ?? "";
        const isOrientedSpring = SPRING_MARKERS.includes(
          springMarker as (typeof SPRING_MARKERS)[number],
        );
        const springDirection = isOrientedSpring
          ? (getDirectionFromMarker(elementDirections[r]?.[c]) ?? getSpringDirection(springMarker))
          : undefined;
        const delta = springDirection ? getSpringDelta(springDirection) : undefined;
        const isLegacySpringPair =
          springMarker === "M" && (cells[r]![c + 1] === "M" || cells[r + 1]?.[c] === "M");
        if (
          (delta && ((c === x && r === y) || (c + delta.x === x && r + delta.y === y))) ||
          (isLegacySpringPair &&
            ((c === x && r === y) ||
              (c + 1 === x && r === y && cells[r]![c + 1] === "M") ||
              (c === x && r + 1 === y && cells[r + 1]?.[c] === "M")))
        ) {
          cells[r]![c] = ".";
          if (
            delta &&
            r + delta.y >= 0 &&
            r + delta.y < rows &&
            c + delta.x >= 0 &&
            c + delta.x < columns
          ) {
            cells[r + delta.y]![c + delta.x] = ".";
          }
          if (cells[r]![c + 1] === "M") cells[r]![c + 1] = ".";
          if (cells[r + 1]?.[c] === "M") cells[r + 1]![c] = ".";
        }
      }
    }
  };
  const isHammerAt = (centerX: number, centerY: number) =>
    Array.from({ length: 3 }, (_, dy) =>
      Array.from({ length: 3 }, (_, dx) =>
        HAMMER_MARKERS.includes(
          cells[centerY - 1 + dy]?.[centerX - 1 + dx] as (typeof HAMMER_MARKERS)[number],
        ),
      ),
    ).every((rowCells) => rowCells.every(Boolean));
  const clearHammerAt = (x: number, y: number) => {
    let clearedHammer = false;
    for (let centerY = y - 2; centerY <= y + 2; centerY++) {
      for (let centerX = x - 2; centerX <= x + 2; centerX++) {
        if (!isHammerAt(centerX, centerY)) continue;
        clearedHammer = true;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) cells[centerY + dy]![centerX + dx] = ".";
        }
      }
    }
    if (
      !clearedHammer &&
      HAMMER_MARKERS.includes(cells[y]?.[x] as (typeof HAMMER_MARKERS)[number])
    ) {
      cells[y]![x] = ".";
    }
  };

  if (HAMMER_MARKERS.includes(char as (typeof HAMMER_MARKERS)[number])) {
    if (col < 1 || col >= columns - 1 || row < 1 || row >= rows - 1) {
      return cells.map((cellsRow) => cellsRow.join(""));
    }
    const footprint = Array.from({ length: 3 }, (_, dy) =>
      Array.from({ length: 3 }, (_, dx) => ({ x: col - 1 + dx, y: row - 1 + dy })),
    ).flat();
    for (const cell of footprint) {
      clearHammerAt(cell.x, cell.y);
      clearSpringsAt(cell.x, cell.y);
    }
    if (footprint.some((cell) => cells[cell.y]![cell.x] !== ".")) {
      return cells.map((cellsRow) => cellsRow.join(""));
    }
    for (const cell of footprint) {
      cells[cell.y]![cell.x] = cell.x === col && cell.y === row ? char : "H";
    }
    return cells.map((cellsRow) => cellsRow.join(""));
  }

  clearHammerAt(col, row);

  const springDirection = getSpringDirection(char);
  const springDelta = springDirection ? getSpringDelta(springDirection) : undefined;
  if (springDelta) {
    const mechanismX = col + springDelta.x;
    const mechanismY = row + springDelta.y;
    if (
      mechanismX < 0 ||
      mechanismX >= columns ||
      mechanismY < 0 ||
      mechanismY >= rows ||
      (cells[mechanismY]![mechanismX] !== "." && cells[mechanismY]![mechanismX] !== "M")
    ) {
      return cells.map((cellsRow) => cellsRow.join(""));
    }
    clearSpringsAt(col, row);
    clearSpringsAt(mechanismX, mechanismY);
    cells[row]![col] = char;
  } else {
    clearSpringsAt(col, row);
    if (char === "P") {
      for (const cellsRow of cells) {
        for (let c = 0; c < cellsRow.length; c++) {
          if (cellsRow[c] === "P") cellsRow[c] = ".";
        }
      }
    }
    cells[row]![col] = char;
  }

  return cells.map((cellsRow) => cellsRow.join(""));
}

/**
 * Paints a terrain tile without changing the independent element layer.
 */
function paintTerrainCell(
  map: string[],
  row: number,
  col: number,
  char: string,
  columns: number,
  rows: number,
): string[] {
  const cells = Array.from({ length: rows }, (_, r) =>
    (map[r] ?? "").padEnd(columns, ".").slice(0, columns).split(""),
  );
  cells[row]![col] = char;
  return cells.map((cellsRow) => cellsRow.join(""));
}

/**
 * Returns the visible character, preferring objects and their spring mechanisms over terrain.
 */
function getDisplayChar(
  terrainMap: string[],
  elementsMap: string[],
  elementDirections: string[],
  row: number,
  col: number,
  columns: number,
): string {
  const directChar = (elementsMap[row] ?? "").padEnd(columns, ".")[col] ?? ".";
  if (directChar !== ".") return directChar;
  for (let anchorY = row - 1; anchorY <= row + 1; anchorY++) {
    for (let anchorX = col - 1; anchorX <= col + 1; anchorX++) {
      const baseMarker = (elementsMap[anchorY] ?? "").padEnd(columns, ".")[anchorX] ?? ".";
      if (!SPRING_MARKERS.includes(baseMarker as (typeof SPRING_MARKERS)[number])) continue;
      const direction =
        getDirectionFromMarker(elementDirections[anchorY]?.[anchorX]) ??
        getSpringDirection(baseMarker);
      if (!direction) continue;
      const delta = getSpringDelta(direction);
      if (anchorX + delta.x === col && anchorY + delta.y === row) return baseMarker;
    }
  }
  return (terrainMap[row] ?? "").padEnd(columns, ".")[col] ?? ".";
}

/**
 * Detects whether a hammer occupies a complete 3x3 area around the cell.
 */
function isHammerCenterAt(
  map: string[],
  x: number,
  y: number,
  columns: number,
  rows: number,
): boolean {
  if (x < 1 || x >= columns - 1 || y < 1 || y >= rows - 1) return false;
  return Array.from({ length: 3 }, (_, dy) =>
    Array.from({ length: 3 }, (_, dx) =>
      HAMMER_MARKERS.includes(map[y - 1 + dy]?.[x - 1 + dx] as (typeof HAMMER_MARKERS)[number]),
    ),
  ).every((line) => line.every(Boolean));
}

interface MultiCellElementLayout {
  anchorX: number;
  anchorY: number;
  kind: "hammer" | "spring";
  direction: Direction;
}

/**
 * Returns the layout for a hammer centered on a tile.
 */
function getHammerLayoutAt(
  map: string[],
  directions: string[],
  x: number,
  y: number,
  columns: number,
  rows: number,
): MultiCellElementLayout | undefined {
  if (!isHammerCenterAt(map, x, y, columns, rows)) return undefined;
  return {
    anchorX: x,
    anchorY: y,
    kind: "hammer",
    direction: getCellDirection(map, directions, x, y),
  };
}

/**
 * Returns a spring layout when the cell is its anchor.
 */
function getSpringLayoutAt(
  map: string[],
  directions: string[],
  anchorX: number,
  anchorY: number,
  columns: number,
  rows: number,
): MultiCellElementLayout | undefined {
  const marker = map[anchorY]?.[anchorX] ?? ".";
  const isOrientedSpring = SPRING_MARKERS.includes(marker as (typeof SPRING_MARKERS)[number]);
  const isLegacySpring =
    marker === "M" && (map[anchorY]?.[anchorX + 1] === "M" || map[anchorY + 1]?.[anchorX] === "M");
  if (!isOrientedSpring && !isLegacySpring) return undefined;

  const direction = getCellDirection(map, directions, anchorX, anchorY);
  const delta = getSpringDelta(direction);
  const mechanismX = anchorX + delta.x;
  const mechanismY = anchorY + delta.y;
  if (mechanismX < 0 || mechanismX >= columns || mechanismY < 0 || mechanismY >= rows) {
    return undefined;
  }
  if (isOrientedSpring && map[mechanismY]?.[mechanismX] !== ".") return undefined;
  if (isLegacySpring && map[mechanismY]?.[mechanismX] !== "M") return undefined;

  return {
    anchorX,
    anchorY,
    kind: "spring",
    direction,
  };
}

/**
 * Gets a hammer or spring render layout when the current tile is its anchor.
 */
function getMultiCellElementLayout(
  map: string[],
  directions: string[],
  x: number,
  y: number,
  columns: number,
  rows: number,
): MultiCellElementLayout | undefined {
  return (
    getHammerLayoutAt(map, directions, x, y, columns, rows) ??
    getSpringLayoutAt(map, directions, x, y, columns, rows)
  );
}

/**
 * Identifies tile markers that are drawn as a single multi-cell sprite.
 */
function isMultiCellElementMarker(char: string): boolean {
  return (
    char === "M" ||
    HAMMER_MARKERS.includes(char as (typeof HAMMER_MARKERS)[number]) ||
    SPRING_MARKERS.includes(char as (typeof SPRING_MARKERS)[number])
  );
}

/**
 * Matches the game's spring sprite orientation.
 */
function getSpringSpriteTransform(direction: Direction): string {
  switch (direction) {
    case "right":
      return "none";
    case "left":
      return "scaleX(-1)";
    case "up":
      return "rotate(-90deg)";
    case "down":
      return "rotate(90deg)";
  }
}

/**
 * Reports whether this cell is the anchor of a rotatable placed element.
 */
function isRotatableAnchor(
  map: string[],
  x: number,
  y: number,
  columns: number,
  rows: number,
): boolean {
  const char = map[y]?.[x] ?? ".";
  if (HAMMER_MARKERS.includes(char as (typeof HAMMER_MARKERS)[number])) {
    return isHammerCenterAt(map, x, y, columns, rows);
  }
  if (char === "M") {
    return map[y]?.[x + 1] === "M" || map[y + 1]?.[x] === "M";
  }
  return ROTATABLE_CHARS.has(char);
}

/**
 * Detects a placed object's anchor, including objects that can only be deleted.
 */
function isElementAnchor(
  map: string[],
  x: number,
  y: number,
  columns: number,
  rows: number,
): boolean {
  const char = map[y]?.[x] ?? ".";
  if (char === ".") return false;
  if (HAMMER_MARKERS.includes(char as (typeof HAMMER_MARKERS)[number])) {
    return isHammerCenterAt(map, x, y, columns, rows);
  }
  if (char === "M") {
    return map[y]?.[x + 1] === "M" || map[y + 1]?.[x] === "M";
  }
  return ELEMENT_TOOL_BY_CHAR.has(char);
}

/**
 * Resolves the sprite rotation angle for an element's cardinal facing.
 */
function getDirectionRotation(direction: Direction): number {
  return { up: 0, right: 90, down: 180, left: 270 }[direction];
}

/**
 * Resolves the current orientation, including legacy marker encodings.
 */
function getCellDirection(map: string[], directions: string[], x: number, y: number): Direction {
  const marker = map[y]?.[x] ?? ".";
  const stored = getDirectionFromMarker(directions[y]?.[x]);
  if (stored) return stored;
  if (marker === "M") {
    if (map[y]?.[x + 1] === "M") return "right";
    if (map[y + 1]?.[x] === "M") return "down";
  }
  const legacy = getLegacyElementDirection(marker);
  if (legacy) return legacy;
  if (marker === "P" || marker === "V" || marker === "W" || marker === "Z") return "down";
  return "up";
}

/**
 * Stores a default orientation when placing an element and clears stale orientations.
 */
function updateDirectionsAfterPaint(
  oldMap: string[],
  newMap: string[],
  oldDirections: string[],
  row: number,
  col: number,
  char: string,
  columns: number,
  rows: number,
): string[] {
  const next = Array.from({ length: rows }, (_, y) =>
    (oldDirections[y] ?? "").padEnd(columns, ".").slice(0, columns).split(""),
  );
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      if (oldMap[y]?.[x] !== newMap[y]?.[x]) next[y]![x] = ".";
      if (
        HAMMER_MARKERS.includes(newMap[y]?.[x] as (typeof HAMMER_MARKERS)[number]) &&
        !isHammerCenterAt(newMap, x, y, columns, rows)
      ) {
        next[y]![x] = ".";
      }
    }
  }
  if (ROTATABLE_CHARS.has(char) && isRotatableAnchor(newMap, col, row, columns, rows)) {
    next[row]![col] = getDirectionMarker("up");
  }
  return next.map((line) => line.join(""));
}

/**
 * Returns a resized orientation map.
 */
function resizeDirectionMap(map: string[], columns: number, rows: number): string[] {
  return Array.from({ length: rows }, (_, row) =>
    (map[row] ?? "").padEnd(columns, ".").slice(0, columns),
  );
}

/**
 * Interactive tile palette and configurable grid for editing Tabernicle Cubicle maps.
 */
export function LevelEditorGrid({
  terrainMap,
  elementsMap,
  elementDirections,
  columns,
  rows,
  selectedTool,
  onSelectTool,
  onChangeTerrainMap,
  onChangeElementsMap,
  onChangeElementDirections,
}: LevelEditorGridProps) {
  const [painting, setPainting] = useState(false);
  const [activeLayer, setActiveLayer] = useState<EditorLayer>("terrain");

  const applyAt = (row: number, col: number) => {
    if (activeLayer === "terrain") {
      onChangeTerrainMap(paintTerrainCell(terrainMap, row, col, selectedTool, columns, rows));
    } else {
      const nextElements = paintCell(
        elementsMap,
        elementDirections,
        row,
        col,
        selectedTool,
        columns,
        rows,
      );
      onChangeElementsMap(nextElements);
      onChangeElementDirections(
        updateDirectionsAfterPaint(
          elementsMap,
          nextElements,
          elementDirections,
          row,
          col,
          selectedTool,
          columns,
          rows,
        ),
      );
    }
  };
  const rotateAt = (row: number, col: number) => {
    const directions = resizeDirectionMap(elementDirections, columns, rows).map((line) =>
      line.split(""),
    );
    const currentDirection = getCellDirection(
      elementsMap,
      directions.map((line) => line.join("")),
      col,
      row,
    );
    const nextDirection = rotateElementDirection(directions[row]?.[col], currentDirection);
    directions[row]![col] = getDirectionMarker(nextDirection);
    onChangeElementDirections(directions.map((line) => line.join("")));
  };
  const deleteAt = (row: number, col: number) => {
    const nextElements = paintCell(elementsMap, elementDirections, row, col, ".", columns, rows);
    onChangeElementsMap(nextElements);
    onChangeElementDirections(
      updateDirectionsAfterPaint(
        elementsMap,
        nextElements,
        elementDirections,
        row,
        col,
        ".",
        columns,
        rows,
      ),
    );
  };
  const tools = activeLayer === "terrain" ? TERRAIN_TOOLS : ELEMENT_TOOLS;

  return (
    <div
      className="space-y-3"
      onPointerUp={() => setPainting(false)}
      onPointerLeave={() => setPainting(false)}
    >
      <div className="flex gap-2" role="tablist" aria-label="Capas del nivel">
        {(["terrain", "elements"] as const).map((layer) => (
          <button
            key={layer}
            type="button"
            role="tab"
            aria-selected={activeLayer === layer}
            onClick={() => {
              setActiveLayer(layer);
              onSelectTool(layer === "terrain" ? "#" : "P");
            }}
            className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${
              activeLayer === layer
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground hover:border-primary"
            }`}
          >
            {layer === "terrain" ? "1. Terreno" : "2. Elementos"}
          </button>
        ))}
      </div>
      <div
        className="flex flex-wrap gap-1.5"
        role="toolbar"
        aria-label={
          activeLayer === "terrain" ? "Herramientas de terreno" : "Herramientas de elementos"
        }
      >
        {tools.map((tool) => {
          const active = selectedTool === tool.char;
          return (
            <button
              key={tool.char}
              type="button"
              onClick={() => onSelectTool(tool.char)}
              className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:border-primary"
              }`}
            >
              <LevelEditorIcon
                char={tool.char}
                direction={
                  ["H", "I", "J", "K", "U", "R", "L", "D", "M"].includes(tool.char)
                    ? "right"
                    : undefined
                }
                className={
                  ["H", "I", "J", "K", "U", "R", "L", "D", "M"].includes(tool.char)
                    ? "h-4 w-8"
                    : "h-5 w-5"
                }
              />
              <span>{tool.label}</span>
            </button>
          );
        })}
      </div>

      <div className="overflow-x-auto rounded-lg border border-border bg-stone-950 p-2">
        <div
          className="grid select-none gap-0.5"
          style={{
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            minWidth: `${Math.max(GRID_COLS * 26, columns * 26)}px`,
          }}
        >
          {Array.from({ length: rows }).map((_, r) => {
            return Array.from({ length: columns }).map((__, c) => {
              const elementChar = getDisplayChar(
                terrainMap,
                elementsMap,
                elementDirections,
                r,
                c,
                columns,
              );
              const directChar = elementsMap[r]?.[c] ?? ".";
              const terrainChar = (terrainMap[r] ?? "").padEnd(columns, ".")[c] ?? ".";
              const terrainTool = TERRAIN_TOOL_BY_CHAR.get(terrainChar) ?? TERRAIN_TOOLS[1]!;
              const elementTool =
                elementChar === "." ? undefined : ELEMENT_TOOL_BY_CHAR.get(elementChar);
              const multiCellLayout = getMultiCellElementLayout(
                elementsMap,
                elementDirections,
                c,
                r,
                columns,
                rows,
              );
              const isMultiCellAnchor = Boolean(multiCellLayout);
              const showInlineElement =
                elementTool &&
                directChar !== "." &&
                !multiCellLayout &&
                !isMultiCellElementMarker(directChar);
              const isAnchor =
                activeLayer === "elements" && isElementAnchor(elementsMap, c, r, columns, rows);
              const rotatable = isAnchor && Boolean(elementTool?.rotatable);
              const direction = isAnchor
                ? getCellDirection(elementsMap, elementDirections, c, r)
                : undefined;
              const cellLabel = elementTool
                ? `${terrainTool.label}, ${elementTool.label}${
                    direction ? ` orientado ${direction}` : ""
                  }`
                : terrainTool.label;
              return (
                <div
                  key={`${r}-${c}`}
                  className={`relative aspect-square ${isMultiCellAnchor ? "z-10" : ""}`}
                >
                  <button
                    type="button"
                    aria-label={`Fila ${r + 1}, columna ${c + 1}: ${cellLabel}`}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      setPainting(true);
                      applyAt(r, c);
                    }}
                    onPointerEnter={() => {
                      if (
                        painting &&
                        activeLayer === "elements" &&
                        selectedTool !== "H" &&
                        selectedTool !== "U"
                      ) {
                        applyAt(r, c);
                      }
                    }}
                    className={`flex h-full w-full items-center justify-center rounded-sm text-xs leading-none transition-transform hover:scale-105 ${terrainTool.cellClass}`}
                  >
                    {showInlineElement ? (
                      <LevelEditorIcon
                        char={elementChar}
                        direction={direction}
                        className="h-full w-full p-0.5"
                      />
                    ) : !elementTool ? (
                      <LevelEditorIcon char={terrainChar} className="h-full w-full" />
                    ) : null}
                  </button>
                  {isMultiCellAnchor && multiCellLayout && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute z-0"
                      style={{
                        left:
                          multiCellLayout.kind === "hammer" ||
                          multiCellLayout.direction === "up" ||
                          multiCellLayout.direction === "down"
                            ? "calc(-50% - 0.0625rem)"
                            : multiCellLayout.direction === "left"
                              ? "calc(-100% - 0.125rem)"
                              : "0",
                        top:
                          multiCellLayout.kind === "hammer" ||
                          multiCellLayout.direction === "right" ||
                          multiCellLayout.direction === "left"
                            ? "0"
                            : multiCellLayout.direction === "up"
                              ? "calc(-50% - 0.0625rem)"
                              : "calc(50% + 0.0625rem)",
                        width: "calc(200% + 0.125rem)",
                        height: "100%",
                        transform:
                          multiCellLayout.kind === "hammer"
                            ? `rotate(${getDirectionRotation(multiCellLayout.direction) - 90}deg)`
                            : getSpringSpriteTransform(multiCellLayout.direction),
                      }}
                    >
                      {multiCellLayout.kind === "hammer" ? (
                        <img
                          src="/tabernicle-cubicle/sprites/hammer.png"
                          alt=""
                          className="h-full w-full object-fill [image-rendering:pixelated]"
                        />
                      ) : (
                        <span
                          className="block h-full w-full"
                          style={{
                            backgroundImage: "url('/tabernicle-cubicle/sprites/spring.png')",
                            backgroundPosition: "left top",
                            backgroundRepeat: "no-repeat",
                            backgroundSize: "200% 300%",
                            imageRendering: "pixelated",
                          }}
                        />
                      )}
                    </span>
                  )}
                  {isAnchor && (
                    <>
                      {rotatable && (
                        <button
                          type="button"
                          aria-label={`Rotar ${elementTool?.label ?? "elemento"} en fila ${r + 1}, columna ${c + 1}`}
                          title={`Dirección actual: ${direction}`}
                          onPointerDown={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation();
                            rotateAt(r, c);
                          }}
                          className="absolute left-0 top-0 z-10 flex h-3.5 w-3.5 items-center justify-center rounded-br bg-sky-700 text-white shadow"
                        >
                          <RotateCw className="h-2.5 w-2.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Eliminar ${elementTool?.label ?? "elemento"} en fila ${r + 1}, columna ${c + 1}`}
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation();
                          deleteAt(r, c);
                        }}
                        className="absolute right-0 top-0 z-10 flex h-3.5 w-3.5 items-center justify-center rounded-bl bg-red-700 text-white shadow"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </button>
                    </>
                  )}
                </div>
              );
            });
          })}
        </div>
      </div>
    </div>
  );
}
