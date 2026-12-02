import type { CellType } from "../types";
import type { Direction } from "../types";
import type { GameState } from "../types";
import type { Hammer } from "../types";
import type { InputState } from "./dir";
import type { StoneBlock } from "../types";
import { GRID_COLS, GRID_ROWS } from "../types";
import { getDirDelta } from "./dir";
import {
  findHammerAt,
  findHammerAtCell,
  findHammerImpactAt,
  findSpringAt,
  findSpringAtMechanism,
  getHammerHeadPosition,
  getHammerImpactRotation,
  rotateDirCW,
} from "./hammers";
import { isWalkableForCreature, isWalkableForPlayer, findDirectionToPlayer } from "./collision";
import {
  SPRING_ANIMATION_DURATION_SECONDS,
  SPRING_COMPRESSION_DURATION_SECONDS,
  SPRING_TRIGGER_DISTANCE_TILES,
} from "../springs";
import {
  playBlockBreak,
  playBlockSlide,
  playBlockStop,
  playCalcine,
  playClubSmash,
  playCreatureSpawn,
  playEggCollect,
  playFire,
  playFootstep,
  playHurt,
  playLavaFill,
  playStageClear,
} from "../audio";

const DIRECTION_HOLD_TO_MOVE_SECONDS = 0.08;
const CREATURE_MOVE_INTERVAL_SECONDS = 0.9;
const PETRIFIED_ROCK_LIFETIME_SECONDS = 25;
const PETRIFIED_SMOKE_DURATION_SECONDS = 0.7;
const HAMMER_SWING_DURATION_SECONDS = 0.42;

export function advanceHammerAnimations(state: GameState, dt: number): void {
  for (const hammer of state.hammers) {
    const animation = hammer.rotationAnimation;
    if (!animation) continue;
    animation.elapsedSeconds = Math.min(animation.durationSeconds, animation.elapsedSeconds + dt);
  }
}

export function finalizeHammerAnimations(state: GameState): void {
  for (const hammer of state.hammers) {
    const animation = hammer.rotationAnimation;
    if (!animation) continue;
    if (animation.elapsedSeconds >= animation.durationSeconds) {
      hammer.rotation = (((animation.startRotation + animation.rotationDelta) % 360) + 360) % 360;
      hammer.rotationAnimation = undefined;
    }
  }
}

export function advancePetrifiedBlocks(state: GameState, dt: number): void {
  for (let i = state.blocks.length - 1; i >= 0; i--) {
    const block = state.blocks[i];
    if (!block.isPetrifiedCreature) continue;

    block.petrifiedAgeSeconds = (block.petrifiedAgeSeconds ?? 0) + dt;
    if (block.petrifiedAgeSeconds >= PETRIFIED_ROCK_LIFETIME_SECONDS) {
      state.petrifiedSmokeEffects.push({
        x: block.x,
        y: block.y,
        timeRemaining: PETRIFIED_SMOKE_DURATION_SECONDS,
        duration: PETRIFIED_SMOKE_DURATION_SECONDS,
      });
      state.blocks.splice(i, 1);
    }
  }
}

export function advancePlayerTimers(p: GameState["player"], dt: number): void {
  if (p.invincibleTimer > 0) p.invincibleTimer = Math.max(0, p.invincibleTimer - dt);
  if (p.actionTimer > 0) {
    p.actionTimer = Math.max(0, p.actionTimer - dt);
    if (p.actionTimer === 0 && p.action !== "walking") {
      p.action = "idle";
    }
  }
}

export function handlePlayerHitHammer(
  state: GameState,
  p: GameState["player"],
  hammerAtTarget: { hammer: Hammer; isHead: boolean } | undefined,
): void {
  if (!hammerAtTarget || !findHammerAtCell(state.hammers, p.tileX, p.tileY)) return;

  p.action = "smashing";
  p.actionTimer = 0.22;

  const hammerIdx = state.hammers.findIndex((h) => h.id === hammerAtTarget.hammer.id);
  if (hammerIdx < 0) return;

  const hammer = state.hammers[hammerIdx];

  let rotationDelta = 90;
  const rot = hammer.rotation % 360;
  switch (rot) {
    case 0:
      rotationDelta = p.dir === "right" ? 90 : -90;
      break;
    case 90:
      rotationDelta = p.dir === "down" ? 90 : -90;
      break;
    case 180:
      rotationDelta = p.dir === "left" ? 90 : -90;
      break;
    case 270:
      rotationDelta = p.dir === "up" ? 90 : -90;
      break;
  }

  state.hammers[hammerIdx].rotationAnimation = {
    startRotation: hammer.rotation,
    rotationDelta,
    elapsedSeconds: 0,
    durationSeconds: HAMMER_SWING_DURATION_SECONDS,
  };
}

