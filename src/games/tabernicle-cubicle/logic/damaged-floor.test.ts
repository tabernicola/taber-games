import { describe, expect, it, vi } from "vitest";
import { initLevel, stepGame } from "./engine";
import { damageFloorInBlast, isDamagedFloor } from "./engine/damaged-floor";
import { advanceFrozenBalls, updateCreatures } from "./engine/creature-simulation";
import { updateVolcanoes } from "./engine/volcano-spawn";
import { updateBlocks } from "./engine/block-simulation";
import { renderDamagedFloor } from "./renderer/damaged-floor";
import { renderGridBase } from "./renderer/grid";
import { renderRoughGround } from "./renderer/rough";
import type { GameState, LavaCreature } from "./types";

const idle = { direction: null, firePressed: false, clubPressed: false, directionChanged: false };

/** Creates an empty board without unrelated moving entities. */
function createState(): GameState {
  const state = initLevel(0);
  state.grid = Array.from({ length: 7 }, () => Array.from({ length: 10 }, () => "empty"));
  state.filledLava = Array.from({ length: 7 }, () => Array.from({ length: 10 }, () => false));
  state.creatures = [];
  state.blocks = [];
  state.mounds = [];
  state.hammers = [];
  state.springs = [];
  state.volcanoes = [];
  state.eggs = [];
  state.prizes = [];
  state.player.x = state.player.tileX = 0;
  state.player.y = state.player.tileY = 0;
  return state;
}

/** Creates a stationary test creature. */
function creature(x: number, y: number): LavaCreature {
  return {
    id: "creature",
    kind: "ball",
    x,
    y,
    tileX: x,
    tileY: y,
    dir: "right",
    moveCooldown: 99,
    alive: true,
  };
}

