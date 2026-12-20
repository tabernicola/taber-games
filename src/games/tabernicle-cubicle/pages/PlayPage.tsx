import { useCallback, useState } from "react";
import { useSearch } from "@tanstack/react-router";
import { TabernicleGame } from "../components/TabernicleGame";
import { LevelMap, type LevelGroup } from "../components/LevelMap";
import { useI18n } from "@/platform/i18n";
import { LEVELS } from "../logic/levels";
import { useTabernicleLevels } from "../logic/levelStore";

export function PlayPage() {
  const { slug } = useI18n();
  const { stage } = useSearch({ from: "/$lang/tabernicle-cubicle/play" });
  const { data: loadedLevels } = useTabernicleLevels();
  const levels = loadedLevels?.levels ?? LEVELS;
  const requestedStage = Number(stage);
  const isDirectLevel = Number.isInteger(requestedStage) && requestedStage > 0;
  const [group, setGroup] = useState<LevelGroup | null>(null);
  const [maxUnlocked, setMaxUnlocked] = useState(() => readMaxUnlocked(levels.length));
  const tutorialEnd = Math.min(5, levels.length);
  const worldEnd = levels.length;
  const handleGroupComplete = useCallback(() => {
    setGroup(null);
    setMaxUnlocked(readMaxUnlocked(levels.length));
  }, [levels.length]);

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100">
      {isDirectLevel ? (
        <main className="tabernicle-play mx-auto max-w-5xl sm:px-4 sm:pb-16 sm:pt-4">
          <TabernicleGame
            key={`stage-${requestedStage}`}
            lang={slug}
            initialLevel={requestedStage - 1}
          />
        </main>
      ) : group === null ? (
        <LevelMap
          lang={slug}
          tutorialCompleted={maxUnlocked >= tutorialEnd}
          worldCompleted={maxUnlocked >= worldEnd}
          onConfirmGroup={setGroup}
        />
      ) : (
        <main className="tabernicle-play mx-auto max-w-5xl sm:px-4 sm:pb-16 sm:pt-4">
          <TabernicleGame
            key={group}
            lang={slug}
            initialLevel={group === "tutorial" ? 0 : tutorialEnd}
            levelEndExclusive={group === "tutorial" ? tutorialEnd : worldEnd}
            onGroupComplete={handleGroupComplete}
          />
        </main>
      )}
    </div>
  );
}

function readMaxUnlocked(levelCount: number): number {
  try {
    const stored = Number.parseInt(localStorage.getItem("tabernicle_max_level") ?? "1", 10);
    return Math.max(1, Math.min(levelCount, Number.isFinite(stored) ? stored : 1));
  } catch {
    return 1;
  }
}