export function handlePlayerPushBlock(
  state: GameState,
  p: GameState["player"],
  blockAtTarget: StoneBlock | undefined,
  dx: number,
  dy: number,
  gridCols: number,
  gridRows: number,
): void {
  if (!blockAtTarget) return;

  p.action = "shooting";
  p.actionTimer = 0.18;

  const behindX = p.tileX + dx * 2;
  const behindY = p.tileY + dy * 2;
  const isBehindInBounds = behindX >= 0 && behindX < gridCols && behindY >= 0 && behindY < gridRows;
  const hitsWall = !isBehindInBounds || state.grid[behindY][behindX] === "wall";

  if (hitsWall) {
    playBlockBreak();
    state.blocks.splice(state.blocks.indexOf(blockAtTarget), 1);
    state.blockBreakEffects.push({
      x: blockAtTarget.x,
      y: blockAtTarget.y,
      dir: p.dir,
      timeRemaining: 0.4,
      duration: 0.4,
    });
  } else {
    const isBehindBlocked =
      state.grid[behindY][behindX] === "volcano" ||
      state.mounds.some((mound) => mound.x === behindX && mound.y === behindY) ||
      state.blocks.some((block) => block.tileX === behindX && block.tileY === behindY);

    if (!isBehindBlocked) {
      blockAtTarget.sliding = true;
      blockAtTarget.slideDir = p.dir;
      playBlockSlide();
    }
  }
}

export function handlePlayerShootFlame(
  state: GameState,
  p: GameState["player"],
  dx: number,
  dy: number,
): void {
  p.action = "shooting";
  p.actionTimer = 0.18;
  playFire();

  state.flames.push({
    id: `flame-${Date.now()}-${Math.random()}`,
    x: p.x + dx * 0.7,
    y: p.y + dy * 0.7,
    dir: p.dir,
    speed: 13.0,
    alive: true,
  });
}

export function handlePlayerActions(
  state: GameState,
  input: InputState,
  p: GameState["player"],
  gridCols: number,
  gridRows: number,
): void {
  if (!input.firePressed || p.action === "shooting" || p.action === "hit") return;

  const { dx, dy } = getDirDelta(p.dir);
  const targetX = p.tileX + dx;
  const targetY = p.tileY + dy;
  const hammerAtTarget = findHammerAt(state.hammers, targetX, targetY);
  const blockAtTarget = state.blocks.find(
    (block) => !block.sliding && block.tileX === targetX && block.tileY === targetY,
  );

  if (hammerAtTarget) {
    handlePlayerHitHammer(state, p, hammerAtTarget);
  } else if (blockAtTarget) {
    handlePlayerPushBlock(state, p, blockAtTarget, dx, dy, gridCols, gridRows);
  } else {
    handlePlayerShootFlame(state, p, dx, dy);
  }
}

export function handleClubSmash(
  state: GameState,
  input: InputState,
  p: GameState["player"],
  gridCols: number,
  gridRows: number,
): void {
  if (!input.clubPressed || p.action === "smashing" || p.action === "hit") return;

  p.action = "smashing";
  p.actionTimer = 0.22;
  playClubSmash();

  const { dx, dy } = getDirDelta(p.dir);
  const targetX = p.tileX + dx;
  const targetY = p.tileY + dy;

  if (targetX < 0 || targetX >= gridCols || targetY < 0 || targetY >= gridRows) return;

  const existingMoundIdx = state.mounds.findIndex((m) => m.x === targetX && m.y === targetY);
  if (existingMoundIdx >= 0) {
    state.mounds.splice(existingMoundIdx, 1);
    return;
  }

  const cell = state.grid[targetY][targetX];
  const isGround =
    cell !== "rough" &&
    (cell === "empty" || (cell === "lava" && state.filledLava[targetY][targetX]));
  const hasBlock = state.blocks.some((b) => b.tileX === targetX && b.tileY === targetY);
  const hasEgg = state.eggs.some((e) => !e.collected && e.x === targetX && e.y === targetY);

  if (isGround && !hasBlock && !hasEgg) {
    state.mounds.push({ x: targetX, y: targetY });
  }
}

