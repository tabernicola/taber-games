import { useState } from "react";
import { GRID_COLS } from "../logic/types";
import { getSpringMarkerDelta, SPRING_MARKERS } from "../logic/springs";
import { HAMMER_MARKERS } from "../logic/types";

interface TileTool {
  char: string;
  label: string;
  symbol: string;
  cellClass: string;
}

const TERRAIN_TOOLS: TileTool[] = [
  { char: "#", label: "Muro", symbol: "🧱", cellClass: "bg-stone-700 text-stone-200" },
  { char: ".", label: "Suelo", symbol: "·", cellClass: "bg-amber-950/40 text-stone-500" },
  { char: "~", label: "Lava", symbol: "🔥", cellClass: "bg-orange-600/80 text-yellow-100" },
  { char: "S", label: "Suelo rocoso", symbol: "🧊", cellClass: "bg-stone-600 text-stone-200" },
];
const LEGACY_SPRING_TOOL: TileTool = {
  char: "M",
  label: "Muelle",
  symbol: "🌀",
  cellClass: "bg-yellow-800 text-yellow-100",
};
const ELEMENT_TOOLS: TileTool[] = [
  { char: ".", label: "Borrar elemento", symbol: "⌫", cellClass: "bg-stone-800 text-stone-300" },
  { char: "V", label: "Volcán de bolas", symbol: "🌋", cellClass: "bg-red-800 text-amber-200" },
  { char: "W", label: "Volcán de runners", symbol: "🌋🏃", cellClass: "bg-blue-800 text-cyan-100" },
  { char: "P", label: "Taber", symbol: "🧔", cellClass: "bg-amber-500 text-stone-950" },
  { char: "E", label: "Anillo", symbol: "🪙", cellClass: "bg-amber-700 text-amber-100" },
  { char: "B", label: "Bloque", symbol: "🪨", cellClass: "bg-stone-500 text-stone-100" },
  { char: "C", label: "Bola", symbol: "👾", cellClass: "bg-rose-700 text-rose-100" },
  { char: "N", label: "Runner", symbol: "🏃", cellClass: "bg-orange-700 text-orange-100" },
  { char: "R", label: "Muelle →", symbol: "🌀", cellClass: "bg-yellow-800 text-yellow-100" },
  { char: "L", label: "Muelle ←", symbol: "🌀", cellClass: "bg-yellow-800 text-yellow-100" },
  { char: "U", label: "Muelle ↑", symbol: "🌀", cellClass: "bg-yellow-800 text-yellow-100" },
  { char: "D", label: "Muelle ↓", symbol: "🌀", cellClass: "bg-yellow-800 text-yellow-100" },
  { char: "H", label: "Martillo ↑", symbol: "🔨", cellClass: "bg-orange-800 text-orange-100" },
  { char: "I", label: "Martillo →", symbol: "🔨", cellClass: "bg-orange-800 text-orange-100" },
  { char: "J", label: "Martillo ↓", symbol: "🔨", cellClass: "bg-orange-800 text-orange-100" },
  { char: "K", label: "Martillo ←", symbol: "🔨", cellClass: "bg-orange-800 text-orange-100" },
  { char: "O", label: "Montículo", symbol: "⛰️", cellClass: "bg-emerald-800 text-emerald-100" },
  LEGACY_SPRING_TOOL,
];
const TERRAIN_TOOL_BY_CHAR = new Map(TERRAIN_TOOLS.map((tool) => [tool.char, tool]));
const ELEMENT_TOOL_BY_CHAR = new Map(ELEMENT_TOOLS.map((tool) => [tool.char, tool]));
interface LevelEditorGridProps {
  terrainMap: string[];
  elementsMap: string[];
  columns: number;
  rows: number;
  selectedTool: string;
  onSelectTool: (char: string) => void;
  onChangeTerrainMap: (nextMap: string[]) => void;
  onChangeElementsMap: (nextMap: string[]) => void;
}

type EditorLayer = "terrain" | "elements";

/**
 * Replaces one cell while keeping map rows at the configured width.
 */
