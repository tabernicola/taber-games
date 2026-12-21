import type { GameState } from "./types";
import type { VisibleMeteor } from "./meteorShower";
import { renderGridBase } from "./renderer/grid";
import { renderVolcanoes } from "./renderer/volcanoes";
import { renderMounds } from "./renderer/mounds";
import { renderEggs } from "./renderer/eggs";
import { renderPrizeScoreEffects, renderPrizes } from "./renderer/prizes";
import { renderBlocks } from "./renderer/blocks";
import { renderRoughGround } from "./renderer/rough";
import { renderSprings } from "./renderer/springs";
import { renderHammers } from "./renderer/hammers";
import { renderBlockBreakEffects } from "./renderer/block-break-effects";
import { renderPetrifiedSmoke } from "./renderer/petrified-smoke";
import { renderCreatures } from "./renderer/creatures";
import { renderFlames } from "./renderer/flames";
import { renderMeteor } from "./renderer/meteor";
import { renderPlayer } from "./renderer/player";

export const SPRITE_COLS = 8;
export const SPRITE_ROWS = 4;

export interface LoadedImages {
  spritesheet: HTMLImageElement | null;
  strikeSpritesheet: HTMLImageElement | null;
  pushSpritesheet: HTMLImageElement | null;
  deathSpritesheet: HTMLImageElement | null;
  enemySpritesheet: HTMLImageElement | null;
  runnerSpritesheet: HTMLImageElement | null;
  bombSpritesheet: HTMLImageElement | null;
  golemSpritesheet: HTMLImageElement | null;
  golemKickSpritesheet: HTMLImageElement | null;
  springSpritesheet: HTMLImageElement | null;
  hammerSprite: HTMLImageElement | null;
  lavaTexture: HTMLImageElement | null;
  petrifiedRock: HTMLImageElement | null;
  petrifiedRunner: HTMLImageElement | null;
  petrifiedGolem: HTMLImageElement | null;
  meteor: HTMLImageElement | null;
  volcanoSprite: HTMLImageElement | null;
  moundSprite: HTMLImageElement | null;
}

export interface RenderEffects {
  playerIntroProgress?: number;
  screenDarkness?: number;
  victoryFlightProgress?: number;
  timeoutMeteors?: VisibleMeteor[];
  paused?: boolean;
  pauseTitle?: string;
  pausePrompt?: string;
  levelIntro?: {
    levelNumber: string;
    progress: number; // 0 to 1
    lang: "es" | "en" | "eu";
  };
}

/**
 * Loads the Taber spritesheet image.
 * Returns null if running in server-side environment.
 */
export function loadTaberImages(): LoadedImages {
  if (typeof window === "undefined") {
    return {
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
    };
  }

  const spritesheet = new Image();
  spritesheet.src = "/tabernicle-cubicle/sprites/taber-128x128.png";
  const strikeSpritesheet = new Image();
  strikeSpritesheet.src = "/tabernicle-cubicle/sprites/taber-strike-128x128.png";
  const pushSpritesheet = new Image();
  pushSpritesheet.src = "/tabernicle-cubicle/sprites/taber-push-128x128.png";
  const deathSpritesheet = new Image();
  deathSpritesheet.src = "/tabernicle-cubicle/sprites/taber-death.png";
  const enemySpritesheet = new Image();
  enemySpritesheet.src = "/tabernicle-cubicle/sprites/enemy1-128x128.png";
  const runnerSpritesheet = new Image();
  runnerSpritesheet.src = "/tabernicle-cubicle/sprites/enemy2-128x128.png";
  const bombSpritesheet = new Image();
  bombSpritesheet.src = "/tabernicle-cubicle/sprites/enemy3.png";
  const golemSpritesheet = new Image();
  golemSpritesheet.src = "/tabernicle-cubicle/sprites/enemy4-128x128.png";
  const golemKickSpritesheet = new Image();
  golemKickSpritesheet.src = "/tabernicle-cubicle/sprites/enemy4-kick.128x128.png";
  const springSpritesheet = new Image();
  springSpritesheet.src = "/tabernicle-cubicle/sprites/spring.png";
  const hammerSprite = new Image();
  hammerSprite.src = "/tabernicle-cubicle/sprites/hammer.png";
  const lavaTexture = new Image();
  lavaTexture.src = "/tabernicle-cubicle/sprites/lava.png";
  const petrifiedRock = new Image();
  petrifiedRock.src = "/tabernicle-cubicle/sprites/petrified-rock.png";
  const petrifiedRunner = new Image();
  petrifiedRunner.src = "/tabernicle-cubicle/sprites/petrified-runner.png";
  const petrifiedGolem = new Image();
  petrifiedGolem.src = "/tabernicle-cubicle/sprites/petrified-kicker.png";
  const meteor = new Image();
  meteor.src = "/tabernicle-cubicle/sprites/meteor.png";
  const volcanoSprite = new Image();
  volcanoSprite.src = "/tabernicle-cubicle/sprites/vulcan.png";
  const moundSprite = new Image();
  moundSprite.src = "/tabernicle-cubicle/sprites/mound.png";

  return {
    spritesheet,
    strikeSpritesheet,
    pushSpritesheet,
    deathSpritesheet,
    enemySpritesheet,
    runnerSpritesheet,
    bombSpritesheet,
    golemSpritesheet,
    golemKickSpritesheet,
    springSpritesheet,
    hammerSprite,
    lavaTexture,
    petrifiedRock,
    petrifiedRunner,
    petrifiedGolem,
    meteor,
    volcanoSprite,
    moundSprite,
  };
}

