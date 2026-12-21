import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import type { LangSlug } from "@/platform/i18n";
import type { Direction } from "../logic/types";
import {
  resumeIslandSelectMusic,
  startIslandSelectMusic,
  stopIslandSelectMusic,
  unlockAudio,
} from "../logic/audio";
import { TouchControls } from "./TouchControls";
import {
  GROUP_ISLANDS,
  getBridgePath,
  getBridgePathLength,
  getNextMapNode,
  getNodeCoords,
  type MapNodeId,
} from "../logic/levelMapData";
import { drawIslandMap } from "../logic/levelMapRenderer";
import type { LevelGroup } from "../logic/levelProgress";

export interface LevelMapProps {
  lang: LangSlug;
  tutorialCompleted: boolean;
  worldCompleted: boolean;
  initialGroup?: LevelGroup | null;
  onConfirmGroup: (group: LevelGroup) => void;
}

const MAX_UNLOCKED_GROUP = 1;
const WALK_SPEED_PX_PER_SEC = 320;

const copy = {
  es: {
    title: "Archipiélago de Taber",
    subtitle: "Desde la Salida: → Isla 1 o ↑ Isla 2",
    island: "Isla",
    start: "Salida",
    locked: "Bloqueado",
    completed: "Completado",
    enter: "Entrar",
    controls: "Flechas / WASD: mover entre islas · Espacio / Fuego / Clic: entrar",
  },
  en: {
    title: "Taber Archipelago",
    subtitle: "From Start: → Island 1 or ↑ Island 2",
    island: "Island",
    start: "Start",
    locked: "Locked",
    completed: "Completed",
    enter: "Enter",
    controls: "Arrows / WASD: travel islands · Space / Fire / Click: enter",
  },
  eus: {
    title: "Taber Artxipelagoa",
    subtitle: "Irteeratik: → 1. uhartea edo ↑ 2. uhartea",
    island: "Uhartea",
    start: "Irteera",
    locked: "Blokeatuta",
    completed: "Osatuta",
    enter: "Sartu",
    controls: "Geziak / WASD: irletatik mugitu · Zuriunea / Sua / Klik: sartu",
  },
} as const;