describe("bomb-damaged floor", () => {
  it("uses the same exact rounded shape for floor, player and creature damage", () => {
    const shape = [
      "OOOOOOOOO",
      "OOOOXOOOO",
      "OOXXXXXOO",
      "OXXXXXXXO",
      "OOXXXXXOO",
      "OOOOXOOOO",
      "OOOOOOOOO",
    ];
    for (let y = 0; y < shape.length; y++) {
      for (let x = 0; x < shape[y].length; x++) {
        const state = createState();
        state.player.x = state.player.tileX = x;
        state.player.y = state.player.tileY = y;
        state.creatures = [
          { ...creature(x, y), id: "victim", frozenSecondsRemaining: 10 },
          {
            ...creature(4, 3),
            id: "bomb",
            kind: "bomb",
            bombPhase: "priming",
            bombPhaseElapsedSeconds: 0.79,
          },
        ];

        updateCreatures(state, 0.02, 10, 7);

        const affected = shape[y][x] === "X";
        expect(isDamagedFloor(state.damagedFloor, x, y), `floor at ${x},${y}`).toBe(affected);
        expect(state.player.lives === 2, `player at ${x},${y}`).toBe(affected);
        expect(!state.creatures.some((item) => item.id === "victim"), `creature at ${x},${y}`).toBe(
          affected,
        );
      }
    }
  });

  it("damages only existing floor in the bounded blast area when a bomb explodes", () => {
    const state = createState();
    state.grid[1][0] = "wall";
    state.grid[1][1] = "lava";
    state.grid[1][2] = "rough";
    state.grid[1][3] = "help";
    state.grid[2][0] = "lava";
    state.filledLava[2][0] = true;
    state.creatures = [
      { ...creature(1, 2), kind: "bomb", bombPhase: "priming", bombPhaseElapsedSeconds: 0.79 },
    ];

    updateCreatures(state, 0.02, 10, 7);

    expect(state.damagedFloor).toHaveLength(13);
    expect(isDamagedFloor(state.damagedFloor, 0, 1)).toBe(false);
    expect(isDamagedFloor(state.damagedFloor, 1, 1)).toBe(false);
    expect(isDamagedFloor(state.damagedFloor, 2, 1)).toBe(true);
    expect(isDamagedFloor(state.damagedFloor, 3, 1)).toBe(true);
    expect(isDamagedFloor(state.damagedFloor, 0, 2)).toBe(true);
    expect(isDamagedFloor(state.damagedFloor, 5, 2)).toBe(false);
    expect(state.grid[2][0]).toBe("lava");
    expect(state.filledLava[2][0]).toBe(true);
  });

  it("restores tiles after seven game seconds, resets overlaps, and leaves the previous frame intact", () => {
    let state = createState();
    damageFloorInBlast(state, 4, 3);
    expect(state.damagedFloor).toHaveLength(19);
    const initial = state;
    state = stepGame(state, 3, idle);
    expect(initial.damagedFloor[0].timeRemaining).toBe(7);
    damageFloorInBlast(state, 7, 3);
    expect(state.damagedFloor.find((tile) => tile.x === 4 && tile.y === 3)?.timeRemaining).toBe(7);
    expect(state.damagedFloor.find((tile) => tile.x === 1 && tile.y === 3)?.timeRemaining).toBe(4);
    state = stepGame(state, 6.999, idle);
    expect(isDamagedFloor(state.damagedFloor, 4, 3)).toBe(true);
    expect(isDamagedFloor(state.damagedFloor, 1, 3)).toBe(false);
    state = stepGame(state, 0.001, idle);
    expect(state.damagedFloor).toHaveLength(0);
  });

  it("keeps reconstruction paused with the rest of the game", () => {
    const state = createState();
    damageFloorInBlast(state, 4, 3);
    state.status = "paused";
    expect(stepGame(state, 7, idle).damagedFloor[0].timeRemaining).toBe(7);
  });

  it("blocks player entry and cancels an already-started move into broken floor", () => {
    let state = createState();
    state.player.x = state.player.tileX = 2;
    state.player.y = state.player.tileY = 3;
    state.player.dir = "right";
    state.player.sameDirTime = 1;
    state.damagedFloor = [{ x: 3, y: 3, timeRemaining: 7 }];
    const right = { ...idle, direction: "right" as const };
    state = stepGame(state, 0.1, right);
    expect(state.player.moving).toBe(false);
    state.player.moving = true;
    state.player.startX = 2;
    state.player.startY = 3;
    state.player.targetX = 3;
    state.player.targetY = 3;
    state.player.x = 2.4;
    state = stepGame(state, 0.1, right);
    expect(state.player.x).toBe(2);
    expect(state.player.moving).toBe(false);
    state = stepGame(state, 7, right);
    expect(state.player.moving).toBe(true);
  });

  it("blocks walking creatures, volcano spawns, sliding blocks and frozen balls", () => {
    const state = createState();
    state.damagedFloor = [{ x: 3, y: 3, timeRemaining: 7 }];
    const walker = { ...creature(2, 3), moveCooldown: 0, movesSinceRetarget: 0 };
    state.creatures = [walker];
    updateCreatures(state, 0.1, 10, 7);
    expect(walker.tileX).toBe(2);

    state.creatures = [];
    state.volcanoes = [{ x: 3, y: 2, cooldown: 1, timer: 0, direction: "down" }];
    state.grid[2][3] = "volcano";
    state.grid[2][2] = state.grid[2][4] = state.grid[1][3] = "wall";
    updateVolcanoes(state, 0.1, 10, 7);
    expect(state.creatures).toHaveLength(0);

    state.blocks = [
      { id: "block", x: 2, y: 3, tileX: 2, tileY: 3, sliding: true, slideDir: "right", speed: 8 },
    ];
    updateBlocks(state, 0.3, 10, 7);
    expect(state.blocks[0]).toMatchObject({ x: 2, tileX: 2, sliding: false });

    state.blocks = [];
    const frozen = {
      ...creature(2, 3),
      frozenSecondsRemaining: 10,
      pushedDirection: "right" as const,
    };
    state.creatures = [frozen];
    advanceFrozenBalls(state, 0.3);
    expect(frozen).toMatchObject({ x: 2, tileX: 2, pushedDirection: undefined });
  });

  it("draws stable, irregular fragments that emerge and reassemble differently on each tile", () => {
    let paths: number[][][] = [];
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      beginPath: () => paths.push([]),
      moveTo: (x: number, y: number) => paths.at(-1)!.push([x, y]),
      lineTo: (x: number, y: number) => paths.at(-1)!.push([x, y]),
      closePath: vi.fn(),
      fill: vi.fn(),
      strokeRect: vi.fn(),
      globalAlpha: 1,
    } as unknown as CanvasRenderingContext2D;
    /** Calculates the area covered by all fragment polygons. */
    const area = () =>
      paths.reduce(
        (total, polygon) =>
          total +
          Math.abs(
            polygon.reduce((sum, point, index) => {
              const next = polygon[(index + 1) % polygon.length];
              return sum + point[0] * next[1] - next[0] * point[1];
            }, 0),
          ) /
            2,
        0,
      );

    const tile = { x: 2, y: 3, timeRemaining: 7 };
    renderDamagedFloor(ctx, tile, 0, 0, 20, 30, "brown", "black");
    const initial = paths;
    const initialArea = area();
    expect(initial).toHaveLength(9);
    expect(new Set(initial.map((path) => path.length)).size).toBeGreaterThan(1);
    paths = [];
    renderDamagedFloor(ctx, tile, 0, 0, 20, 30, "brown", "black");
    expect(paths).toEqual(initial);
    paths = [];
    renderDamagedFloor(ctx, { ...tile, x: 3 }, 0, 0, 20, 30, "brown", "black");
    expect(paths).not.toEqual(initial);
    paths = [];
    renderDamagedFloor(ctx, { ...tile, timeRemaining: 3.5 }, 0, 0, 20, 30, "brown", "black");
    expect(area()).toBeGreaterThan(initialArea);
    expect(area()).toBeLessThan(1);
    paths = [];
    renderDamagedFloor(ctx, { ...tile, timeRemaining: 0 }, 0, 0, 20, 30, "brown", "black");
    expect(area()).toBeCloseTo(1, 10);
  });

  it("draws lava beneath damaged rough ground instead of painting the rough layer over it", () => {
    const state = createState();
    state.grid = [["rough"]];
    state.filledLava = [[false]];
    state.damagedFloor = [{ x: 0, y: 0, timeRemaining: 7 }];
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      strokeRect: vi.fn(),
      fillRect: vi.fn(),
      globalAlpha: 1,
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    } as unknown as CanvasRenderingContext2D;
    renderGridBase(ctx, state, 20, 30, 0, null);
    expect(ctx.createLinearGradient).toHaveBeenCalledOnce();
    expect(ctx.fill).toHaveBeenCalledTimes(9);
    renderRoughGround(ctx, state, 20, 30);
    expect(ctx.fillRect).toHaveBeenCalledTimes(1);
  });
});
