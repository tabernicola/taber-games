import type { Direction } from "../types";
import type { Hammer } from "../types";
import type { Spring } from "../types";

/**
 * Returns the hammer head position based on the hammer's rotation.
 * Rotation 0 = head up, 90 = head right, 180 = head down, 270 = head left.
 */
export function getHammerHeadPosition(hammer: Hammer): { x: number; y: number } {
  const rot = (Math.round((((hammer.rotation % 360) + 360) % 360) / 90) * 90) % 360;
  switch (rot) {
    case 0:
      return { x: hammer.centerX, y: hammer.centerY - 1 };
    case 90:
      return { x: hammer.centerX + 1, y: hammer.centerY };
    case 180:
      return { x: hammer.centerX, y: hammer.centerY + 1 };
    case 270:
      return { x: hammer.centerX - 1, y: hammer.centerY };
    default:
      return { x: hammer.centerX, y: hammer.centerY - 1 };
  }
}

/**
 * Returns the block's launch direction from the hammer's current orientation.
 */
export function getHammerLaunchDirection(hammer: Hammer, x: number, y: number ): Direction {
  const rotation = hammer.rotation;
  console.log("Hammer :", hammer, x, y);
  const orientation = Math.round((((rotation % 360) + 360) % 360) / 90) % 4;
  console.log("Orientation:", orientation);
  switch (orientation) {
    case 0: // head up
      return x > hammer.centerX ? "right" : "left";
    case 1: // head right
      return y < hammer.centerY ? "up" : "down";
    case 2: // head down
      return x < hammer.centerX ? "left" : "right";
    case 3: // head left
      return y > hammer.centerY ? "down" : "up";
  }
  const directions = ["left", "down", "right", "up"] as const;
  return directions[orientation];
}

/**
 * Finds a hammer at the given cell coordinates. Returns the hammer and whether the cell is its head.
 */
export function findHammerAt(
  hammers: Hammer[],
  x: number,
  y: number,
): { hammer: Hammer; isHead: boolean } | undefined {
  for (const hammer of hammers) {
    const head = getHammerHeadPosition(hammer);
    if (head.x === x && head.y === y) return { hammer, isHead: true };
    if (x === hammer.centerX && y === hammer.centerY) {
      return { hammer, isHead: false };
    }
  }
  return undefined;
}

/**
 * Finds a hammer whose 3x3 area contains the given cell.
 */
export function findHammerAtCell(hammers: Hammer[], x: number, y: number): Hammer | undefined {
  return hammers.find(
    (hammer) => Math.abs(x - hammer.centerX) <= 1 && Math.abs(y - hammer.centerY) <= 1,
  );
}

/**
 * Finds a hit on the hammer head on the side the moving block is entering from.
 */
export function findHammerImpactAt(
  hammers: Hammer[],
  x: number,
  y: number,
  direction: Direction,
): Hammer | undefined {
  return hammers.find((hammer) => {
    let head = getHammerHeadPosition(hammer);
    switch (direction) {
      case "left":
        return y === head.y  && Math.abs(x - head.x) == 1;
      case "right":
        return y === head.y  && Math.abs(x - head.x) == 1;
      case "up":
        return x === head.x  && Math.abs(y - head.y) == 1;
      case "down":
        return x === head.x  && Math.abs(y - head.y) == 1;
    }
  });
}

/**
 * Returns the hammer orientation facing the side from which the block arrived.
 */
export function getHammerImpactRotation(direction: Direction): number {
  switch (direction) {
    case "down":
      return 0;
    case "up":
      return 180;
    case "right":
      return 270;
    case "left":
      return 90;
  }
}

/**
 * Rotates a direction 90 degrees clockwise.
 */
export function rotateDirCW(dir: Direction): Direction {
  switch (dir) {
    case "up":
      return "right";
    case "right":
      return "down";
    case "down":
      return "left";
    case "left":
      return "up";
  }
}

/**
 * Checks whether a tile contains the hammer's central handle or its rotating head.
 */
export function isHammerOccupiedAt(hammer: Hammer, x: number, y: number): boolean {
  const head = getHammerHeadPosition(hammer);
  return (hammer.centerX === x && hammer.centerY === y) || (head.x === x && head.y === y);
}

/**
 * Finds a spring that includes the given cell coordinates.
 */
export function findSpringAt(springs: Spring[], x: number, y: number): Spring | undefined {
  return springs.find((s) => s.cells.some((c) => c.x === x && c.y === y));
}

/**
 * Finds a spring whose mechanism occupies the given cell.
 */
export function findSpringAtMechanism(springs: Spring[], x: number, y: number): Spring | undefined {
  return springs.find((spring) => spring.mechanism.x === x && spring.mechanism.y === y);
}