export function advancePlayerMovement(
  state: GameState,
  input: InputState,
  p: GameState["player"],
  dt: number,
): void {
  if (p.moving) {
    const moveSpeed = 4.2;
    p.moveProgress += moveSpeed * dt;
    if (p.moveProgress >= 1) {
      p.tileX = p.targetX;
      p.tileY = p.targetY;
      p.x = p.tileX;
      p.y = p.tileY;
      p.moving = false;
      p.moveProgress = 0;
      playFootstep();
      if (p.action === "walking") p.action = "idle";

      const egg = state.eggs.find((e) => !e.collected && e.x === p.tileX && e.y === p.tileY);
      if (egg) {
        egg.collected = true;
        state.eggsCollected++;
        state.score += 150;
        playEggCollect();

        if (state.eggsCollected >= state.totalEggs) {
          state.status = "level_won";
          playStageClear();
        }
      }
    } else {
      p.x = p.startX + (p.targetX - p.startX) * p.moveProgress;
      p.y = p.startY + (p.targetY - p.startY) * p.moveProgress;
    }
    return;
  }

  if (!input.direction || p.action === "hit") return;

  if (input.directionChanged || input.direction !== p.dir) {
    p.dir = input.direction;
    p.sameDirTime = 0;
  } else {
    p.sameDirTime += dt;
    if (p.sameDirTime > DIRECTION_HOLD_TO_MOVE_SECONDS) {
      const { dx, dy } = getDirDelta(p.dir);
      const destX = p.tileX + dx;
      const destY = p.tileY + dy;

      if (
        isWalkableForPlayer(
          destX,
          destY,
          state.grid,
          state.filledLava,
          state.mounds,
          state.blocks,
          state.hammers,
        )
      ) {
        p.moving = true;
        p.moveProgress = 0;
        p.startX = p.tileX;
        p.startY = p.tileY;
        p.targetX = destX;
        p.targetY = destY;
        p.action = "walking";
      }
    }
  }
}

export function updateFlames(
  state: GameState,
  dt: number,
  gridCols: number,
  gridRows: number,
): void {
  for (let i = state.flames.length - 1; i >= 0; i--) {
    const flame = state.flames[i];
    const { dx, dy } = getDirDelta(flame.dir);
    flame.x += dx * flame.speed * dt;
    flame.y += dy * flame.speed * dt;

    const curCol = Math.floor(flame.x + 0.5);
    const curRow = Math.floor(flame.y + 0.5);

    if (curCol < 0 || curCol >= gridCols || curRow < 0 || curRow >= gridRows) {
      state.flames.splice(i, 1);
      continue;
    }

    const cell = state.grid[curRow][curCol];
    const hitMound = state.mounds.some((m) => m.x === curCol && m.y === curRow);
    if (cell === "wall" || cell === "volcano" || hitMound) {
      state.flames.splice(i, 1);
      continue;
    }

    const petrifiedBlock = state.blocks.find(
      (block) =>
        block.isPetrifiedCreature && Math.hypot(flame.x - block.x, flame.y - block.y) < 0.65,
    );
    if (petrifiedBlock) {
      petrifiedBlock.petrifiedAgeSeconds = 0;
      state.flames.splice(i, 1);
      continue;
    }

    let creatureHit = false;
    for (let c = state.creatures.length - 1; c >= 0; c--) {
      const cr = state.creatures[c];
      if (!cr.alive) continue;
      const dist = Math.hypot(flame.x - cr.x, flame.y - cr.y);
      if (dist < 0.65) {
        cr.alive = false;
        creatureHit = true;
        playCalcine();
        state.score += 75;

        const blockTileX = Math.max(0, Math.min(gridCols - 1, Math.round(cr.x)));
        const blockTileY = Math.max(0, Math.min(gridRows - 1, Math.round(cr.y)));

        state.blocks.push({
          id: `block-${Date.now()}-${Math.random()}`,
          isPetrifiedCreature: true,
          petrifiedAgeSeconds: 0,
          x: blockTileX,
          y: blockTileY,
          tileX: blockTileX,
          tileY: blockTileY,
          sliding: false,
          slideDir: null,
          speed: 8.5,
        });

        state.creatures.splice(c, 1);
        break;
      }
    }

    if (creatureHit) {
      state.flames.splice(i, 1);
    }
  }
}

