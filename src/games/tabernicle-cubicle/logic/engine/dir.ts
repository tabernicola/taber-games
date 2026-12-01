import type { Direction } from "../types";

export function getDirDelta(dir: Direction): { dx: number; dy: number } {
  switch (dir) {
    case "up":
      return { dx: 0, dy: -1 };
    case "down":
      return { dx: 0, dy: 1 };
    case "left":
      return { dx: -1, dy: 0 };
    case "right":
      return { dx: 1, dy: 0 };
  }
}

export interface InputState {
  direction: Direction | null;
  firePressed: boolean;
  clubPressed: boolean;
  directionChanged?: boolean;
}
