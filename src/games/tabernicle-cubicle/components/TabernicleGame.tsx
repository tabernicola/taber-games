import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { Direction, GameState } from "../logic/types";
import {
  applyTimeBonusTick,
  initLevel,
  stepGame,
  TIME_BONUS_SECONDS_PER_TICK,
  TIME_BONUS_TICK_INTERVAL_SECONDS,
  type InputState,
} from "../logic/engine";
import { advancePlayerTimers } from "../logic/engine/player-actions";
import { PLAYER_DEATH_ANIMATION_DURATION_SECONDS } from "../logic/engine/constants";
import { loadTaberImages, renderGame, type LoadedImages } from "../logic/renderer";
import {
  initMusic,
  pauseMusic,
  resumeMusic,
  setMusicUrgency,
  startMusic,
  playLevelIntro,
  stopMusic,
  playTimeBonusTick,
  tryPlayMusicOnInteraction,
} from "../logic/audio";
import { GameActions, GameStatusBar } from "./GameHud";
import { TouchControls } from "./TouchControls";
import { HowToPlayModal } from "./HowToPlayModal";
import { VictoryModal } from "./VictoryModal";
import { LEVELS } from "../logic/levels";
import { useTabernicleLevels } from "../logic/levelStore";
import { getLevelAdvance, getLevelLabel } from "../logic/levelProgress";
import { advanceHelpTileDisplay, type HelpTileDwell } from "../logic/helpTileDisplay";
import {
  createMeteorShower,
  getVisibleMeteors,
  hasPlayerMeteorHit,
  type MeteorShower,
} from "../logic/meteorShower";
import { HelpBubbleOverlay } from "./HelpBubbleOverlay";
import type { LangSlug } from "@/platform/i18n";
import "./game-layout.css";

const LEVEL_INTRO_DURATION_SECONDS = 2.0;
const PLAYER_DEATH_SCENE_DURATION_SECONDS = 3;
const SUCCESS_AUDIO_DURATION_SECONDS = 6.9;
const DAMAGE_DARKNESS_DURATION_SECONDS = 0.9;
const DAMAGE_DARKNESS_MAX_OPACITY = 0.38;

interface PlayerDeathTransition {
  remainingSeconds: number;
  finishAsGameOver: boolean;
}

interface VictoryTransition {
  elapsedSeconds: number;
  tickAccumulator: number;
  tallyDurationSeconds: number;
  durationSeconds: number;
}

export interface GroupCompletion {
  lives: number;
  score: number;
}

export interface TabernicleGameProps {
  lang: LangSlug;
  initialLevel?: number;
  initialLives?: number;
  initialScore?: number;
  levelEndExclusive?: number;
  onLevelComplete?: (levelIndex: number) => void;
  onGroupComplete?: (completion: GroupCompletion) => void;
}

/** Keeps the canvas backing store sharp on responsive and high-density displays. */
function prepareCanvasForDisplay(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
): { width: number; height: number } {
  const pixelRatio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth || canvas.width / pixelRatio;
  const height = canvas.clientHeight || canvas.height / pixelRatio;
  const pixelWidth = Math.round(width * pixelRatio);
  const pixelHeight = Math.round(height * pixelRatio);

  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;

  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  return { width, height };
}