export function updateBlocks(
  state: GameState,
  dt: number,
  gridCols: number,
  gridRows: number,
): void {
  for (const spring of state.springs) {
    if (spring.animationElapsedSeconds === undefined) continue;
    if (spring.animationPhase === "compressing") {
      spring.animationElapsedSeconds = Math.min(
        SPRING_COMPRESSION_DURATION_SECONDS,
        spring.animationElapsedSeconds + dt,
      );
      if (spring.animationElapsedSeconds >= SPRING_COMPRESSION_DURATION_SECONDS) {
        spring.animationPhase = "separating";
      }
    } else if (spring.animationPhase === "separating") {
      const block = state.blocks.find((candidate) => candidate.springBounceId === spring.id);
      if (
        !block ||
        (block.slideDir !== oppositeDirection(spring.direction) &&
          Math.hypot(block.x - spring.mechanism.x, block.y - spring.mechanism.y) > 0.5)
      ) {
        spring.animationPhase = "releasing";
      }
    } else {
      spring.animationElapsedSeconds += dt;
    }

    if (
      spring.animationPhase === "releasing" &&
      spring.animationElapsedSeconds >= SPRING_ANIMATION_DURATION_SECONDS
    ) {
      spring.animationElapsedSeconds = undefined;
      spring.animationPhase = undefined;
    }
  }

  for (let bIdx = state.blocks.length - 1; bIdx >= 0; bIdx--) {
    const block = state.blocks[bIdx];
    const hammerPauseSeconds = block.hammerPauseSeconds ?? 0;
    if (hammerPauseSeconds > 0) {
      block.hammerPauseSeconds = Math.max(0, hammerPauseSeconds - dt);
      continue;
    }
    const springPauseSeconds = block.springPauseSeconds ?? 0;
    if (springPauseSeconds > 0) {
      block.springPauseSeconds = Math.max(0, springPauseSeconds - dt);
      continue;
    }
    if (!block.sliding || !block.slideDir) continue;

    const previousX = block.x;
    const previousY = block.y;
    const { dx, dy } = getDirDelta(block.slideDir);
    block.x += dx * block.speed * dt;
    block.y += dy * block.speed * dt;
    applyBlockPlayerHit(state, previousX, previousY, block.x, block.y);

    const activeSpring = state.springs.find(
      (candidate) =>
        block.springBounceId !== candidate.id &&
        block.slideDir === oppositeDirection(candidate.direction) &&
        isApproachingSpringMechanism(previousX, previousY, block.x, block.y, candidate, dx, dy),
    );
    if (activeSpring) {
      activeSpring.animationElapsedSeconds = 0;
      activeSpring.animationPhase = "compressing";
      block.springBounceId = activeSpring.id;
    }

    const currentTileX = Math.round(block.x);
    const currentTileY = Math.round(block.y);
    const spring = findSpringAt(state.springs, currentTileX, currentTileY);
    if (spring) {
      const mechanism = findSpringAtMechanism(state.springs, currentTileX, currentTileY);
      const validApproach =
        mechanism === spring && block.slideDir === oppositeDirection(spring.direction);
      const approachingMechanism = block.springBounceId === spring.id && validApproach;
      if (approachingMechanism) {
        const distanceToMechanism = Math.hypot(
          block.x - spring.mechanism.x,
          block.y - spring.mechanism.y,
        );
        if (distanceToMechanism <= block.speed * dt) {
          block.x = spring.mechanism.x;
          block.y = spring.mechanism.y;
          block.tileX = spring.mechanism.x;
          block.tileY = spring.mechanism.y;
          block.slideDir = spring.direction;
          spring.animationPhase = "separating";
          block.springPauseSeconds = Math.max(
            0,
            SPRING_COMPRESSION_DURATION_SECONDS - (spring.animationElapsedSeconds ?? 0),
          );
          continue;
        }
      }

      const isLeavingCompressedSpring =
        block.springBounceId === spring.id && block.slideDir === spring.direction;
      if (!validApproach && !approachingMechanism && !isLeavingCompressedSpring) {
        block.x = currentTileX - dx;
        block.y = currentTileY - dy;
        block.tileX = currentTileX - dx;
        block.tileY = currentTileY - dy;
        block.sliding = false;
        block.slideDir = null;
        playBlockStop();
        continue;
      }
    } else if (block.springBounceId) {
      block.springBounceId = undefined;
    }

    const nextCheckX = currentTileX + dx;
    const nextCheckY = currentTileY + dy;
    const incomingDirection = block.slideDir;
    const hit = findHammerImpactAt(state.hammers, currentTileX, currentTileY, incomingDirection);
    if (hit) {
      block.x = currentTileX;
      block.y = currentTileY;
      block.tileX = currentTileX;
      block.tileY = currentTileY;
      block.slideDir = rotateDirCW(block.slideDir);
      block.hammerPauseSeconds = HAMMER_SWING_DURATION_SECONDS;
      const hammerIdx = state.hammers.findIndex((h) => h.id === hit.id);
      if (hammerIdx >= 0) {
        const hammer = state.hammers[hammerIdx];
        const targetRotation = getHammerImpactRotation(incomingDirection);
        let rotationDelta = ((targetRotation - hammer.rotation + 540) % 360) - 180;
        if (Math.abs(rotationDelta) < 1) rotationDelta = 360;
        else if (Math.abs(rotationDelta) === 90) rotationDelta = rotationDelta > 0 ? -270 : 270;
        hammer.rotationAnimation = {
          startRotation: hammer.rotation,
          rotationDelta,
          elapsedSeconds: 0,
          durationSeconds: HAMMER_SWING_DURATION_SECONDS,
        };
      }
      continue;
    }

    for (let c = state.creatures.length - 1; c >= 0; c--) {
      const cr = state.creatures[c];
      if (cr.alive && Math.hypot(block.x - cr.x, block.y - cr.y) < 0.7) {
        cr.alive = false;
        state.creatures.splice(c, 1);
        state.score += 50;
      }
    }

    const cellHere =
      currentTileX >= 0 && currentTileX < gridCols && currentTileY >= 0 && currentTileY < gridRows
        ? state.grid[currentTileY][currentTileX]
        : null;

    if (cellHere === "lava" && !state.filledLava[currentTileY][currentTileX]) {
      state.filledLava[currentTileY][currentTileX] = true;
      state.score += 100;
      playLavaFill();
      state.blocks.splice(bIdx, 1);
      continue;
    }

    const isOutOfBounds =
      nextCheckX < 0 || nextCheckX >= gridCols || nextCheckY < 0 || nextCheckY >= gridRows;
    const cellAhead = !isOutOfBounds ? state.grid[nextCheckY][nextCheckX] : "wall";
    const moundAhead = state.mounds.some((m) => m.x === nextCheckX && m.y === nextCheckY);
    const otherBlockAhead = state.blocks.some(
      (o) => o.id !== block.id && o.tileX === nextCheckX && o.tileY === nextCheckY,
    );

    const hitSolidObstacle =
      isOutOfBounds ||
      cellAhead === "wall" ||
      cellAhead === "volcano" ||
      moundAhead ||
      otherBlockAhead;

    if (hitSolidObstacle) {
      if (
        (dx > 0 && block.x >= currentTileX) ||
        (dx < 0 && block.x <= currentTileX) ||
        (dy > 0 && block.y >= currentTileY) ||
        (dy < 0 && block.y <= currentTileY)
      ) {
        block.tileX = currentTileX;
        block.tileY = currentTileY;
        block.x = currentTileX;
        block.y = currentTileY;
        block.sliding = false;
        block.slideDir = null;
        playBlockStop();
      }
    } else {
      block.tileX = currentTileX;
      block.tileY = currentTileY;
    }
  }
}

