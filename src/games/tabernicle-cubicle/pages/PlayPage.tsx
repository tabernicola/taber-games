import { useCallback, useRef, useState } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { TabernicleGame, type GroupCompletion } from "../components/TabernicleGame";
import { LevelMap } from "../components/LevelMap";
import { useI18n } from "@/platform/i18n";
import { LEVELS } from "../logic/levels";
import { useTabernicleLevels } from "../logic/levelStore";
import {
  getGroupRange,
  getLevelGroup,
  isGroupCompleted,
  readCompletedLevels,
  saveCompletedLevels,
  type LevelGroup,
} from "../logic/levelProgress";

/** Coordinates island selection, session score and persistent level completions. */
export function PlayPage() {
  const { slug } = useI18n();
  const { stage } = useSearch({ from: "/$lang/tabernicle-cubicle/play" });
  const navigate = useNavigate();
  const { data: loadedLevels } = useTabernicleLevels();
  const levels = loadedLevels?.levels ?? LEVELS;
  const requestedStage = Number(stage);
  const directIndex =
    Number.isInteger(requestedStage) && requestedStage > 0
      ? Math.min(requestedStage - 1, levels.length - 1)
      : null;
  const [group, setGroup] = useState<LevelGroup | null>(null);
  const [lastCompletedGroup, setLastCompletedGroup] = useState<LevelGroup | null>(null);
  const [session, setSession] = useState<GroupCompletion>({ lives: 3, score: 0 });
  const [completed, setCompleted] = useState(readCompletedLevels);
  const completedRef = useRef(completed);
  const selectedGroup = directIndex !== null ? getLevelGroup(directIndex) : group;

  const handleLevelComplete = useCallback((levelIndex: number) => {
    const next = [...new Set([...completedRef.current, levelIndex])];
    completedRef.current = next;
    setCompleted(next);
    saveCompletedLevels(next, levelIndex);
  }, []);

  const handleGroupComplete = useCallback(
    (completion: GroupCompletion) => {
      setSession(completion);
      setLastCompletedGroup(selectedGroup);
      setGroup(null);
      if (directIndex !== null) {
        void navigate({
          to: "/$lang/tabernicle-cubicle/play",
          params: { lang: slug },
          search: { stage: undefined },
        });
      }
    },
    [directIndex, navigate, selectedGroup, slug],
  );

  const range = selectedGroup === null ? null : getGroupRange(selectedGroup, levels.length);

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100">
      {range === null ? (
        <LevelMap
          lang={slug}
          tutorialCompleted={isGroupCompleted(completed, getGroupRange("tutorial", levels.length))}
          worldCompleted={isGroupCompleted(completed, getGroupRange("world", levels.length))}
          initialGroup={lastCompletedGroup}
          onConfirmGroup={setGroup}
        />
      ) : (
        <main className="tabernicle-play mx-auto max-w-5xl sm:px-4 sm:pb-16 sm:pt-4">
          <TabernicleGame
            key={directIndex === null ? selectedGroup : `stage-${directIndex}`}
            lang={slug}
            initialLevel={directIndex ?? range.start}
            initialLives={session.lives}
            initialScore={session.score}
            levelEndExclusive={range.end}
            onLevelComplete={handleLevelComplete}
            onGroupComplete={handleGroupComplete}
          />
        </main>
      )}
    </div>
  );
}
