import { useId, type CSSProperties } from "react";
import type { Direction } from "../logic/types";
import { getPrizeDefinition } from "../logic/prizes";

interface LevelEditorIconProps {
  char: string;
  direction?: Direction;
  className?: string;
}

interface SpriteFrame {
  src: string;
  columns: number;
  rows: number;
  column: number;
  row: number;
}

const SPRITE_ROOT = "/tabernicle-cubicle/sprites/";
const SPRITE_DIRECTION_ROW: Record<Direction, number> = {
  down: 0,
  up: 1,
  left: 2,
  right: 3,
};

/**
 * Creates a sprite-sheet frame descriptor.
 */
function createSpriteFrame(src: string, columns: number, rows: number, row: number): SpriteFrame {
  return { src, columns, rows, column: 0, row };
}

/**
 * Resolves a direction-aware actor's idle frame.
 */
function getActorSpriteFrame(char: string, direction: Direction): SpriteFrame | undefined {
  if (char === "P") {
    return createSpriteFrame(
      `${SPRITE_ROOT}taber-128x128.png`,
      8,
      4,
      SPRITE_DIRECTION_ROW[direction],
    );
  }
  if (char === "C" || char === "N") {
    const sheet = char === "C" ? "enemy1" : "enemy2";
    return createSpriteFrame(
      `${SPRITE_ROOT}${sheet}-128x128.png`,
      8,
      4,
      SPRITE_DIRECTION_ROW[direction],
    );
  }
  if (char === "X") {
    return createSpriteFrame(`${SPRITE_ROOT}enemy3.png`, 8, 6, SPRITE_DIRECTION_ROW[direction]);
  }
}

/**
 * Resolves a static game sprite frame.
 */
function getStaticSpriteFrame(char: string): SpriteFrame | undefined {
  if (char === "~") return createSpriteFrame(`${SPRITE_ROOT}lava.png`, 4, 2, 0);
  if (["H", "I", "J", "K"].includes(char)) {
    return createSpriteFrame(`${SPRITE_ROOT}hammer.png`, 1, 1, 0);
  }
  if (["U", "R", "L", "D", "M"].includes(char)) {
    return createSpriteFrame(`${SPRITE_ROOT}spring.png`, 2, 3, 0);
  }
}

/**
 * Resolves the sprite-sheet frame for an element that has game artwork.
 */
function getSpriteFrame(char: string, direction: Direction): SpriteFrame | undefined {
  return getActorSpriteFrame(char, direction) ?? getStaticSpriteFrame(char);
}

/**
 * Renders one sheet frame as a crisp pixel-art icon.
 */
function SpriteIcon({
  frame,
  className,
  transform,
}: {
  frame: SpriteFrame;
  className?: string;
  transform?: string;
}) {
  const style: CSSProperties = {
    backgroundImage: `url("${frame.src}")`,
    backgroundPosition: `${
      frame.columns > 1 ? (frame.column / (frame.columns - 1)) * 100 : 0
    }% ${frame.rows > 1 ? (frame.row / (frame.rows - 1)) * 100 : 0}%`,
    backgroundSize: `${frame.columns * 100}% ${frame.rows * 100}%`,
    imageRendering: "pixelated",
    transform,
  };
  return <span aria-hidden="true" className={`block ${className ?? ""}`} style={style} />;
}

/**
 * Draws the same stone face used for regular blocks in the game renderer.
 */
function BlockIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 64 64">
      <path d="M7 7h50v50H7z" fill="#636972" stroke="#1b1d22" strokeWidth="3" />
      <path d="M8 8h48v12H8z" fill="#8d96a3" />
      <path d="M8 49h48v8H8z" fill="#3f434a" />
      <circle cx="32" cy="32" r="11" fill="none" stroke="#353940" strokeWidth="3" />
      <path d="M32 20v24" stroke="#353940" strokeWidth="3" />
    </svg>
  );
}

/**
 * Draws the animated golden ring's static editor preview.
 */
function RingIcon({ className }: { className?: string }) {
  const gradientId = useId();
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 64 64">
      <defs>
        <linearGradient id={gradientId} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#fff5a8" />
          <stop offset=".45" stopColor="#ffd018" />
          <stop offset="1" stopColor="#d98200" />
        </linearGradient>
      </defs>
      <path
        d="M32 6a26 26 0 1 0 0 52 26 26 0 1 0 0-52Zm0 13a13 13 0 1 1 0 26 13 13 0 1 1 0-26Z"
        fill={`url(#${gradientId})`}
        fillRule="evenodd"
        stroke="#4d2c00"
        strokeWidth="4"
      />
      <path d="M17 17c4-5 9-7 14-8" fill="none" stroke="#fff5d5" strokeWidth="4" />
    </svg>
  );
}

/**
 * Draws the same cone, crater and smoke used by the volcano renderer.
 */
