import type { DamagedFloor } from "../types";
import { DAMAGED_FLOOR_DURATION_SECONDS } from "../engine/constants";

type Point = { x: number; y: number };
type Fragment = { points: Point[]; center: Point; delay: number };

/** Returns a reproducible variation for a tile and fragment without animation flicker. */
function variation(tile: DamagedFloor, index: number, salt: number): number {
  const value =
    Math.sin(tile.x * 127.1 + tile.y * 311.7 + index * 74.7 + salt * 19.19) * 43758.5453;
  return value - Math.floor(value);
}

/** Clips a polygon to the half-plane nearer to one seed than its neighbor. */
function clipFragment(points: Point[], seed: Point, neighbor: Point): Point[] {
  const distance = (point: Point) =>
    (point.x - seed.x) ** 2 +
    (point.y - seed.y) ** 2 -
    (point.x - neighbor.x) ** 2 -
    (point.y - neighbor.y) ** 2;
  const result: Point[] = [];
  for (let i = 0; i < points.length; i++) {
    const current = points[i];
    const previous = points[(i + points.length - 1) % points.length];
    const a = distance(previous);
    const b = distance(current);
    if (a <= 0 !== b <= 0) {
      const ratio = a / (a - b);
      result.push({
        x: previous.x + (current.x - previous.x) * ratio,
        y: previous.y + (current.y - previous.y) * ratio,
      });
    }
    if (b <= 0) result.push(current);
  }
  return result;
}

/** Partitions the tile into irregular fragments that exactly fit together at the end. */
function createFragments(tile: DamagedFloor): Fragment[] {
  const seeds = Array.from({ length: 9 }, (_, index) => ({
    x: ((index % 3) + 0.18 + variation(tile, index, 1) * 0.64) / 3,
    y: (Math.floor(index / 3) + 0.18 + variation(tile, index, 2) * 0.64) / 3,
  }));
  return seeds.map((seed, index) => {
    let points: Point[] = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ];
    for (const [otherIndex, neighbor] of seeds.entries()) {
      if (otherIndex !== index) points = clipFragment(points, seed, neighbor);
    }
    const center = {
      x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
      y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
    };
    return { points, center, delay: variation(tile, index, 3) * 0.4 };
  });
}

/** Draws irregular fragments emerging at different times and reassembling over lava. */
export function renderDamagedFloor(
  ctx: CanvasRenderingContext2D,
  tile: DamagedFloor,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
  border: string,
): void {
  const progress = Math.max(
    0,
    Math.min(1, 1 - tile.timeRemaining / DAMAGED_FLOOR_DURATION_SECONDS),
  );
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width, height);
  ctx.fillStyle = color;
  for (const fragment of createFragments(tile)) drawFragment(ctx, fragment, progress);
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = border;
  ctx.globalAlpha *= progress ** 4;
  ctx.strokeRect(x, y, width, height);
  ctx.restore();
}

/** Grows a fragment around its center after its individual emergence delay. */
function drawFragment(ctx: CanvasRenderingContext2D, fragment: Fragment, progress: number): void {
  const emerged = Math.max(0, (progress - fragment.delay) / (1 - fragment.delay));
  const scale = 0.12 + 0.88 * emerged;
  ctx.beginPath();
  fragment.points.forEach((point, index) => {
    const x = fragment.center.x + (point.x - fragment.center.x) * scale;
    const y = fragment.center.y + (point.y - fragment.center.y) * scale;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fill();
}
