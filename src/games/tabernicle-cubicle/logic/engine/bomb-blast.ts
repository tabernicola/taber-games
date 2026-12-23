import { BOMB_BLAST_DOWN, BOMB_BLAST_LEFT, BOMB_BLAST_RIGHT, BOMB_BLAST_UP } from "./constants";

/** Returns whether a tile lies inside the bomb's centered 3x3 blast area. */
export function isInBombBlast(centerX: number, centerY: number, x: number, y: number): boolean {
  const dx = x - centerX;
  const dy = y - centerY;
  return (
    dx >= -BOMB_BLAST_LEFT &&
    dx <= BOMB_BLAST_RIGHT &&
    dy >= -BOMB_BLAST_UP &&
    dy <= BOMB_BLAST_DOWN
  );
}