function VolcanoIcon({
  kind,
  className,
}: {
  kind: "ball" | "runner" | "bomb";
  className?: string;
}) {
  const base = kind === "runner" ? "#172c43" : kind === "bomb" ? "#2a1828" : "#382015";
  const outline = kind === "runner" ? "#081522" : kind === "bomb" ? "#140814" : "#1b0d07";
  const glow = kind === "runner" ? "#27dcff" : kind === "bomb" ? "#ff2a6d" : "#ff7800";
  const smoke = kind === "runner" ? "#64bef5" : kind === "bomb" ? "#ff5a8c" : "#b4a098";
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 64 64">
      <circle cx="32" cy="11" r="8" fill={smoke} opacity=".5" />
      <path d="M7 59 22 17h20l15 42Z" fill={base} stroke={outline} strokeWidth="4" />
      <ellipse cx="32" cy="17" rx="12" ry="6" fill={glow} />
    </svg>
  );
}

/**
 * Draws a log-shaped mound preview without platform-dependent emoji rendering.
 */
function MoundIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 64 64">
      <path d="M9 35 18 19l37 8-7 20-37-4Z" fill="#86502a" stroke="#3b2415" strokeWidth="4" />
      <path d="m18 19 5-7 37 8-5 7Z" fill="#bd7a3d" stroke="#3b2415" strokeWidth="3" />
      <ellipse cx="15" cy="34" rx="7" ry="10" fill="#d29552" stroke="#3b2415" strokeWidth="3" />
      <ellipse cx="15" cy="34" rx="3" ry="5" fill="none" stroke="#71411f" strokeWidth="2" />
      <path d="m27 22 29 6M24 37l27 6" stroke="#71411f" strokeWidth="2" />
    </svg>
  );
}

/**
 * Shows the real game sprite or a vector preview matching the game's renderer.
 */
export function LevelEditorIcon({
  char,
  direction = "down",
  className = "h-5 w-5",
}: LevelEditorIconProps) {
  const frame = getSpriteFrame(char, direction);
  if (frame) {
    const isSpring = ["U", "R", "L", "D", "M"].includes(char);
    const isHammer = ["H", "I", "J", "K"].includes(char);
    const rotation = isSpring
      ? direction === "left"
        ? "scaleX(-1)"
        : direction === "up"
          ? "rotate(-90deg)"
          : direction === "down"
            ? "rotate(90deg)"
            : undefined
      : undefined;
    return (
      <SpriteIcon
        frame={frame}
        className={`${className} ${isSpring || isHammer ? "aspect-[2/1]" : ""}`}
        transform={
          isHammer
            ? `rotate(${{ up: -90, right: 0, down: 90, left: 180 }[direction]}deg)`
            : rotation
        }
      />
    );
  }
  if (char === "B") return <BlockIcon className={className} />;
  if (char === "E") return <RingIcon className={className} />;
  if (char === "V" || char === "W" || char === "Z") {
    return (
      <VolcanoIcon
        kind={char === "W" ? "runner" : char === "Z" ? "bomb" : "ball"}
        className={className}
      />
    );
  }
  if (char === "O") return <MoundIcon className={className} />;
  const prize = getPrizeDefinition(char);
  if (prize) {
    return (
      <span aria-hidden="true" className={`flex items-center justify-center ${className}`}>
        {prize.emoji}
      </span>
    );
  }
  return <TerrainIcon char={char} className={className} />;
}

/**
 * Renders terrain details using the game's classic terrain palette.
 */
function TerrainIcon({ char, className }: { char: string; className: string }) {
  if (char === "#") {
    return (
      <svg aria-hidden="true" className={className} viewBox="0 0 64 64">
        <path d="M4 4h56v56H4z" fill="#2a1e17" stroke="#120a06" strokeWidth="4" />
        <path d="M5 5h54v9H5z" fill="#4a3b30" />
        <path d="M5 50h54v9H5z" fill="#170f0a" />
        <path d="m20 16 12 16 12 17" fill="none" stroke="#1a120c" strokeWidth="3" />
      </svg>
    );
  }
  if (char === "S") {
    return (
      <svg aria-hidden="true" className={className} viewBox="0 0 64 64">
        <path d="M4 4h56v56H4z" fill="#3d3d3d" stroke="#1a1a1a" strokeWidth="4" />
        <path
          d="m14 21 12-8 9 6 14-4M9 45l13-8 9 6 17-8 8 7"
          fill="none"
          stroke="#555"
          strokeWidth="3"
        />
      </svg>
    );
  }
  if (char === "?") {
    return (
      <span
        aria-hidden="true"
        className={`flex items-center justify-center font-bold text-amber-100 ${className}`}
      >
        ?
      </span>
    );
  }
  return <span aria-hidden="true" className={className} />;
}
