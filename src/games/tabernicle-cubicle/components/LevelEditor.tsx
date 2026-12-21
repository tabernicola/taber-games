import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Play, Plus, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import type { LangSlug } from "@/platform/i18n";
import { Button } from "@/components/ui/button";
import { LEVELS } from "../logic/levels";
import {
  DEFAULT_LEVEL_TIME_LIMIT_SECONDS,
  GRID_COLS,
  GRID_ROWS,
  MAX_GRID_COLS,
  MAX_GRID_ROWS,
  MIN_GRID_COLS,
  MIN_GRID_ROWS,
  type HelpTile,
  type LevelDef,
} from "../logic/types";
import {
  resetTabernicleLevel,
  createTabernicleLevelDraft,
  getNextTabernicleLevelId,
  saveTabernicleLevel,
  TABERNICLE_LEVELS_QUERY_KEY,
  useTabernicleLevels,
  validateLevelDef,
} from "../logic/levelStore";
import {
  composeLegacyMap,
  getLevelElementDirectionsMap,
  getLevelElementsMap,
  getLevelTerrainMap,
} from "../logic/levelMaps";
import { isTabernicleVisualStyleId, TABERNICLE_VISUAL_STYLES } from "../logic/visualStyles";
import { HELP_CONTROL_OPTIONS } from "../logic/helpControls";
import { LevelEditorGrid } from "./LevelEditorGrid";
import { getLevelLabel } from "../logic/levelProgress";

function cloneLevel(lvl: LevelDef): LevelDef {
  const columns = lvl.columns ?? GRID_COLS;
  const rows = lvl.rows ?? GRID_ROWS;
  const terrainMap = getLevelTerrainMap(lvl, columns, rows);
  const elementsMap = getLevelElementsMap(lvl, columns, rows);
  const elementDirections = getLevelElementDirectionsMap(lvl, columns, rows);
  return {
    ...lvl,
    name: { ...lvl.name },
    hint: {
      es: lvl.hint?.es ?? "",
      en: lvl.hint?.en ?? "",
      eu: lvl.hint?.eu ?? "",
    },
    timeLimitSeconds: lvl.timeLimitSeconds ?? DEFAULT_LEVEL_TIME_LIMIT_SECONDS,
    columns,
    rows,
    terrainMap,
    elementsMap,
    elementDirections,
    helpTiles: syncHelpTiles(terrainMap, lvl.helpTiles ?? [], columns, rows),
    map: composeLegacyMap(terrainMap, elementsMap),
  };
}

/** Keeps one localized text definition for every help-floor cell on the map. */
function syncHelpTiles(
  terrainMap: string[],
  helpTiles: HelpTile[],
  columns: number,
  rows: number,
): HelpTile[] {
  const existing = new Map(helpTiles.map((tile) => [`${tile.x},${tile.y}`, tile]));
  const synchronized: HelpTile[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      if (terrainMap[y]?.[x] !== "?") continue;
      synchronized.push(existing.get(`${x},${y}`) ?? { x, y, text: { es: "", en: "", eu: "" } });
    }
  }
  return synchronized;
}

/** Replaces one localized message while preserving the other languages. */
function updateHelpTileText(
  helpTiles: HelpTile[],
  x: number,
  y: number,
  lang: "es" | "en" | "eu",
  text: string,
): HelpTile[] {
  return helpTiles.map((tile) =>
    tile.x === x && tile.y === y ? { ...tile, text: { ...tile.text, [lang]: text } } : tile,
  );
}

/** Adds a supported control-icon marker to one localized help message. */
function appendHelpControl(
  helpTiles: HelpTile[],
  x: number,
  y: number,
  lang: "es" | "en" | "eu",
  token: string,
): HelpTile[] {
  const tile = helpTiles.find((candidate) => candidate.x === x && candidate.y === y);
  const currentText = tile?.text[lang] ?? "";
  const separator = currentText && !/\s$/.test(currentText) ? " " : "";
  return updateHelpTileText(helpTiles, x, y, lang, `${currentText}${separator}${token} `);
}

/**
 * Constrains editor dimension values to the supported map size.
 */
function clampDimension(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.floor(value)));
}

interface LevelEditorProps {
  lang: LangSlug;
}