/** Displays the island map and lets players choose an available group. */
export function LevelMap({
  lang,
  tutorialCompleted,
  worldCompleted,
  initialGroup,
  onConfirmGroup,
}: LevelMapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const initialNode: MapNodeId =
    initialGroup === "tutorial" ? 0 : initialGroup === "world" ? 1 : "start";
  const [currentNode, setCurrentNode] = useState<MapNodeId>(initialNode);
  const currentNodeRef = useRef<MapNodeId>(initialNode);
  const transitionRef = useRef<{
    from: MapNodeId;
    to: MapNodeId;
    startMs: number;
    durationMs: number;
  }>({
    from: initialNode,
    to: initialNode,
    startMs: 0,
    durationMs: 0,
  });
  const cameraRef = useRef({ cameraX: 0, worldWidth: 1360, height: 600 });
  const playerImageRef = useRef<HTMLImageElement | null>(null);
  const islandImagesRef = useRef<Array<HTMLImageElement | null>>([]);
  const text = copy[lang];

  const moveToNode = useCallback((nextNode: MapNodeId) => {
    resumeIslandSelectMusic();
    const prev = currentNodeRef.current;
    if (nextNode === prev) return;
    const { worldWidth, height } = cameraRef.current;
    const pathLength = getBridgePathLength(getBridgePath(prev, nextNode, worldWidth, height));
    const durationMs = Math.max(120, (pathLength / WALK_SPEED_PX_PER_SEC) * 1000);
    currentNodeRef.current = nextNode;
    transitionRef.current = { from: prev, to: nextNode, startMs: performance.now(), durationMs };
    setCurrentNode(nextNode);
  }, []);

  const moveSelection = useCallback(
    (direction: Direction) => {
      const next = getNextMapNode(currentNodeRef.current, direction, MAX_UNLOCKED_GROUP);
      moveToNode(next);
    },
    [moveToNode],
  );

  const confirmNode = useCallback(
    (node: MapNodeId) => {
      if (node === 0 || node === 1) {
        stopIslandSelectMusic();
        unlockAudio();
        onConfirmGroup(node === 0 ? "tutorial" : "world");
      }
    },
    [onConfirmGroup],
  );

  const confirmSelection = useCallback(() => {
    confirmNode(currentNodeRef.current);
  }, [confirmNode]);

  useEffect(() => {
    startIslandSelectMusic();
    return stopIslandSelectMusic;
  }, []);

  useEffect(() => {
    const image = new Image();
    image.src = "/tabernicle-cubicle/sprites/taber-128x128.png";
    playerImageRef.current = image;
    islandImagesRef.current = [0, 1, 2].map((index) => {
      const islandImage = new Image();
      islandImage.src = `/tabernicle-cubicle/sprites/isles/isle-${index}.png`;
      return islandImage;
    });
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (
        (event.key === " " || event.key === "Enter") &&
        event.target instanceof HTMLButtonElement
      ) {
        return;
      }
      if (event.key === "ArrowUp" || key === "w") {
        event.preventDefault();
        moveSelection("up");
      } else if (event.key === "ArrowDown" || key === "s") {
        event.preventDefault();
        moveSelection("down");
      } else if (event.key === "ArrowLeft" || key === "a") {
        event.preventDefault();
        moveSelection("left");
      } else if (event.key === "ArrowRight" || key === "d") {
        event.preventDefault();
        moveSelection("right");
      } else if (
        event.key === " " ||
        event.key === "Enter" ||
        key === "j" ||
        key === "k" ||
        event.key === "Shift"
      ) {
        event.preventDefault();
        confirmSelection();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [confirmSelection, moveSelection]);

  useEffect(() => {
    let frameId = 0;
    const completedGroups = [tutorialCompleted, worldCompleted];

    const renderFrame = (nowMs: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const { from, to, startMs, durationMs } = transitionRef.current;
        const progress =
          from === to || durationMs <= 0 ? 1 : Math.min(1, (nowMs - startMs) / durationMs);
        cameraRef.current = drawIslandMap({
          canvas,
          islandImages: islandImagesRef.current,
          fromNode: from,
          toNode: to,
          moveProgress: progress,
          maxUnlockedGroup: MAX_UNLOCKED_GROUP,
          completedGroups,
          copy: text,
          playerImage: playerImageRef.current,
          timeSeconds: nowMs / 1000,
        });
      }
      frameId = requestAnimationFrame(renderFrame);
    };

    frameId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(frameId);
  }, [lang, text, tutorialCompleted, worldCompleted]);

  const handleCanvasClick = (event: MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = event.clientX - rect.left + cameraRef.current.cameraX;
    const clickY = event.clientY - rect.top;
    const islandHitRadius = Math.max(58, Math.min(150, cameraRef.current.height * 0.25) / 2 + 12);

    for (let i = 0; i <= MAX_UNLOCKED_GROUP; i++) {
      const coords = getNodeCoords(i, cameraRef.current.worldWidth, cameraRef.current.height);
      if (Math.hypot(clickX - coords.x, clickY - coords.y) <= islandHitRadius) {
        if (currentNodeRef.current === i) confirmNode(i);
        else moveToNode(i);
        return;
      }
    }

    const startCoords = getNodeCoords(
      "start",
      cameraRef.current.worldWidth,
      cameraRef.current.height,
    );
    if (Math.hypot(clickX - startCoords.x, clickY - startCoords.y) <= 58) {
      moveToNode("start");
    }
  };

  const selectedIsland = typeof currentNode === "number" ? GROUP_ISLANDS[currentNode] : null;
  const selectedLabel =
    selectedIsland && typeof currentNode === "number"
      ? `${text.island} ${currentNode + 1}`
      : text.start;

  return (
    <main className="tabernicle-play mx-auto max-w-5xl sm:px-4 sm:pb-16 sm:pt-4">
      <div className="tabernicle-game flex min-h-screen flex-col items-center justify-center gap-3 px-2 py-4">
        <div className="w-full max-w-4xl text-center">
          <h1
            className="text-2xl font-black uppercase tracking-wider text-amber-300 sm:text-3xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {text.title}
          </h1>
          <p className="mt-1 text-xs text-stone-400 sm:text-sm">{text.subtitle}</p>
        </div>

        <div className="tabernicle-board relative w-full max-w-4xl overflow-hidden rounded-2xl border-4 border-amber-900/60 bg-stone-950 shadow-2xl shadow-amber-950/40">
          <canvas
            ref={canvasRef}
            width={960}
            height={560}
            onClick={handleCanvasClick}
            className="block w-full cursor-pointer"
            style={{ height: "min(560px, max(420px, 84dvh))" }}
            aria-label={text.title}
          />
        </div>

        <div className="sr-only">
          <p aria-live="polite">{selectedLabel}</p>
          <ul>
            {GROUP_ISLANDS.map((island, index) => {
              const completed = index === 0 ? tutorialCompleted : index === 1 && worldCompleted;
              const status = completed
                ? text.completed
                : index <= MAX_UNLOCKED_GROUP
                  ? text.enter
                  : text.locked;
              return (
                <li key={island.id}>
                  {text.island} {index + 1} — {status}
                </li>
              );
            })}
          </ul>
        </div>

        {selectedIsland && (
          <button
            type="button"
            onClick={confirmSelection}
            className="rounded-xl border-2 border-amber-400 bg-amber-600 px-6 py-2 text-sm font-black uppercase tracking-wider text-white shadow-lg transition hover:bg-amber-500 active:scale-95"
          >
            {text.enter}: {selectedLabel}
          </button>
        )}

        <TouchControls
          onDirectionChange={(direction) => {
            if (direction) moveSelection(direction);
          }}
          onFire={confirmSelection}
          onClub={confirmSelection}
        />
        <p className="hidden text-center text-xs text-stone-400 sm:block">{text.controls}</p>
      </div>
    </main>
  );
}
