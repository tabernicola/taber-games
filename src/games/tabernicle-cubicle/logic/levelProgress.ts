export const TUTORIAL_LEVEL_COUNT = 3;
const MAX_LEVEL_KEY = "tabernicle_max_level";
const COMPLETED_LEVELS_KEY = "tabernicle_completed_levels";

export type LevelGroup = "tutorial" | "world";

export interface LevelRange {
  start: number;
  end: number;
}

/** Returns the index range occupied by an available island. */
export function getGroupRange(group: LevelGroup, levelCount: number): LevelRange {
  const tutorialEnd = Math.min(TUTORIAL_LEVEL_COUNT, levelCount);
  return group === "tutorial"
    ? { start: 0, end: tutorialEnd }
    : { start: tutorialEnd, end: levelCount };
}

/** Formats a zero-based global level index as island-level. */
export function getLevelLabel(levelIndex: number): string {
  return levelIndex < TUTORIAL_LEVEL_COUNT
    ? `1-${levelIndex + 1}`
    : `2-${levelIndex - TUTORIAL_LEVEL_COUNT + 1}`;
}

/** Finds the island containing a global level index. */
export function getLevelGroup(levelIndex: number): LevelGroup {
  return levelIndex < TUTORIAL_LEVEL_COUNT ? "tutorial" : "world";
}

/** Determines whether a victory advances within an island or returns to the map. */
export function getLevelAdvance(
  levelIndex: number,
  levelCount: number,
  levelEndExclusive?: number,
): "map" | "next" | "game_completed" {
  const nextIndex = levelIndex + 1;
  if (levelEndExclusive !== undefined && nextIndex >= levelEndExclusive) return "map";
  return nextIndex >= levelCount ? "game_completed" : "next";
}

/** Checks that every level in a non-empty island has been completed. */
export function isGroupCompleted(completed: readonly number[], range: LevelRange): boolean {
  return (
    range.end > range.start &&
    Array.from({ length: range.end - range.start }, (_, offset) => range.start + offset).every(
      (index) => completed.includes(index),
    )
  );
}

/** Reads validated completion indices, migrating the previous unlocked-level counter if needed. */
export function readCompletedLevels(): number[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(COMPLETED_LEVELS_KEY);
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return [
          ...new Set(
            parsed.filter(
              (index): index is number =>
                typeof index === "number" && Number.isSafeInteger(index) && index >= 0,
            ),
          ),
        ];
      }
      console.warn("Invalid Tabernicle Cubicle completion data; using legacy progress.");
    }
  } catch (error) {
    console.warn(
      "Could not read Tabernicle Cubicle completion data; using legacy progress.",
      error,
    );
  }
  try {
    const raw = localStorage.getItem(MAX_LEVEL_KEY);
    const unlocked = raw !== null && /^\d+$/.test(raw) ? Number(raw) : 1;
    const completedCount = Number.isSafeInteger(unlocked)
      ? Math.max(0, Math.min(10_000, unlocked - 1))
      : 0;
    return Array.from({ length: completedCount }, (_, index) => index);
  } catch (error) {
    console.warn("Could not read legacy Tabernicle Cubicle progress.", error);
    return [];
  }
}

/** Persists exact completions and keeps the legacy unlocked-level counter compatible. */
export function saveCompletedLevels(completed: readonly number[], levelIndex: number): void {
  if (typeof localStorage === "undefined") {
    console.warn("Could not save Tabernicle Cubicle progress: localStorage is unavailable.");
    return;
  }
  try {
    localStorage.setItem(COMPLETED_LEVELS_KEY, JSON.stringify(completed));
    const raw = localStorage.getItem(MAX_LEVEL_KEY);
    const previous = raw !== null && /^\d+$/.test(raw) ? Number(raw) : 1;
    const max = Number.isSafeInteger(previous) ? previous : 1;
    localStorage.setItem(MAX_LEVEL_KEY, String(Math.max(max, levelIndex + 2)));
  } catch (error) {
    console.warn("Could not save Tabernicle Cubicle progress; it will remain in memory.", error);
  }
}
