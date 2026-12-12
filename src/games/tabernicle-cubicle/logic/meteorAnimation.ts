export const METEOR_FALL_SPEED_PIXELS_PER_SECOND = 620;
export const METEOR_EXPLOSION_FRAME_COUNT = 5;
export const METEOR_EXPLOSION_FRAME_SECONDS = 0.12;
export const METEOR_EXPLOSION_DURATION_SECONDS =
  METEOR_EXPLOSION_FRAME_COUNT * METEOR_EXPLOSION_FRAME_SECONDS;

export interface MeteorPath {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
}

/** Chooses the farthest screen corner as the entry point for the meteor. */
export function getMeteorPath(
  playerX: number,
  playerY: number,
  width: number,
  height: number,
): MeteorPath {
  const corners = [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: 0, y: height },
    { x: width, y: height },
  ];
  const targetX = playerX;
  const targetY = playerY;
  const start = corners.reduce((farthest, corner) =>
    distanceSquared(corner.x, corner.y, targetX, targetY) >
    distanceSquared(farthest.x, farthest.y, targetX, targetY)
      ? corner
      : farthest,
  );
  return { startX: start.x, startY: start.y, targetX, targetY };
}

/** Adapts the meteor's fall duration to the selected corner-to-player distance. */
export function getMeteorFallDurationSeconds(path: MeteorPath): number {
  const distance = Math.hypot(path.targetX - path.startX, path.targetY - path.startY);
  return distance / METEOR_FALL_SPEED_PIXELS_PER_SECOND;
}

/** Returns the meteor center at a clamped point along its path. */
export function getMeteorPosition(path: MeteorPath, progress: number): { x: number; y: number } {
  const clampedProgress = Math.max(0, Math.min(1, progress));
  return {
    x: path.startX + (path.targetX - path.startX) * clampedProgress,
    y: path.startY + (path.targetY - path.startY) * clampedProgress,
  };
}

/** Returns the sprite frame and normalized fall progress for an animation time. */
export function getMeteorAnimationFrame(
  elapsedSeconds: number,
  fallDurationSeconds: number,
): { frame: number; fallProgress: number } {
  if (elapsedSeconds < fallDurationSeconds) {
    const fallProgress = Math.max(0, elapsedSeconds / fallDurationSeconds);
    return { frame: Math.min(2, Math.floor(fallProgress * 3)), fallProgress };
  }
  const explosionElapsed = elapsedSeconds - fallDurationSeconds;
  const explosionFrame = Math.min(
    METEOR_EXPLOSION_FRAME_COUNT - 1,
    Math.floor(explosionElapsed / METEOR_EXPLOSION_FRAME_SECONDS),
  );
  return { frame: explosionFrame + 3, fallProgress: 1 };
}

/** Squared distance avoids a square root when comparing candidate corners. */
function distanceSquared(x1: number, y1: number, x2: number, y2: number): number {
  return (x2 - x1) ** 2 + (y2 - y1) ** 2;
}
