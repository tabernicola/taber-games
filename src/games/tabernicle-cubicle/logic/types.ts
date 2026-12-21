import type { TabernicleVisualStyleId } from "./visualStyles";
import type { PrizeMarker } from "./prizes";

export const GRID_COLS = 21;
export const GRID_ROWS = 14;
export const MIN_GRID_COLS = 5;
export const MAX_GRID_COLS = 40;
export const MIN_GRID_ROWS = 5;
export const MAX_GRID_ROWS = 25;
export const DEFAULT_LEVEL_TIME_LIMIT_SECONDS = 90;

export type Direction = "up" | "down" | "left" | "right";
export type { TabernicleVisualStyleId } from "./visualStyles";

export const HAMMER_MARKER_ROTATIONS: Record<string, number> = {
  H: 0,
  I: 90,
  J: 180,
  K: 270,
};

export const HAMMER_MARKERS = ["H", "I", "J", "K"] as const;

export type CellType =
  | "empty"
  | "wall"
  | "lava"
  | "volcano"
  | "spring"
  | "hammer"
  | "rough"
  | "help";

export interface HelpTile {
  x: number;
  y: number;
  text: {
    es: string;
    en: string;
    eu: string;
  };
}

export interface DinoEgg {
  id: string;
  x: number; // grid col (0..20)
  y: number; // grid row (0..13)
  collected: boolean;
  flyFromX?: number;
  flyFromY?: number;
  flyElapsedSeconds?: number;
  flyDurationSeconds?: number;
}

export interface PrizeCollectible {
  id: string;
  x: number;
  y: number;
  marker: PrizeMarker;
  collected: boolean;
}

export interface PrizeScoreEffect {
  x: number;
  y: number;
  text: string;
  timeRemaining: number;
  duration: number;
}

export interface Mound {
  x: number;
  y: number;
}

export interface StoneBlock {
  id: string;
  x: number; // continuous coordinate for smooth rendering
  y: number;
  tileX: number; // target or current grid cell
  tileY: number;
  sliding: boolean;
  slideDir: Direction | null;
  speed: number;
  hammerPauseSeconds?: number;
  springPauseSeconds?: number;
  springBounceId?: string;
}

export interface Flame {
  id: string;
  x: number;
  y: number;
  dir: Direction;
  speed: number;
  alive: boolean;
  originX: number;
  originY: number;
}

export interface BlockBreakEffect {
  x: number;
  y: number;
  dir: Direction;
  timeRemaining: number;
  duration: number;
}

export interface PetrifiedSmokeEffect {
  x: number;
  y: number;
  timeRemaining: number;
  duration: number;
  kind?: "rock" | "runner" | "golem";
}

export interface DamagedFloor {
  x: number;
  y: number;
  timeRemaining: number;
}

export type CreatureKind = "ball" | "runner" | "bomb" | "golem";

export interface LavaCreature {
  id: string;
  kind?: CreatureKind;
  pushedDirection?: Direction;
  springPauseSeconds?: number;
  springBounceId?: string;
  x: number;
  y: number;
  tileX: number;
  tileY: number;
  dir: Direction;
  moveCooldown: number;
  movesSinceRetarget?: number;
  previousTileX?: number;
  previousTileY?: number;
  frozenSecondsRemaining?: number;
  thawingSecondsRemaining?: number;
  petrifiedBreakSecondsRemaining?: number;
  turnsBesidePivot?: number;
  bombPhase?: "running" | "priming" | "exploding";
  bombMoves?: number;
  bombPhaseElapsedSeconds?: number;
  bombBlastApplied?: boolean;
  golemKickSecondsRemaining?: number;
  golemKickTargetId?: string;
  golemKickDirection?: Direction;
  golemKickImpactApplied?: boolean;
  alive: boolean;
}

export interface VolcanoSpawner {
  x: number;
  y: number;
  spawnType?: "bomb";
  direction?: Direction;
  cooldown: number;
  timer: number;
  spawn?: VolcanoSpawn;
}

/** Progress of the open/close animation that surrounds a creature spawn. */
export interface VolcanoSpawn {
  phase: "opening" | "closing";
  kind: CreatureKind;
  elapsedSeconds: number;
  exitX: number;
  exitY: number;
  direction: Direction;
}

export interface Spring {
  id: string;
  cells: { x: number; y: number }[];
  base: { x: number; y: number };
  mechanism: { x: number; y: number };
  direction: Direction;
  animationElapsedSeconds?: number;
  animationPhase?: "compressing" | "separating" | "releasing";
}

export interface HammerRotationAnimation {
  startRotation: number;
  rotationDelta: number;
  elapsedSeconds: number;
  durationSeconds: number;
  sourceBlockId?: string;
  sourceBlockCleared?: boolean;
  sourceCreatureId?: string;
  sourceCreatureCleared?: boolean;
}

export interface Hammer {
  id: string;
  centerX: number;
  centerY: number;
  rotation: number;
  rotationAnimation?: HammerRotationAnimation;
}

/** Target captured at the start of a push, revalidated at impact. */
export interface PlayerPush {
  kind: "block" | "hammer" | "frozenBall";
  targetId: string;
  targetX: number;
  targetY: number;
  direction: Direction;
  impactApplied: boolean;
}

export interface Player {
  x: number;
  y: number;
  tileX: number;
  tileY: number;
  dir: Direction;
  moving: boolean;
  moveProgress: number; // 0..1
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  action: "idle" | "walking" | "shooting" | "smashing" | "pushing" | "hit";
  actionTimer: number;
  push?: PlayerPush;
  lives: number;
  invincibleTimer: number;
  sameDirTime: number; // Time holding same direction
}

export interface LevelDef {
  id: number;
  name: {
    es: string;
    en: string;
    eu: string;
  };
  hint?: {
    es: string;
    en: string;
    eu: string;
  };
  /** Legacy combined layer; terrainMap and elementsMap take precedence when present. */
  map: string[];
  terrainMap?: string[];
  elementsMap?: string[];
  elementDirections?: string[];
  helpTiles?: HelpTile[];
  columns?: number;
  rows?: number;
  /** Legacy shared enemy cap, used when per-kind caps are absent. */
  maxCreatures: number;
  maxBalls?: number;
  maxRunners?: number;
  maxBombs?: number;
  maxGolems?: number;
  volcanoCooldown: number;
  timeLimitSeconds?: number;
  visualStyleId?: TabernicleVisualStyleId;
}

export interface GameState {
  levelIndex: number;
  grid: CellType[][]; // [row][col]
  filledLava: boolean[][]; // tracks filled lava that has become walkable ground
  damagedFloor: DamagedFloor[];
  player: Player;
  startPlayerPos: { x: number; y: number; dir: Direction };
  mounds: Mound[];
  blocks: StoneBlock[];
  flames: Flame[];
  blockBreakEffects: BlockBreakEffect[];
  petrifiedSmokeEffects: PetrifiedSmokeEffect[];
  creatures: LavaCreature[];
  volcanoes: VolcanoSpawner[];
  /** Maximum number of living creatures of each kind that volcanoes may keep on the board. */
  creatureLimits: Record<CreatureKind, number>;
  springs: Spring[];
  hammers: Hammer[];
  eggs: DinoEgg[];
  prizes: PrizeCollectible[];
  prizeScoreEffects: PrizeScoreEffect[];
  eggsCollected: number;
  totalEggs: number;
  status: "playing" | "level_won" | "game_over" | "game_completed" | "paused";
  score: number;
  levelTimeSeconds: number;
  levelTimeLimitSeconds: number;
  visualStyleId: TabernicleVisualStyleId;
}
