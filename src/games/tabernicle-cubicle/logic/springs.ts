import type { Direction } from "./types";

export const SPRING_MARKERS = ["R", "L", "U", "D"] as const;
export const SPRING_ANIMATION_DURATION_SECONDS = 0.48;
export const SPRING_FRAME_COUNT = 6;
export const SPRING_TRIGGER_DISTANCE_TILES = 0.5;
export const SPRING_COMPRESSION_DURATION_SECONDS =
  SPRING_ANIMATION_DURATION_SECONDS * (4 / SPRING_FRAME_COUNT);

/**
 * Resolves a map marker to the direction in which its spring launches blocks.
 */
export function getSpringDirection(marker: string): Direction | undefined {
  switch (marker) {
    case "R":
      return "right";
    case "L":
      return "left";
    case "U":
      return "up";
    case "D":
      return "down";
    default:
      return undefined;
  }
}

/**
 * Returns the offset from a spring base to its mechanism for an oriented map marker.
 */
export function getSpringMarkerDelta(marker: string): { x: number; y: number } | undefined {
  const direction = getSpringDirection(marker);
  return direction ? getSpringDelta(direction) : undefined;
}

/**
 * Returns the tile offset from a spring base to its mechanism.
 */
export function getSpringDelta(direction: Direction): { x: number; y: number } {
  switch (direction) {
    case "right":
      return { x: 1, y: 0 };
    case "left":
      return { x: -1, y: 0 };
    case "up":
      return { x: 0, y: -1 };
    case "down":
      return { x: 0, y: 1 };
  }
}