/**
 * Admin level editor for Tabernicle Cubicle: select a stage, paint tiles,
 * edit names/hints/parameters, and save overrides to the database.
 */
export function LevelEditor({ lang }: LevelEditorProps) {
  const qc = useQueryClient();
  const { data, isFetching } = useTabernicleLevels();
  const levels = data?.levels ?? LEVELS;
  const overriddenSet = new Set(data?.overriddenIds ?? []);

  const [selectedId, setSelectedId] = useState<number>(levels[0]?.id ?? 1);
  const [draft, setDraft] = useState<LevelDef>(() => cloneLevel(levels[0] ?? LEVELS[0]!));
  const [selectedTool, setSelectedTool] = useState("#");
  const [isNewDraft, setIsNewDraft] = useState(false);

  useEffect(() => {
    const found = levels.find((l) => l.id === selectedId);
    if (found) {
      setDraft(cloneLevel(found));
      setIsNewDraft(false);
    }
  }, [selectedId, levels]);

  const saveMut = useMutation({
    mutationFn: saveTabernicleLevel,
    onSuccess: (_, savedLevel) => {
      qc.invalidateQueries({ queryKey: TABERNICLE_LEVELS_QUERY_KEY });
      setIsNewDraft(false);
      toast.success(`Nivel ${savedLevel.id} guardado.`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Error al guardar."),
  });

  const resetMut = useMutation({
    mutationFn: resetTabernicleLevel,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: TABERNICLE_LEVELS_QUERY_KEY });
      toast.success(`Nivel ${draft.id} restablecido al original.`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Error al restablecer."),
  });

  const errors = validateLevelDef(draft);
  const isOverridden = overriddenSet.has(draft.id);
  const savedStageIndex = levels.findIndex((l) => l.id === draft.id);
  const stageIndex = savedStageIndex >= 0 ? savedStageIndex + 1 : levels.length + 1;
  const displayLevels =
    isNewDraft && !levels.some((level) => level.id === draft.id) ? [...levels, draft] : levels;

  /**
   * Starts a new valid level draft without overwriting existing levels.
   */
  const createNewLevel = () => {
    const newLevel = createTabernicleLevelDraft(getNextTabernicleLevelId(levels));
    setDraft(newLevel);
    setSelectedId(newLevel.id);
    setSelectedTool("#");
    setIsNewDraft(true);
  };
  /**
   * Updates one dimension and resizes both layers while preserving in-bounds tiles.
   */
  const updateDimension = (key: "columns" | "rows", value: number) => {
    const min = key === "columns" ? MIN_GRID_COLS : MIN_GRID_ROWS;
    const max = key === "columns" ? MAX_GRID_COLS : MAX_GRID_ROWS;
    const dimension = clampDimension(value, min, max);
    setDraft((current) => {
      const columns = key === "columns" ? dimension : (current.columns ?? GRID_COLS);
      const rows = key === "rows" ? dimension : (current.rows ?? GRID_ROWS);
      const terrainMap = getLevelTerrainMap(current, columns, rows);
      const elementsMap = getLevelElementsMap(current, columns, rows);
      const elementDirections = getLevelElementDirectionsMap(current, columns, rows);
      return {
        ...current,
        columns,
        rows,
        terrainMap,
        elementsMap,
        elementDirections,
        helpTiles: syncHelpTiles(terrainMap, current.helpTiles ?? [], columns, rows),
        map: composeLegacyMap(terrainMap, elementsMap),
      };
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
      <aside className="space-y-1.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Niveles ({displayLevels.length})
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isFetching}
            onClick={createNewLevel}
            aria-label="Crear nivel nuevo"
          >
            <Plus className="h-4 w-4" />
            Nuevo
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5 lg:grid-cols-1">
          {displayLevels.map((lvl, index) => {
            const active = lvl.id === selectedId;
            const custom = overriddenSet.has(lvl.id) || (isNewDraft && lvl.id === draft.id);
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setSelectedId(lvl.id)}
                className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                  active
                    ? "border-primary bg-primary/15 text-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-primary/60"
                }`}
              >
                <span className="truncate font-medium">
                  {getLevelLabel(index)} · #{lvl.id} {lvl.name.es.replace(/^Fase \d+:\s*/i, "")}
                </span>
                {custom && (
                  <span className="ml-1.5 shrink-0 rounded bg-primary/20 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                    {isNewDraft && lvl.id === draft.id ? "Nuevo" : "Editado"}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </aside>

      <div className="min-w-0 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg text-foreground">
            Nivel {getLevelLabel(stageIndex - 1)} · ID #{draft.id}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {isNewDraft ? (
              <Button type="button" variant="outline" size="sm" disabled>
                <Play className="h-4 w-4" />
                Guarda para probar
              </Button>
            ) : (
              <Button asChild variant="outline" size="sm">
                <Link
                  to="/$lang/tabernicle-cubicle/play"
                  params={{ lang }}
                  search={{ stage: stageIndex }}
                >
                  <Play className="h-4 w-4" />
                  Probar nivel
                </Link>
              </Button>
            )}
            {isOverridden && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={resetMut.isPending}
                onClick={() => resetMut.mutate(draft.id)}
              >
                <RotateCcw className="h-4 w-4" />
                Restablecer original
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              disabled={errors.length > 0 || saveMut.isPending}
              onClick={() => saveMut.mutate(draft)}
            >
              <Save className="h-4 w-4" />
              {saveMut.isPending ? "Guardando…" : "Guardar nivel"}
            </Button>
          </div>
        </div>

        {errors.length > 0 && (
          <div className="rounded-lg border border-destructive/60 bg-destructive/10 p-3 text-xs text-destructive">
            <ul className="list-disc space-y-1 pl-4">
              {errors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2">
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-muted-foreground">Ancho (columnas)</span>
            <input
              type="number"
              min={MIN_GRID_COLS}
              max={MAX_GRID_COLS}
              value={draft.columns ?? GRID_COLS}
              onChange={(event) =>
                updateDimension("columns", Number(event.target.value) || MIN_GRID_COLS)
              }
              className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-muted-foreground">Alto (filas)</span>
            <input
              type="number"
              min={MIN_GRID_ROWS}
              max={MAX_GRID_ROWS}
              value={draft.rows ?? GRID_ROWS}
              onChange={(event) =>
                updateDimension("rows", Number(event.target.value) || MIN_GRID_ROWS)
              }
              className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm"
            />
          </label>
        </div>

        <label className="block space-y-1 rounded-xl border border-border bg-card p-4 text-xs">
          <span className="font-semibold text-muted-foreground">Estilo visual del nivel</span>
          <select
            value={draft.visualStyleId ?? "classic"}
            onChange={(event) => {
              const styleId = event.target.value;
              if (isTabernicleVisualStyleId(styleId)) {
                setDraft((current) => ({ ...current, visualStyleId: styleId }));
              }
            }}
            className="w-full rounded-md border border-input bg-background px-2.5 py-2 text-sm"
          >
            {Object.entries(TABERNICLE_VISUAL_STYLES).map(([styleId, style]) => (
              <option key={styleId} value={styleId}>
                {style.label}
              </option>
            ))}
          </select>
        </label>

        <LevelEditorGrid
          terrainMap={draft.terrainMap ?? []}
          elementsMap={draft.elementsMap ?? []}
          elementDirections={draft.elementDirections ?? []}
          columns={draft.columns ?? GRID_COLS}
          rows={draft.rows ?? GRID_ROWS}
          selectedTool={selectedTool}
          onSelectTool={setSelectedTool}
          onChangeTerrainMap={(terrainMap) =>
            setDraft((prev) => ({
              ...prev,
              terrainMap,
              helpTiles: syncHelpTiles(
                terrainMap,
                prev.helpTiles ?? [],
                prev.columns ?? GRID_COLS,
                prev.rows ?? GRID_ROWS,
              ),
              map: composeLegacyMap(terrainMap, prev.elementsMap ?? []),
            }))
          }
          onChangeElementsMap={(elementsMap) =>
            setDraft((prev) => ({
              ...prev,
              elementsMap,
              map: composeLegacyMap(prev.terrainMap ?? [], elementsMap),
            }))
          }
          onChangeElementDirections={(elementDirections) =>
            setDraft((prev) => ({ ...prev, elementDirections }))
          }
        />

        <section className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Textos de las casillas de ayuda
            </h3>
            <p className="text-xs text-muted-foreground">
              El jugador verá el mensaje al situarse sobre cada casilla marcada con ?.
            </p>
          </div>
          {(draft.helpTiles ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Coloca primero una casilla de ayuda en la capa Terreno.
            </p>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {(draft.helpTiles ?? []).map((tile) => (
                <fieldset
                  key={`${tile.x},${tile.y}`}
                  className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-3"
                >
                  <legend className="px-1 text-xs font-semibold text-amber-200">
                    Fila {tile.y + 1}, columna {tile.x + 1}
                  </legend>
                  {(["es", "en", "eu"] as const).map((code) => (
                    <label key={code} className="space-y-1 text-xs">
                      <span className="font-semibold uppercase text-muted-foreground">
                        Ayuda ({code})
                      </span>
                      <textarea
                        rows={3}
                        value={tile.text[code]}
                        onChange={(event) =>
                          setDraft((current) => ({
                            ...current,
                            helpTiles: updateHelpTileText(
                              current.helpTiles ?? [],
                              tile.x,
                              tile.y,
                              code,
                              event.target.value,
                            ),
                          }))
                        }
                        className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs"
                      />
                      <div className="flex flex-wrap gap-1">
                        {HELP_CONTROL_OPTIONS.map((control) => (
                          <button
                            key={control.id}
                            type="button"
                            onClick={() =>
                              setDraft((current) => ({
                                ...current,
                                helpTiles: appendHelpControl(
                                  current.helpTiles ?? [],
                                  tile.x,
                                  tile.y,
                                  code,
                                  control.token,
                                ),
                              }))
                            }
                            className="rounded border border-border bg-background px-1.5 py-1 text-[10px] font-semibold text-foreground hover:border-primary"
                            title={`Insertar control: ${control.label}`}
                          >
                            {control.label}
                          </button>
                        ))}
                      </div>
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>
          )}
        </section>

        <div className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-3">
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-muted-foreground">Máx. bolas</span>
            <input
              type="number"
              min={0}
              max={20}
              value={draft.maxBalls ?? draft.maxCreatures}
              onChange={(e) =>
                setDraft((p) => ({ ...p, maxBalls: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-muted-foreground">Máx. runners</span>
            <input
              type="number"
              min={0}
              max={20}
              value={draft.maxRunners ?? draft.maxCreatures}
              onChange={(e) =>
                setDraft((p) => ({ ...p, maxRunners: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-muted-foreground">Máx. bombas</span>
            <input
              type="number"
              min={0}
              max={20}
              value={draft.maxBombs ?? draft.maxCreatures}
              onChange={(e) =>
                setDraft((p) => ({ ...p, maxBombs: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-muted-foreground">Máx. gólems</span>
            <input
              type="number"
              min={0}
              max={20}
              value={draft.maxGolems ?? 0}
              onChange={(e) =>
                setDraft((p) => ({ ...p, maxGolems: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-muted-foreground">Cooldown volcán (s)</span>
            <input
              type="number"
              min={1}
              max={60}
              value={draft.volcanoCooldown}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  volcanoCooldown: Math.max(1, Number(e.target.value) || 1),
                }))
              }
              className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-muted-foreground">Tiempo límite (s)</span>
            <input
              type="number"
              min={10}
              max={600}
              value={draft.timeLimitSeconds ?? DEFAULT_LEVEL_TIME_LIMIT_SECONDS}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  timeLimitSeconds: Math.max(10, Number(e.target.value) || 10),
                }))
              }
              className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm"
            />
          </label>
        </div>

        <div className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-3">
          {(["es", "en", "eu"] as const).map((code) => (
            <div key={code} className="space-y-2">
              <label className="block space-y-1 text-xs">
                <span className="font-semibold uppercase text-muted-foreground">
                  Nombre ({code})
                </span>
                <input
                  type="text"
                  value={draft.name[code]}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, name: { ...p.name, [code]: e.target.value } }))
                  }
                  className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-semibold uppercase text-muted-foreground">
                  Pista ({code})
                </span>
                <textarea
                  rows={2}
                  value={draft.hint?.[code] ?? ""}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      hint: {
                        es: p.hint?.es ?? "",
                        en: p.hint?.en ?? "",
                        eu: p.hint?.eu ?? "",
                        [code]: e.target.value,
                      },
                    }))
                  }
                  className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs"
                />
              </label>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