function paintCell(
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
  const clearSpringsAt = (x: number, y: number) => {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < columns; c++) {
        const delta = getSpringMarkerDelta(cells[r]![c] ?? "");
        if (
          (delta && ((c === x && r === y) || (c + delta.x === x && r + delta.y === y))) ||
          (cells[r]![c] === "M" &&
            ((c === x && r === y) ||
              (c + 1 === x && r === y && cells[r]![c + 1] === "M") ||
              (c === x && r + 1 === y && cells[r + 1]?.[c] === "M") ||
              (c - 1 === x && r === y && cells[r]![c - 1] === "M") ||
              (c === x && r - 1 === y && cells[r - 1]?.[c] === "M")))
        ) {
          cells[r]![c] = ".";
          if (cells[r]![c + 1] === "M") cells[r]![c + 1] = ".";
          if (cells[r + 1]?.[c] === "M") cells[r + 1]![c] = ".";
          if (cells[r]![c - 1] === "M") cells[r]![c - 1] = ".";
          if (cells[r - 1]?.[c] === "M") cells[r - 1]![c] = ".";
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

  const springDelta = getSpringMarkerDelta(char);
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
  row: number,
  col: number,
  columns: number,
): string {
  const directChar = (elementsMap[row] ?? "").padEnd(columns, ".")[col] ?? ".";
  if (directChar !== ".") return directChar;
  for (const marker of SPRING_MARKERS) {
    const delta = getSpringMarkerDelta(marker);
    if (!delta) continue;
    const baseX = col - delta.x;
    const baseY = row - delta.y;
    if ((elementsMap[baseY] ?? "").padEnd(columns, ".")[baseX] === marker) return marker;
  }
  return (terrainMap[row] ?? "").padEnd(columns, ".")[col] ?? ".";
}

/**
 * Interactive tile palette and configurable grid for editing Tabernicle Cubicle maps.
 */
export function LevelEditorGrid({
  terrainMap,
  elementsMap,
  columns,
  rows,
  selectedTool,
  onSelectTool,
  onChangeTerrainMap,
  onChangeElementsMap,
}: LevelEditorGridProps) {
  const [painting, setPainting] = useState(false);
  const [activeLayer, setActiveLayer] = useState<EditorLayer>("terrain");

  const applyAt = (row: number, col: number) => {
    if (activeLayer === "terrain") {
      onChangeTerrainMap(paintTerrainCell(terrainMap, row, col, selectedTool, columns, rows));
    } else {
      onChangeElementsMap(paintCell(elementsMap, row, col, selectedTool, columns, rows));
    }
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
              onSelectTool(layer === "terrain" ? "#" : ".");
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
              <span aria-hidden="true">{tool.symbol}</span>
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
              const elementChar = getDisplayChar(elementsMap, elementsMap, r, c, columns);
              const terrainChar = (terrainMap[r] ?? "").padEnd(columns, ".")[c] ?? ".";
              const terrainTool = TERRAIN_TOOL_BY_CHAR.get(terrainChar) ?? TERRAIN_TOOLS[1]!;
              const elementTool =
                elementChar === "." ? undefined : ELEMENT_TOOL_BY_CHAR.get(elementChar);
              const cellLabel = elementTool
                ? `${terrainTool.label}, ${elementTool.label}`
                : terrainTool.label;
              return (
                <button
                  key={`${r}-${c}`}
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
                      !HAMMER_MARKERS.includes(selectedTool as (typeof HAMMER_MARKERS)[number]) &&
                      !SPRING_MARKERS.some((marker) => marker === selectedTool)
                    ) {
                      applyAt(r, c);
                    }
                  }}
                  className={`flex aspect-square items-center justify-center rounded-sm text-xs leading-none transition-transform hover:scale-105 ${terrainTool.cellClass}`}
                >
                  {elementTool ? (
                    <span className={`rounded px-0.5 ${elementTool.cellClass}`}>
                      {elementTool.symbol}
                    </span>
                  ) : (
                    terrainTool.symbol
                  )}
                </button>
              );
            });
          })}
        </div>
      </div>
    </div>
  );
}