/**
 * Applies the player's existing hurt/invulnerability behavior when a sliding block touches them.
 */
function applyBlockPlayerHit(
  state: GameState,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
): void {
  const player = state.player;
  if (player.invincibleTimer > 0 || player.action === "hit") return;
  if (distanceToSegment(player.x, player.y, fromX, fromY, toX, toY) >= 0.7) return;

  player.lives -= 1;
  player.action = "hit";
  player.actionTimer = 0.8;
  player.invincibleTimer = 2.0;
  playHurt();

  if (player.lives <= 0) {
    state.status = "game_over";
    return;
  }

  player.x = state.startPlayerPos.x;
  player.y = state.startPlayerPos.y;
  player.tileX = state.startPlayerPos.x;
  player.tileY = state.startPlayerPos.y;
  player.moving = false;
}

/**
 * Measures the shortest distance between a point and a movement segment.
 */
function distanceToSegment(
  pointX: number,
  pointY: number,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
): number {
  const deltaX = endX - startX;
  const deltaY = endY - startY;
  const lengthSquared = deltaX * deltaX + deltaY * deltaY;
  const progress =
    lengthSquared === 0
      ? 0
      : Math.max(
          0,
          Math.min(1, ((pointX - startX) * deltaX + (pointY - startY) * deltaY) / lengthSquared),
        );
  return Math.hypot(pointX - (startX + progress * deltaX), pointY - (startY + progress * deltaY));
}