export function TabernicleGame({
  lang,
  initialLevel = 0,
  initialLives = 3,
  initialScore = 0,
  levelEndExclusive,
  onLevelComplete,
  onGroupComplete,
}: TabernicleGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { data: loadedLevels } = useTabernicleLevels();
  const activeLevels = loadedLevels?.levels ?? LEVELS;
  const activeLevelsRef = useRef(activeLevels);
  activeLevelsRef.current = activeLevels;

  // Game state
  const [gameState, setGameState] = useState<GameState>(() =>
    initLevel(initialLevel, initialLives, initialScore, activeLevels),
  );
  const [visibleHelpText, setVisibleHelpText] = useState<string | undefined>(undefined);
  const visibleHelpTextRef = useRef<string | undefined>(undefined);
  const gameStateRef = useRef<GameState>(gameState);
  gameStateRef.current = gameState;
  const levelIntroElapsedRef = useRef(0);
  const levelMusicStartedRef = useRef(false);
  const damageDarknessRemainingRef = useRef(0);
  const playerDeathTransitionRef = useRef<PlayerDeathTransition | null>(null);
  const timeoutMeteorTransitionRef = useRef<MeteorShower | null>(null);
  const victoryTransitionRef = useRef<VictoryTransition | null>(null);
  const groupCompletionHandledRef = useRef(false);
  const helpTileDwellRef = useRef<HelpTileDwell>({ key: null, elapsedSeconds: 0 });

  // Modals
  const [helpOpen, setHelpOpen] = useState(false);

  // Input ref
  const inputRef = useRef<InputState>({
    direction: null,
    firePressed: false,
    clubPressed: false,
    directionChanged: false,
  });

  // Track previous direction to detect first press
  const prevDirectionRef = useRef<Direction | null>(null);

  // Loaded images ref
  const imagesRef = useRef<LoadedImages>({
    spritesheet: null,
    strikeSpritesheet: null,
    pushSpritesheet: null,
    deathSpritesheet: null,
    enemySpritesheet: null,
    runnerSpritesheet: null,
    bombSpritesheet: null,
    golemSpritesheet: null,
    golemKickSpritesheet: null,
    springSpritesheet: null,
    hammerSprite: null,
    lavaTexture: null,
    petrifiedRock: null,
    petrifiedRunner: null,
    petrifiedGolem: null,
    meteor: null,
    volcanoSprite: null,
    moundSprite: null,
  });

  const beginLevelIntro = useCallback((darkenScreen = false) => {
    levelIntroElapsedRef.current = 0;
    levelMusicStartedRef.current = false;
    damageDarknessRemainingRef.current = darkenScreen ? DAMAGE_DARKNESS_DURATION_SECONDS : 0;
    playerDeathTransitionRef.current = null;
    timeoutMeteorTransitionRef.current = null;
    stopMusic();
    playLevelIntro();
  }, []);

  const handleResetLevel = useCallback(() => {
    const cur = gameStateRef.current;
    const fresh = initLevel(cur.levelIndex, 3, cur.score, activeLevelsRef.current);
    gameStateRef.current = fresh;
    setGameState(fresh);
    beginLevelIntro();
  }, [beginLevelIntro]);

  const togglePause = useCallback(() => {
    const currentState = gameStateRef.current;
    if (currentState.status !== "playing" && currentState.status !== "paused") return;

    inputRef.current = {
      direction: null,
      firePressed: false,
      clubPressed: false,
      directionChanged: false,
    };
    prevDirectionRef.current = null;
    const nextStatus: GameState["status"] =
      currentState.status === "playing" ? "paused" : "playing";
    const nextState: GameState = { ...currentState, status: nextStatus };
    gameStateRef.current = nextState;
    setGameState(nextState);
    if (nextStatus === "paused") {
      pauseMusic();
    } else {
      resumeMusic();
    }
  }, []);

  // Preload Taber sprites once and play the opening level effect.
  useEffect(() => {
    imagesRef.current = loadTaberImages();
    playLevelIntro();
  }, []);

  // Stop music when the game is left, hidden, or unloaded.
  useEffect(() => {
    initMusic();

    const stopWhenHidden = () => {
      if (document.visibilityState === "hidden") {
        levelMusicStartedRef.current = false;
        stopMusic();
      }
    };
    const stopOnPageHide = () => {
      levelMusicStartedRef.current = false;
      stopMusic();
    };

    document.addEventListener("visibilitychange", stopWhenHidden);
    window.addEventListener("pagehide", stopOnPageHide);

    return () => {
      document.removeEventListener("visibilitychange", stopWhenHidden);
      window.removeEventListener("pagehide", stopOnPageHide);
      levelMusicStartedRef.current = false;
      stopMusic();
    };
  }, []);

  // Reload current stage when database level overrides finish loading
  const loadedOverrideKey = (loadedLevels?.overriddenIds ?? []).join(",");
  const lastAppliedKeyRef = useRef(loadedOverrideKey);
  useEffect(() => {
    if (loadedOverrideKey !== lastAppliedKeyRef.current) {
      lastAppliedKeyRef.current = loadedOverrideKey;
      const cur = gameStateRef.current;
      const fresh = initLevel(cur.levelIndex, cur.player.lives, cur.score, activeLevelsRef.current);
      gameStateRef.current = fresh;
      setGameState(fresh);
    }
  }, [loadedOverrideKey]);

  const isUrgencyMusic =
    gameState.status === "playing" &&
    gameState.levelTimeLimitSeconds - gameState.levelTimeSeconds <= 30;

  useEffect(() => {
    setMusicUrgency(isUrgencyMusic);
    return () => setMusicUrgency(false);
  }, [isUrgencyMusic]);

  // Keyboard controls
  useEffect(() => {
    const activeKeys = new Set<string>();

    const getDirectionFromKeys = (): Direction | null => {
      if (activeKeys.has("ArrowUp") || activeKeys.has("KeyW")) return "up";
      if (activeKeys.has("ArrowDown") || activeKeys.has("KeyS")) return "down";
      if (activeKeys.has("ArrowLeft") || activeKeys.has("KeyA")) return "left";
      if (activeKeys.has("ArrowRight") || activeKeys.has("KeyD")) return "right";
      return null;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const currentState = gameStateRef.current;
      if (e.code === "KeyP" && !e.repeat) {
        activeKeys.clear();
        togglePause();
        e.preventDefault();
        return;
      }

      if (currentState.status === "level_won" || currentState.status === "paused") return;

      if (
        e.repeat &&
        [
          "ArrowUp",
          "ArrowDown",
          "ArrowLeft",
          "ArrowRight",
          "KeyW",
          "KeyA",
          "KeyS",
          "KeyD",
        ].includes(e.code)
      ) {
        return;
      }

      // Try to start music on first interaction if autoplay was blocked
      if (gameStateRef.current.status === "playing" && levelMusicStartedRef.current) {
        tryPlayMusicOnInteraction();
      }

      // Avoid scrolling on arrow/space
      if (
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code) &&
        !["INPUT", "TEXTAREA"].includes((e.target as HTMLElement)?.tagName)
      ) {
        e.preventDefault();
      }

      activeKeys.add(e.code);

      // Fire trigger
      if (e.code === "Space" || e.code === "KeyJ" || e.code === "KeyZ") {
        inputRef.current.firePressed = true;
      }

      // Club / Garrote trigger
      if (
        e.code === "KeyK" ||
        e.code === "KeyX" ||
        e.code === "KeyC" ||
        e.code === "ShiftLeft" ||
        e.code === "ShiftRight"
      ) {
        inputRef.current.clubPressed = true;
      }

      // Quick reset on R
      if (e.code === "KeyR") {
        handleResetLevel();
      }
      inputRef.current.direction = getDirectionFromKeys();
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      activeKeys.delete(e.code);
      inputRef.current.direction = getDirectionFromKeys();
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [handleResetLevel, togglePause]);

  // Game loop
  useEffect(() => {
    let animId: number;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const displaySize = prepareCanvasForDisplay(canvas, ctx);
          const current = gameStateRef.current;
          const introActive = levelIntroElapsedRef.current < LEVEL_INTRO_DURATION_SECONDS;
          let victoryFlightProgress = 0;
          let timeoutMeteor = timeoutMeteorTransitionRef.current;

          // Step physics and state
          if (current.status === "paused") {
            // Keep simulation timers and level intro frozen while paused.
          } else if (introActive) {
            levelIntroElapsedRef.current = Math.min(
              LEVEL_INTRO_DURATION_SECONDS,
              levelIntroElapsedRef.current + dt,
            );
            if (
              levelIntroElapsedRef.current >= LEVEL_INTRO_DURATION_SECONDS &&
              current.status === "playing" &&
              !levelMusicStartedRef.current
            ) {
              levelMusicStartedRef.current = true;
              startMusic();
            }
            inputRef.current.firePressed = false;
            inputRef.current.clubPressed = false;
            inputRef.current.directionChanged = false;
          } else if (current.status === "playing") {
            const deathTransition = playerDeathTransitionRef.current;
            const meteorTransition = timeoutMeteorTransitionRef.current;
            const meteorRemaining = meteorTransition
              ? meteorTransition.durationSeconds - meteorTransition.elapsedSeconds
              : 0;
            const frameDt = Math.min(
              dt,
              deathTransition?.remainingSeconds ?? dt,
              meteorTransition ? meteorRemaining : dt,
            );
            if (deathTransition || meteorTransition) {
              inputRef.current.firePressed = false;
              inputRef.current.clubPressed = false;
              inputRef.current.directionChanged = false;
            } else {
              inputRef.current.directionChanged =
                inputRef.current.direction !== prevDirectionRef.current;
              prevDirectionRef.current = inputRef.current.direction;
            }

            // Freeze the world during the shower so only its first impact can hit Taber.
            const next = meteorTransition
              ? { ...current, player: { ...current.player } }
              : stepGame(
                  current,
                  frameDt,
                  deathTransition || meteorTransition
                    ? {
                        direction: null,
                        firePressed: false,
                        clubPressed: false,
                        directionChanged: false,
                      }
                    : inputRef.current,
                  Boolean(deathTransition || meteorTransition),
                );

            // Reset single-frame action presses
            inputRef.current.firePressed = false;
            inputRef.current.clubPressed = false;
            inputRef.current.directionChanged = false;

            if (next !== current) {
              if (deathTransition) {
                deathTransition.remainingSeconds -= frameDt;
                next.status = "playing";
                next.player.moving = false;
                if (next.player.action !== "hit") {
                  next.player.action = "hit";
                  next.player.actionTimer = 0;
                }
                if (deathTransition.remainingSeconds <= 0) {
                  playerDeathTransitionRef.current = null;
                  if (deathTransition.finishAsGameOver || next.player.lives <= 0) {
                    next.status = "game_over";
                    levelMusicStartedRef.current = false;
                    stopMusic();
                    gameStateRef.current = next;
                    setGameState(next);
                  } else {
                    const restarted = initLevel(
                      next.levelIndex,
                      next.player.lives,
                      next.score,
                      activeLevelsRef.current,
                    );
                    gameStateRef.current = restarted;
                    setGameState(restarted);
                    beginLevelIntro(true);
                  }
                } else {
                  gameStateRef.current = next;
                  setGameState(next);
                }
              } else if (meteorTransition) {
                meteorTransition.elapsedSeconds += frameDt;
                next.status = "playing";
                next.player.moving = false;
                timeoutMeteor = meteorTransition;
                if (hasPlayerMeteorHit(meteorTransition)) {
                  next.player.action = "hit";
                  next.player.actionTimer = Math.max(
                    0,
                    PLAYER_DEATH_ANIMATION_DURATION_SECONDS -
                      (meteorTransition.elapsedSeconds - meteorTransition.playerImpactSeconds),
                  );
                  next.player.invincibleTimer = 3.1;
                }
                if (meteorTransition.elapsedSeconds >= meteorTransition.durationSeconds) {
                  timeoutMeteorTransitionRef.current = null;
                  playerDeathTransitionRef.current = {
                    remainingSeconds: Math.max(
                      0.01,
                      PLAYER_DEATH_SCENE_DURATION_SECONDS -
                        (meteorTransition.elapsedSeconds - meteorTransition.playerImpactSeconds),
                    ),
                    finishAsGameOver: true,
                  };
                }
                gameStateRef.current = next;
                setGameState(next);
              } else if (
                next.status === "game_over" &&
                next.levelTimeSeconds >= next.levelTimeLimitSeconds
              ) {
                next.status = "playing";
                next.player.moving = false;
                timeoutMeteorTransitionRef.current = createMeteorShower(
                  next,
                  displaySize.width,
                  displaySize.height,
                );
                timeoutMeteor = timeoutMeteorTransitionRef.current;
                levelMusicStartedRef.current = false;
                stopMusic();
                gameStateRef.current = next;
                setGameState(next);
              } else if (next.player.lives < current.player.lives) {
                playerDeathTransitionRef.current = {
                  remainingSeconds: PLAYER_DEATH_SCENE_DURATION_SECONDS,
                  finishAsGameOver: next.status === "game_over" || next.player.lives <= 0,
                };
                next.status = "playing";
                next.player.moving = false;
                next.player.invincibleTimer = Math.max(
                  next.player.invincibleTimer,
                  PLAYER_DEATH_SCENE_DURATION_SECONDS + 0.1,
                );
                gameStateRef.current = next;
                setGameState(next);
                damageDarknessRemainingRef.current = DAMAGE_DARKNESS_DURATION_SECONDS;
              } else {
                gameStateRef.current = next;
                setGameState(next);

                if (next.status === "level_won") {
                  onLevelComplete?.(next.levelIndex);
                }
                if (next.status !== "playing") {
                  levelMusicStartedRef.current = false;
                  stopMusic();
                }
              }
            }
          } else if (current.status === "game_over" && current.player.action === "hit") {
            const next = { ...current, player: { ...current.player } };
            advancePlayerTimers(next.player, dt);
            gameStateRef.current = next;
            setGameState(next);
          } else if (current.status === "level_won") {
            if (!victoryTransitionRef.current) {
              const remainingSeconds = Math.max(
                0,
                current.levelTimeLimitSeconds - current.levelTimeSeconds,
              );
              const tallyDurationSeconds =
                Math.ceil(remainingSeconds / TIME_BONUS_SECONDS_PER_TICK) *
                TIME_BONUS_TICK_INTERVAL_SECONDS;
              victoryTransitionRef.current = {
                elapsedSeconds: 0,
                tickAccumulator: 0,
                tallyDurationSeconds,
                durationSeconds: Math.max(tallyDurationSeconds, SUCCESS_AUDIO_DURATION_SECONDS),
              };
              stopMusic();
            }

            const transition = victoryTransitionRef.current;
            transition.elapsedSeconds += dt;
            transition.tickAccumulator += dt;
            let updatedState = current;

            while (
              transition.tickAccumulator + 1e-9 >= TIME_BONUS_TICK_INTERVAL_SECONDS &&
              updatedState.levelTimeSeconds < updatedState.levelTimeLimitSeconds
            ) {
              transition.tickAccumulator -= TIME_BONUS_TICK_INTERVAL_SECONDS;
              updatedState = applyTimeBonusTick(updatedState);
              playTimeBonusTick();
            }

            if (updatedState !== current) {
              gameStateRef.current = updatedState;
              setGameState(updatedState);
            }

            if (transition.elapsedSeconds >= transition.durationSeconds) {
              const nextIndex = updatedState.levelIndex + 1;
              const advance = getLevelAdvance(
                updatedState.levelIndex,
                activeLevelsRef.current.length,
                levelEndExclusive,
              );
              if (advance === "map") {
                if (!groupCompletionHandledRef.current) {
                  groupCompletionHandledRef.current = true;
                  onGroupComplete?.({
                    lives: updatedState.player.lives,
                    score: updatedState.score,
                  });
                }
                return;
              }
              const nextState =
                advance === "game_completed"
                  ? { ...updatedState, status: "game_completed" as const }
                  : initLevel(
                      nextIndex,
                      updatedState.player.lives,
                      updatedState.score,
                      activeLevelsRef.current,
                    );
              victoryTransitionRef.current = null;
              inputRef.current.direction = null;
              inputRef.current.firePressed = false;
              inputRef.current.clubPressed = false;
              inputRef.current.directionChanged = false;
              gameStateRef.current = nextState;
              setGameState(nextState);
              beginLevelIntro();
            } else {
              victoryFlightProgress = Math.min(
                1,
                transition.elapsedSeconds / transition.durationSeconds,
              );
            }
          }

          if (current.status !== "paused") {
            damageDarknessRemainingRef.current = Math.max(
              0,
              damageDarknessRemainingRef.current - dt,
            );
          }
          const introProgress = Math.min(
            1,
            levelIntroElapsedRef.current / LEVEL_INTRO_DURATION_SECONDS,
          );
          const screenDarkness =
            DAMAGE_DARKNESS_MAX_OPACITY *
            (damageDarknessRemainingRef.current / DAMAGE_DARKNESS_DURATION_SECONDS);
          const currentState = gameStateRef.current;
          const remainedOnTile =
            current.player.tileX === currentState.player.tileX &&
            current.player.tileY === currentState.player.tileY;
          const helpText = advanceHelpTileDisplay(
            currentState,
            activeLevelsRef.current,
            helpTileDwellRef.current,
            dt,
            !introActive &&
              current.status === "playing" &&
              currentState.status === "playing" &&
              remainedOnTile &&
              !current.player.moving &&
              !currentState.player.moving,
            lang,
          );
          if (helpText !== visibleHelpTextRef.current) {
            visibleHelpTextRef.current = helpText;
            setVisibleHelpText(helpText);
          }

          // Render frame
          renderGame(
            ctx,
            gameStateRef.current,
            imagesRef.current,
            displaySize.width,
            displaySize.height,
            now,
            {
              playerIntroProgress: introProgress,
              screenDarkness,
              victoryFlightProgress,
              timeoutMeteors: timeoutMeteor ? getVisibleMeteors(timeoutMeteor) : [],
              paused: gameStateRef.current.status === "paused",
              pauseTitle: lang === "en" ? "PAUSED" : lang === "eus" ? "PAUSATUTA" : "PAUSA",
              pausePrompt:
                lang === "en"
                  ? "Press P or the button to resume"
                  : lang === "eus"
                    ? "Sakatu P edo botoia jarraitzeko"
                    : "Pulsa P o el botón para continuar",
              levelIntro: introActive
                ? {
                    levelNumber: getLevelLabel(gameStateRef.current.levelIndex),
                    progress: introProgress,
                    lang: lang === "eus" ? "eu" : lang,
                  }
                : undefined,
            },
          );
        }
      }

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [beginLevelIntro, lang, levelEndExclusive, onGroupComplete, onLevelComplete]);

  // Level controls
  const handleRestartGame = () => {
    const fresh = initLevel(0, 3, 0, activeLevelsRef.current);
    gameStateRef.current = fresh;
    setGameState(fresh);
    beginLevelIntro();
  };

  // Touch control callbacks
  const handleTouchDir = (dir: Direction | null) => {
    if (gameStateRef.current.status !== "playing") return;
    if (gameStateRef.current.status === "playing" && levelMusicStartedRef.current) {
      tryPlayMusicOnInteraction();
    }
    inputRef.current.direction = dir;
  };

  const handleTouchFire = () => {
    if (gameStateRef.current.status !== "playing") return;
    if (gameStateRef.current.status === "playing" && levelMusicStartedRef.current) {
      tryPlayMusicOnInteraction();
    }
    inputRef.current.firePressed = true;
  };

  const handleTouchClub = () => {
    if (gameStateRef.current.status !== "playing") return;
    if (gameStateRef.current.status === "playing" && levelMusicStartedRef.current) {
      tryPlayMusicOnInteraction();
    }
    inputRef.current.clubPressed = true;
  };

  const boardColumns = gameState.grid[0]?.length ?? 21;
  const boardRows = gameState.grid.length || 14;
  const boardStyle: CSSProperties & { "--tabernicle-board-ratio": number } = {
    "--tabernicle-board-ratio": boardColumns / boardRows,
  };

  const actionProps = {
    state: gameState,
    lang,
    onPauseToggle: togglePause,
    onResetLevel: handleResetLevel,
    onOpenHelp: () => setHelpOpen(true),
  };

  return (
    <div className="tabernicle-game grid min-h-[100dvh] w-full grid-rows-[minmax(9rem,1fr)_auto_minmax(9rem,1fr)] items-center justify-items-center px-3 pt-4 sm:flex sm:min-h-0 sm:flex-col sm:gap-2 sm:px-0 sm:pt-0">
      <div className="tabernicle-toolbar mb-1 flex w-full items-center justify-between gap-2 self-start">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <Link
            to="/$lang/tabernicle-cubicle"
            params={{ lang }}
            className="flex min-w-0 items-center gap-1.5 rounded-lg border border-stone-800 bg-stone-900/80 px-3 py-1.5 text-xs font-semibold text-stone-300 transition-colors hover:border-amber-600/60 hover:text-amber-400"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {lang === "en"
                ? "Back to Tabernicle"
                : lang === "eus"
                  ? "Tabernicle-ra itzuli"
                  : "Volver"}
            </span>
          </Link>
          <GameActions group="playback" {...actionProps} />
        </div>
        <GameActions group="settings" {...actionProps} />
      </div>

      {/* Main game board */}
      <div
        className="tabernicle-board w-fit max-w-full overflow-hidden rounded-2xl border-4 border-amber-900/60 bg-stone-950 shadow-2xl shadow-amber-950/40 sm:w-full"
        style={boardStyle}
      >
        <GameStatusBar state={gameState} lang={lang} />
        <div className="relative">
          <canvas
            ref={canvasRef}
            width={boardColumns * 50}
            height={boardRows * 50}
            style={{ aspectRatio: `${boardColumns} / ${boardRows}` }}
            className="block h-auto max-h-[max(8rem,calc(100dvh-23rem))] w-auto max-w-full object-contain sm:max-h-none sm:w-full"
          />
          {visibleHelpText && <HelpBubbleOverlay state={gameState} text={visibleHelpText} />}
        </div>
      </div>

      {/* On-screen Controls for Mobile */}
      <TouchControls
        onDirectionChange={handleTouchDir}
        onFire={handleTouchFire}
        onClub={handleTouchClub}
      />

      {/* Desktop keyboard hint footer */}
      <div className="tabernicle-keyboard-hint hidden text-center text-xs text-stone-400 sm:block">
        <b>Mover:</b> Flechas / WASD &nbsp;|&nbsp; <b>Fuego:</b> Espacio / J &nbsp;|&nbsp;{" "}
        <b>Pivote (Garrote):</b> K / Shift &nbsp;|&nbsp; <b>Pausa:</b> P &nbsp;|&nbsp;{" "}
        <b>Reiniciar:</b> R
      </div>

      {/* Modals */}
      <HowToPlayModal isOpen={helpOpen} onClose={() => setHelpOpen(false)} lang={lang} />
      <VictoryModal
        state={gameState}
        lang={lang}
        onRetryLevel={handleResetLevel}
        onRestartGame={handleRestartGame}
      />
    </div>
  );
}
