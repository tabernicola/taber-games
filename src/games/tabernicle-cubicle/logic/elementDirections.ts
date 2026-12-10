import type { Direction, LevelDef } from "./types";
import { getSpringDirection } from "./springs";
import { HAMMER_MARKER_ROTATIONS } from "./types";

export const ELEMENT_DIRECTION_MARKERS: Record<Direction, string> = {
  up: "^",
  right: ">",
  down: "v",
  left: "<",
};

const MARKER_DIRECTIONS: Record<string, Direction> = {
  "^": "up",
  ">": "right",
  v: "down",
  "<": "left",
};

const DIRECTIONS: Direction[] = ["up", "right", "down", "left"];

/**
 * Parses a saved direction marker.
 */
export function getDirectionFromMarker(marker: string | undefined): Direction | undefined {
  return MARKER_DIRECTIONS[marker ?? ""];
}

/**
 * Reads a direction from a level's orientation layer at the given cell.
 */
export function getElementDirection(
  level: Pick<LevelDef, "elementDirections">,
  x: number,
  y: number,
): Direction | undefined {
  return getDirectionFromMarker(level.elementDirections?.[y]?.[x]);
}

/**
 * Returns an existing orientation or the next clockwise orientation.
 */
export function rotateElementDirection(marker: string | undefined, fallback: Direction): Direction {
  const current = marker ? MARKER_DIRECTIONS[marker] : fallback;
  const index = DIRECTIONS.indexOf(current ?? fallback);
  return DIRECTIONS[(index + 1) % DIRECTIONS.length]!;
}

/**
 * Maps legacy hammer or spring orientation markers to their current directions.
 */
export function getLegacyElementDirection(marker: string): Direction | undefined {
  if (marker in HAMMER_MARKER_ROTATIONS) {
    return DIRECTIONS[(HAMMER_MARKER_ROTATIONS[marker]! / 90) % DIRECTIONS.length];
  }
  return getSpringDirection(marker);
}

/**
 * Returns the sprite character used to store an element's orientation.
 */
export function getDirectionMarker(direction: Direction): string {
  return ELEMENT_DIRECTION_MARKERS[direction];
}