/**
 * Returns the direction opposite to the spring's launch direction.
 */
function oppositeDirection(direction: Direction): Direction {
  switch (direction) {
    case "up":
      return "down";
    case "down":
      return "up";
    case "left":
      return "right";
    case "right":
      return "left";
  }
}

/**
 * Detects a block approaching a spring's active mechanism face within the trigger distance.
 */
function isApproachingSpringMechanism(
  previousX: number,
  previousY: number,
  blockX: number,
  blockY: number,
  spring: GameState["springs"][number],
  dx: number,
  dy: number,
): boolean {
  const previousDistanceX = spring.mechanism.x - previousX;
  const previousDistanceY = spring.mechanism.y - previousY;
  const distanceX = spring.mechanism.x - blockX;
  const distanceY = spring.mechanism.y - blockY;
  const distanceAlongMovement = distanceX * dx + distanceY * dy;
  const previousDistanceAlongMovement = previousDistanceX * dx + previousDistanceY * dy;
  const distanceAcrossMovement = Math.abs(distanceX * dy - distanceY * dx);
  return (
    previousDistanceAlongMovement > SPRING_TRIGGER_DISTANCE_TILES &&
    distanceAlongMovement <= SPRING_TRIGGER_DISTANCE_TILES &&
    distanceAlongMovement >= -0.5 &&
    distanceAcrossMovement < 0.5
  );
}

export function updateVolcanoes(
  state: GameState,
  dt: number,
  gridCols: number,
  gridRows: number,
): void {
  let activeCreaturesCount =
    state.creatures.filter((creature) => creature.alive).length +
    state.blocks.filter((block) => block.isPetrifiedCreature).length;

  for (const volcano of state.volcanoes) {
    volcano.timer -= dt;
    if (volcano.timer <= 0) {
      volcano.timer = volcano.cooldown;
      if (activeCreaturesCount < volcano.maxCreatures) {
        const dirs: Direction[] = ["down", "left", "right", "up"];
        for (const dir of dirs) {
          const { dx, dy } = getDirDelta(dir);
          const sx = volcano.x + dx;
          const sy = volcano.y + dy;
          if (
            sx >= 0 &&
            sx < gridCols &&
            sy >= 0 &&
            sy < gridRows &&
            (state.grid[sy][sx] === "empty" || state.filledLava[sy][sx]) &&
            !state.mounds.some((m) => m.x === sx && m.y === sy) &&
            !state.blocks.some((b) => b.tileX === sx && b.tileY === sy) &&
            !state.creatures.some((creature) => creature.tileX === sx && creature.tileY === sy)
          ) {
            state.creatures.push({
              id: `creature-${Date.now()}-${Math.random()}`,
              x: sx,
              y: sy,
              tileX: sx,
              tileY: sy,
              dir,
              moveCooldown: CREATURE_MOVE_INTERVAL_SECONDS,
              alive: true,
            });
            playCreatureSpawn();
            activeCreaturesCount++;
            break;
          }
        }
      }
    }
  }
}

