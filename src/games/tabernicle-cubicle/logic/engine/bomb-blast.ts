import { BOMB_BLAST_DOWN, BOMB_BLAST_LEFT, BOMB_BLAST_RIGHT, BOMB_BLAST_UP } from "./constants";

/** Returns whether a tile lies inside the bomb's symmetric, rounded blast area. */
export function isInBombBlast(centerX: number, centerY: number, x: number, y: number): boolean {
  const dx = x - centerX;
  const dy = y - centerY;
  if (
    dx < -BOMB_BLAST_LEFT ||
    dx > BOMB_BLAST_RIGHT ||
    dy < -BOMB_BLAST_UP ||
    dy > BOMB_BLAST_DOWN
  ) {
    return false;
  }
  if (Math.abs(dy) === 2) return dx === 0;
  if (Math.abs(dy) === 1) return Math.abs(dx) <= 2;
  return true;
}