/**
 * Main render function for the game.
 * Clears canvas and renders all game elements in order: grid, volcanoes, mounds, eggs, blocks, creatures, flames, player.
 */
export function renderGame(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  images: LoadedImages,
  width: number,
  height: number,
  timeMs: number,
  effects: RenderEffects = {},
) {
  ctx.fillStyle = "#180d08";
  ctx.fillRect(0, 0, width, height);

  const cellW = width / (state.grid[0]?.length ?? 1);
  const cellH = height / (state.grid.length || 1);
  const t = timeMs / 1000;

  renderGridBase(ctx, state, cellW, cellH, t, images.lavaTexture);
  renderVolcanoes(ctx, state, cellW, cellH, t, images.volcanoSprite);
  renderMounds(ctx, state, cellW, cellH, images.moundSprite);
  renderEggs(ctx, state, cellW, cellH, t);
  renderRoughGround(ctx, state, cellW, cellH);
  renderBlocks(ctx, state, cellW, cellH);
  renderSprings(ctx, state, cellW, cellH, images.springSpritesheet);
  renderHammers(ctx, state, cellW, cellH, images.hammerSprite);
  renderPrizes(ctx, state, cellW, cellH);
  renderBlockBreakEffects(ctx, state, cellW, cellH);
  renderPetrifiedSmoke(
    ctx,
    state,
    cellW,
    cellH,
    images.petrifiedRock,
    images.petrifiedRunner,
    images.petrifiedGolem,
  );
  renderCreatures(
    ctx,
    state,
    cellW,
    cellH,
    t,
    images.enemySpritesheet,
    images.runnerSpritesheet,
    images.bombSpritesheet,
    images.golemSpritesheet,
    images.golemKickSpritesheet,
    images.petrifiedRunner,
    images.petrifiedRock,
    images.petrifiedGolem,
  );
  renderFlames(ctx, state, cellW, cellH);
  for (const meteor of effects.timeoutMeteors ?? []) {
    renderMeteor(
      ctx,
      images.meteor,
      meteor.targetX,
      meteor.targetY,
      cellW,
      cellH,
      width,
      height,
      meteor.elapsedSeconds,
      meteor.fallDurationSeconds,
    );
  }
  renderPlayer(
    ctx,
    state,
    images,
    cellW,
    cellH,
    t,
    effects.playerIntroProgress,
    effects.victoryFlightProgress,
  );
  renderPrizeScoreEffects(ctx, state, cellW, cellH);

  if (effects.screenDarkness && effects.screenDarkness > 0) {
    ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(1, effects.screenDarkness)})`;
    ctx.fillRect(0, 0, width, height);
  }

  if (effects.levelIntro) {
    renderLevelIntro(ctx, width, height, effects.levelIntro);
  }

  if (effects.paused) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const title = effects.pauseTitle ?? "PAUSA";
    let titleFontSize = Math.max(32, width * 0.09);
    ctx.font = `${titleFontSize}px Coiny, cursive`;
    while (ctx.measureText(title).width > width * 0.85 && titleFontSize > 20) {
      titleFontSize -= 2;
      ctx.font = `${titleFontSize}px Coiny, cursive`;
    }
    const titleWidth = ctx.measureText(title).width;
    let letterX = (width - titleWidth) / 2;
    const letterColors = [
      "#ff595e",
      "#ffca3a",
      "#8ac926",
      "#52b7d8",
      "#6a4c93",
      "#ff924c",
      "#f15bb5",
      "#00bbf9",
    ];
    for (const [index, letter] of [...title].entries()) {
      const letterWidth = ctx.measureText(letter).width;
      const letterY = height * 0.46 + Math.sin(index * 0.9) * titleFontSize * 0.035;
      ctx.save();
      ctx.lineJoin = "round";
      ctx.lineWidth = titleFontSize * 0.18;
      ctx.strokeStyle = "#45220f";
      ctx.shadowColor = "rgba(0, 0, 0, 0.8)";
      ctx.shadowBlur = titleFontSize * 0.18;
      ctx.shadowOffsetY = titleFontSize * 0.15;
      ctx.strokeText(letter, letterX, letterY);
      ctx.shadowColor = "transparent";
      ctx.lineWidth = titleFontSize * 0.08;
      ctx.strokeStyle = "#fff2c2";
      ctx.strokeText(letter, letterX, letterY);
      ctx.fillStyle = letterColors[index % letterColors.length];
      ctx.fillText(letter, letterX, letterY);
      ctx.restore();
      letterX += letterWidth;
    }

    ctx.fillStyle = "#f5f5f4";
    ctx.textAlign = "center";
    ctx.font = `bold ${Math.max(14, width * 0.022)}px sans-serif`;
    ctx.fillText(
      effects.pausePrompt ?? "Pulsa P o el botón para continuar",
      width / 2,
      height * 0.57,
    );
  }
}

/** Formats the supplied island-stage identifier for the intro language. */
function getLevelTitle(levelNumber: string, lang: "es" | "en" | "eu"): string {
  if (lang === "en") return `LEVEL ${levelNumber}`;
  if (lang === "eu") return `MAILA ${levelNumber}`;
  return `FASE ${levelNumber}`;
}

/** Draws the animated introduction using the supplied island-stage label. */
export function renderLevelIntro(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  intro: NonNullable<RenderEffects["levelIntro"]>,
): void {
  // Full black background
  ctx.fillStyle = "rgba(0, 0, 0, 1)";
  ctx.fillRect(0, 0, width, height);

  // Fade in/out based on progress (0-1)
  // First half: fade in, second half: fade out
  const alpha = intro.progress < 0.5 ? intro.progress * 2 : (1 - intro.progress) * 2;

  if (alpha <= 0) return;

  const title = getLevelTitle(intro.levelNumber, intro.lang);
  let titleFontSize = Math.max(48, width * 0.14);
  ctx.font = `${titleFontSize}px Coiny, cursive`;
  while (ctx.measureText(title).width > width * 0.9 && titleFontSize > 24) {
    titleFontSize -= 2;
    ctx.font = `${titleFontSize}px Coiny, cursive`;
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const letterColors = [
    "#ff595e",
    "#ffca3a",
    "#8ac926",
    "#52b7d8",
    "#6a4c93",
    "#ff924c",
    "#f15bb5",
    "#00bbf9",
  ];

  for (const [index, letter] of [...title].entries()) {
    const letterWidth = ctx.measureText(letter).width;
    const letterX = (width - ctx.measureText(title).width) / 2;
    let letterPosX = letterX;
    for (let i = 0; i < index; i++) {
      letterPosX += ctx.measureText(title[i]).width;
    }
    const letterY = height * 0.5 + Math.sin(index * 0.9) * titleFontSize * 0.035;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineJoin = "round";
    ctx.lineWidth = titleFontSize * 0.18;
    ctx.strokeStyle = "#45220f";
    ctx.shadowColor = "rgba(0, 0, 0, 0.8)";
    ctx.shadowBlur = titleFontSize * 0.18;
    ctx.shadowOffsetY = titleFontSize * 0.15;
    ctx.strokeText(letter, letterPosX, letterY);
    ctx.shadowColor = "transparent";
    ctx.lineWidth = titleFontSize * 0.08;
    ctx.strokeStyle = "#fff2c2";
    ctx.strokeText(letter, letterPosX, letterY);
    ctx.fillStyle = letterColors[index % letterColors.length];
    ctx.fillText(letter, letterPosX, letterY);
    ctx.restore();
  }
}