export function updateCreatures(
  state: GameState,
  dt: number,
  gridCols: number,
  gridRows: number,
): void {
  const p = state.player;

  for (const creature of state.creatures) {
    if (!creature.alive) continue;

    creature.moveCooldown -= dt;
    if (creature.moveCooldown <= 0) {
      creature.moveCooldown = CREATURE_MOVE_INTERVAL_SECONDS;

      const direction = findDirectionToPlayer(
        creature,
        p,
        state.grid,
        state.filledLava,
        state.mounds,
        state.blocks,
        state.creatures,
      );
      if (direction) {
        creature.dir = direction;
        const { dx, dy } = getDirDelta(direction);
        creature.tileX += dx;
        creature.tileY += dy;
      }
    }

    const remainingX = creature.tileX - creature.x;
    const remainingY = creature.tileY - creature.y;
    const remainingDistance = Math.hypot(remainingX, remainingY);
    const movementDistance = dt / CREATURE_MOVE_INTERVAL_SECONDS;
    if (remainingDistance <= movementDistance) {
      creature.x = creature.tileX;
      creature.y = creature.tileY;
    } else if (remainingDistance > 0) {
      creature.x += (remainingX / remainingDistance) * movementDistance;
      creature.y += (remainingY / remainingDistance) * movementDistance;
    }

    if (p.invincibleTimer === 0 && p.action !== "hit") {
      const distToPlayer = Math.hypot(creature.x - p.x, creature.y - p.y);
      if (distToPlayer < 0.7) {
        p.lives -= 1;
        p.action = "hit";
        p.actionTimer = 0.8;
        p.invincibleTimer = 2.0;
        playHurt();

        if (p.lives <= 0) {
          state.status = "game_over";
        } else {
          p.x = state.startPlayerPos.x;
          p.y = state.startPlayerPos.y;
          p.tileX = state.startPlayerPos.x;
          p.tileY = state.startPlayerPos.y;
          p.moving = false;
        }
      }
    }
  }
}

export function stepGame(state: GameState, dt: number, input: InputState): GameState {
  if (state.status !== "playing") return state;

  const gridCols = state.grid[0]?.length ?? GRID_COLS;
  const gridRows = state.grid.length;
  const levelTimeSeconds = Math.min(state.levelTimeSeconds + dt, state.levelTimeLimitSeconds);
  const nextState: GameState = {
    ...state,
    levelTimeSeconds,
    player: { ...state.player },
    mounds: [...state.mounds],
    blocks: state.blocks.map((b) => ({ ...b })),
    flames: state.flames.map((f) => ({ ...f })),
    blockBreakEffects: state.blockBreakEffects
      .map((effect) => ({ ...effect, timeRemaining: effect.timeRemaining - dt }))
      .filter((effect) => effect.timeRemaining > 0),
    petrifiedSmokeEffects: state.petrifiedSmokeEffects
      .map((effect) => ({ ...effect, timeRemaining: effect.timeRemaining - dt }))
      .filter((effect) => effect.timeRemaining > 0),
    creatures: state.creatures.map((c) => ({ ...c })),
    volcanoes: state.volcanoes.map((v) => ({ ...v })),
    hammers: state.hammers.map((hammer) => ({
      ...hammer,
      rotationAnimation: hammer.rotationAnimation ? { ...hammer.rotationAnimation } : undefined,
    })),
    springs: state.springs.map((spring) => ({ ...spring })),
    eggs: state.eggs.map((e) => ({ ...e })),
    grid: state.grid,
    filledLava: state.filledLava.map((row) => [...row]),
  };

  if (levelTimeSeconds >= state.levelTimeLimitSeconds) {
    nextState.status = "game_over";
    return nextState;
  }

  advanceHammerAnimations(nextState, dt);
  finalizeHammerAnimations(nextState);
  advancePetrifiedBlocks(nextState, dt);

  const p = nextState.player;
  advancePlayerTimers(p, dt);

  handlePlayerActions(nextState, input, p, gridCols, gridRows);
  handleClubSmash(nextState, input, p, gridCols, gridRows);
  advancePlayerMovement(nextState, input, p, dt);

  updateFlames(nextState, dt, gridCols, gridRows);
  updateBlocks(nextState, dt, gridCols, gridRows);
  updateVolcanoes(nextState, dt, gridCols, gridRows);
  updateCreatures(nextState, dt, gridCols, gridRows);

  return nextState;
}
