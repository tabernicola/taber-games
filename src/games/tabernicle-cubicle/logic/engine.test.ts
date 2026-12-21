import { describe, it, expect, vi } from "vitest";
import {
  applyTimeBonusTick,
  initLevel,
  stepGame,
  isWalkableForCreature,
  isWalkableForPlayer,
} from "./engine";
import { DEFAULT_LEVEL_TIME_LIMIT_SECONDS, GRID_COLS, GRID_ROWS } from "./types";
import { SPRING_TRIGGER_DISTANCE_TILES } from "./springs";
import { LEVELS } from "./levels";
import type { LevelDef } from "./types";
import { advanceFrozenBalls, updateCreatures, updateFlames } from "./engine/creature-simulation";
import { updateVolcanoes } from "./engine/volcano-spawn";
import {
  BOMB_MOVE_INTERVAL_SECONDS,
  BOMB_SLOW_MOVE_INTERVAL_SECONDS,
  RUNNER_FREEZE_DURATION_SECONDS,
  RUNNER_MOVE_INTERVAL_SECONDS,
  GOLEM_KICK_IMPACT_TIME_SECONDS,
  PLAYER_PUSH_IMPACT_TIME_SECONDS,
  ENEMY_BREAK_ANIMATION_DURATION_SECONDS,
  VOLCANO_OPEN_DURATION_SECONDS,
} from "./engine/constants";

/**
 * Creates a small valid board with one spring marker for engine tests.
 */
function createSpringLevel(marker: string): LevelDef {
  const map: string[][] = Array.from({ length: 8 }, (_, y) =>
    Array.from({ length: 8 }, (_, x) => (x === 0 || x === 7 || y === 0 || y === 7 ? "#" : ".")),
  );
  map[1]![1] = "P";
  map[1]![6] = "E";
  map[3]![3] = marker;

  return {
    ...LEVELS[0]!,
    columns: 8,
    rows: 8,
    map: map.map((row) => row.join("")),
  };
}

/** Creates a compact level containing one runner and two volcanoes. */
function createRunnerTestLevel(): LevelDef {
  const map: string[][] = Array.from({ length: 8 }, (_, y) =>
    Array.from({ length: 8 }, (_, x) => (x === 0 || x === 7 || y === 0 || y === 7 ? "#" : ".")),
  );
  map[1]![1] = "P";
  map[6]![6] = "E";
  map[3]![3] = "N";
  map[1]![5] = "V";
  map[5]![1] = "V";
  return {
    ...LEVELS[0]!,
    columns: 8,
    rows: 8,
    maxCreatures: 6,
    map: map.map((row) => row.join("")),
  };
}

/** Starts every due volcano spawn and runs the opening animation until creatures appear. */
function spawnFromVolcanoes(state: Parameters<typeof updateVolcanoes>[0]): void {
  updateVolcanoes(state, 0, 8, 8);
  updateVolcanoes(state, VOLCANO_OPEN_DURATION_SECONDS, 8, 8);
}

describe("Tabernicle Cubicle Engine", () => {
  it("initializes and collects dessert prizes without affecting egg completion", () => {
    const terrainMap = [
      "########",
      "#......#",
      "#......#",
      "#......#",
      "#......#",
      "#......#",
      "#......#",
      "########",
    ];
    const elementsMap = [
      "........",
      ".P......",
      "..abcd..",
      "........",
      "........",
      "........",
      "......E.",
      "........",
    ];
    const level: LevelDef = {
      ...LEVELS[0]!,
      columns: 8,
      rows: 8,
      terrainMap,
      elementsMap,
      map: terrainMap,
    };
    let state = initLevel(0, 3, 0, [level]);

    expect(state.prizes.map((prize) => prize.marker)).toEqual(["a", "b", "c", "d"]);
    expect(state.prizes.map((prize) => [prize.x, prize.y])).toEqual([
      [2, 2],
      [3, 2],
      [4, 2],
      [5, 2],
    ]);

    for (const [index, points] of [400, 600, 1000, 1500].entries()) {
      const prize = state.prizes[index]!;
      state.player.tileX = prize.x;
      state.player.tileY = prize.y;
      state = stepGame(state, 0.01, {
        direction: null,
        firePressed: false,
        clubPressed: false,
        directionChanged: false,
      });
      expect(state.prizes[index]!.collected).toBe(true);
      expect(state.score).toBe(
        [400, 600, 1000, 1500].slice(0, index + 1).reduce((a, b) => a + b, 0),
      );
      expect(state.prizeScoreEffects.at(-1)?.text).toBe(`${points}`);
      expect(state.status).toBe("playing");
      expect(state.totalEggs).toBe(1);
    }
  });

  it("makes volcanoes spawn the enemy kinds that are missing", () => {
    const level = createRunnerTestLevel();
    const map = level.map.map((row) => row.split(""));
    map[4]![4] = "C";
    level.map = map.map((row) => row.join(""));
    level.maxBalls = 2;
    level.maxRunners = 1;
    level.maxBombs = 0;
    const state = initLevel(0, 3, 0, [level]);

    expect(state.creatures.map((creature) => creature.kind)).toEqual(["runner", "ball"]);
    expect(state.volcanoes).toHaveLength(2);
    state.volcanoes.forEach((volcano) => {
      volcano.timer = 0;
    });
    spawnFromVolcanoes(state);

    expect(state.creatures.filter((creature) => creature.kind === "ball")).toHaveLength(2);
    expect(state.creatures.filter((creature) => creature.kind === "runner")).toHaveLength(1);
    expect(state.creatures.filter((creature) => creature.kind === "bomb")).toHaveLength(0);
  });

  it("lets several volcanoes cover a larger shortfall of one kind", () => {
    const level = createRunnerTestLevel();
    level.maxBalls = 0;
    level.maxRunners = 3;
    level.maxBombs = 0;
    const state = initLevel(0, 3, 0, [level]);
    state.volcanoes.forEach((volcano) => {
      volcano.timer = 0;
    });
    spawnFromVolcanoes(state);

    expect(state.creatures.filter((creature) => creature.kind === "runner")).toHaveLength(3);
  });

  it("makes runners chase the player instead of walking toward pivots", () => {
    const state = initLevel(0, 3, 0, [createRunnerTestLevel()]);
    const runner = state.creatures.find((creature) => creature.kind === "runner")!;
    state.creatures = [runner];
    runner.tileX = runner.x = 2;
    runner.tileY = runner.y = 3;
    runner.moveCooldown = RUNNER_MOVE_INTERVAL_SECONDS;
    state.mounds = [{ x: 2, y: 5 }];
    state.player.tileX = 6;
    state.player.tileY = 3;

    updateCreatures(state, RUNNER_MOVE_INTERVAL_SECONDS + 0.001, 8, 8);
    expect([runner.tileX, runner.tileY]).toEqual([3, 3]);
    expect(state.mounds).toHaveLength(1);
  });

  it("routes a runner around a wall instead of patrolling the wall face", () => {
    const state = initLevel(0, 3, 0, [createRunnerTestLevel()]);
    const runner = state.creatures.find((creature) => creature.kind === "runner")!;
    state.creatures = [runner];
    runner.tileX = runner.x = 2;
    runner.tileY = runner.y = 3;
    runner.moveCooldown = RUNNER_MOVE_INTERVAL_SECONDS;
    state.grid[3][3] = "wall";
    state.grid[4][3] = "empty";
    state.player.tileX = 6;
    state.player.tileY = 3;

    for (let step = 0; step < 8; step++) {
      updateCreatures(state, RUNNER_MOVE_INTERVAL_SECONDS + 0.001, 8, 8);
    }

    expect(
      Math.abs(runner.tileX - state.player.tileX) + Math.abs(runner.tileY - state.player.tileY),
    ).toBeLessThan(4);
  });

  it("does not reverse a runner into its previous tile when an open route exists", () => {
    const state = initLevel(0, 3, 0, [createRunnerTestLevel()]);
    const runner = state.creatures.find((creature) => creature.kind === "runner")!;
    state.creatures = [runner];
    runner.tileX = runner.x = 4;
    runner.tileY = runner.y = 3;
    runner.previousTileX = 3;
    runner.previousTileY = 3;
    runner.moveCooldown = RUNNER_MOVE_INTERVAL_SECONDS;
    state.player.tileX = 1;
    state.player.tileY = 3;

    updateCreatures(state, RUNNER_MOVE_INTERVAL_SECONDS + 0.001, 8, 8);

    expect([runner.tileX, runner.tileY]).not.toEqual([3, 3]);
  });

  it("removes an adjacent pivot after three turns only when the runner is blocked on all sides", () => {
    const state = initLevel(0, 3, 0, [createRunnerTestLevel()]);
    const runner = state.creatures.find((creature) => creature.kind === "runner")!;
    state.creatures = [runner];
    runner.tileX = runner.x = 3;
    runner.tileY = runner.y = 3;
    runner.dir = "up";
    runner.moveCooldown = RUNNER_MOVE_INTERVAL_SECONDS;
    state.mounds = [
      { x: 3, y: 2 },
      { x: 3, y: 4 },
      { x: 2, y: 3 },
      { x: 4, y: 3 },
    ];
    state.player.tileX = 6;
    state.player.tileY = 6;

    updateCreatures(state, 0.4, 8, 8);
    updateCreatures(state, 0.4, 8, 8);
    expect(state.mounds).toHaveLength(4);
    updateCreatures(state, 0.4, 8, 8);
    expect(state.mounds).toHaveLength(3);
    expect(state.mounds.some((mound) => mound.x === 3 && mound.y === 2)).toBe(false);
    expect(runner.tileX).toBe(3);
    expect(runner.tileY).toBe(3);
  });

  it("freezes runners for the petrified block lifetime, then resumes movement", () => {
    const state = initLevel(0, 3, 0, [createRunnerTestLevel()]);
    const runner = state.creatures.find((creature) => creature.kind === "runner")!;
    state.creatures = [runner];
    runner.x = runner.tileX = 3;
    runner.y = runner.tileY = 3;
    state.player.tileX = 5;
    state.player.tileY = 3;
    state.flames = [
      { id: "test-flame", x: 3, y: 3, dir: "right", speed: 0, alive: true, originX: 3, originY: 3 },
    ];

    updateFlames(state, 0, 8, 8);
    expect(runner.frozenSecondsRemaining).toBe(RUNNER_FREEZE_DURATION_SECONDS);
    expect(state.blocks).toHaveLength(0);
    updateCreatures(state, RUNNER_FREEZE_DURATION_SECONDS, 8, 8);
    expect(runner.frozenSecondsRemaining).toBe(0);
    expect(runner.thawingSecondsRemaining).toBe(0);
    expect(runner.tileX).toBe(3);
    updateCreatures(state, 0, 8, 8);
    expect(runner.thawingSecondsRemaining).toBeUndefined();
    expect(runner.tileX).toBe(3);
    updateCreatures(state, RUNNER_MOVE_INTERVAL_SECONDS + 0.001, 8, 8);
    expect(runner.tileX).toBe(4);
  });

  it("starts walking sooner after turning when direction is held", () => {
    let state = initLevel(0);
    let startX = -1;
    let startY = -1;
    for (let y = 1; y < GRID_ROWS - 1 && startX === -1; y++) {
      for (let x = 1; x < GRID_COLS - 2; x++) {
        const startIsWalkable = isWalkableForPlayer(
          x,
          y,
          state.grid,
          state.filledLava,
          state.mounds,
          state.blocks,
        );
        const targetIsWalkable = isWalkableForPlayer(
          x + 1,
          y,
          state.grid,
          state.filledLava,
          state.mounds,
          state.blocks,
        );
        if (startIsWalkable && targetIsWalkable) {
          startX = x;
          startY = y;
          break;
        }
      }
    }

    expect(startX).toBeGreaterThanOrEqual(1);
    state.player.tileX = startX;
    state.player.tileY = startY;
    state.player.x = startX;
    state.player.y = startY;
    state.player.dir = "down";
    state.player.startX = startX;
    state.player.startY = startY;
    state.player.targetX = startX;
    state.player.targetY = startY;

    const heldRight = {
      direction: "right" as const,
      firePressed: false,
      clubPressed: false,
      directionChanged: false,
    };

    state = stepGame(state, 0.016, { ...heldRight, directionChanged: true });
    expect(state.player.dir).toBe("right");
    expect(state.player.moving).toBe(false);

    state = stepGame(state, 0.04, heldRight);
    state = stepGame(state, 0.04, heldRight);
    expect(state.player.moving).toBe(false);

    state = stepGame(state, 0.04, heldRight);
    expect(state.player.moving).toBe(true);
    expect(state.player.targetX).toBe(startX + 1);
    expect(state.player.targetY).toBe(startY);
  });

  it("initializes Level 1 with 21 cols, 14 rows and valid state", () => {
    const state = initLevel(0);
    expect(state.grid.length).toBe(GRID_ROWS);
    expect(state.grid[0].length).toBe(GRID_COLS);
    expect(state.player.lives).toBe(3);
    expect(state.status).toBe("playing");
    expect(state.totalEggs).toBeGreaterThan(0);
    expect(state.creatures.some((creature) => (creature.frozenSecondsRemaining ?? 0) > 0)).toBe(
      true,
    );
    expect(state.levelTimeLimitSeconds).toBe(DEFAULT_LEVEL_TIME_LIMIT_SECONDS);
  });

  it("initializes and enforces the configured level dimensions", () => {
    const level = {
      ...LEVELS[0]!,
      columns: 8,
      rows: 8,
      map: [
        "########",
        "#P....E#",
        "#......#",
        "#......#",
        "#......#",
        "#......#",
        "#......#",
        "########",
      ],
    };
    const state = initLevel(0, 3, 0, [level]);

    expect(state.grid).toHaveLength(8);
    expect(state.grid[0]).toHaveLength(8);
    expect(
      isWalkableForPlayer(8, 1, state.grid, state.filledLava, state.mounds, state.blocks),
    ).toBe(false);
  });

  it("keeps terrain under starting objects when initializing layered levels", () => {
    const terrainMap = Array.from({ length: 8 }, (_, y) =>
      Array.from({ length: 8 }, (_, x) =>
        x === 0 || x === 7 || y === 0 || y === 7 ? "#" : ".",
      ).join(""),
    );
    const elements = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => "."));
    terrainMap[1] = `${terrainMap[1]!.slice(0, 1)}S${terrainMap[1]!.slice(2)}`;
    terrainMap[2] = `${terrainMap[2]!.slice(0, 1)}~${terrainMap[2]!.slice(2)}`;
    elements[1]![1] = "P";
    elements[2]![1] = "E";
    const level = {
      ...LEVELS[0]!,
      columns: 8,
      rows: 8,
      map: terrainMap,
      terrainMap,
      elementsMap: elements.map((row) => row.join("")),
    };

    const state = initLevel(0, 3, 0, [level]);

    expect(state.player.tileX).toBe(1);
    expect(state.player.tileY).toBe(1);
    expect(state.grid[1]?.[1]).toBe("rough");
    expect(state.eggs[0]).toMatchObject({ x: 1, y: 2 });
    expect(state.grid[2]?.[1]).toBe("lava");
  });

  it("initializes a complete hammer footprint from the editor map", () => {
    const hammerMap = Array.from({ length: 8 }, (_, y) =>
      Array.from({ length: 8 }, (_, x) =>
        x === 0 || x === 7 || y === 0 || y === 7 ? "#" : ".",
      ).join(""),
    );
    hammerMap[1] = "#P....E#";
    for (let row = 3; row <= 5; row++) {
      hammerMap[row] = `${hammerMap[row]!.slice(0, 3)}HHH${hammerMap[row]!.slice(6)}`;
    }
    const state = initLevel(0, 3, 0, [{ ...LEVELS[0]!, columns: 8, rows: 8, map: hammerMap }]);

    expect(state.hammers).toHaveLength(1);
    expect(state.hammers[0]).toMatchObject({ centerX: 4, centerY: 4 });
  });

  it("initializes each hammer marker in the selected direction", () => {
    const cases = [
      { marker: "H", rotation: 0 },
      { marker: "I", rotation: 90 },
      { marker: "J", rotation: 180 },
      { marker: "K", rotation: 270 },
    ];

    for (const { marker, rotation } of cases) {
      const hammerMap = Array.from({ length: 8 }, (_, y) =>
        Array.from({ length: 8 }, (_, x) =>
          x === 0 || x === 7 || y === 0 || y === 7 ? "#" : ".",
        ).join(""),
      );
      hammerMap[1] = "#P....E#";
      for (let row = 3; row <= 5; row++) {
        hammerMap[row] = `${hammerMap[row]!.slice(0, 3)}HHH${hammerMap[row]!.slice(6)}`;
      }
      hammerMap[4] = `${hammerMap[4]!.slice(0, 4)}${marker}${hammerMap[4]!.slice(5)}`;

      const state = initLevel(0, 3, 0, [{ ...LEVELS[0]!, columns: 8, rows: 8, map: hammerMap }]);
      expect(state.hammers[0]?.rotation).toBe(rotation);
    }
  });

  it("initializes a newly rotated hammer from the direction layer", () => {
    const level = createRunnerTestLevel();
    const map = Array.from({ length: 8 }, () => "........");
    const hammerMap = level.map.map((row) => row.split(""));
    for (let row = 3; row <= 5; row++) {
      hammerMap[row]![3] = "H";
      hammerMap[row]![4] = "H";
      hammerMap[row]![5] = "H";
    }
    const directionRows = map.map((row) => row.split(""));
    directionRows[4]![4] = "v";

    const state = initLevel(0, 3, 0, [
      {
        ...level,
        map: hammerMap.map((row) => row.join("")),
        elementDirections: directionRows.map((row) => row.join("")),
      },
    ]);

    expect(state.hammers[0]?.rotation).toBe(180);
  });

  it("applies rotated directions to the player, enemies, and volcanoes", () => {
    const level = createRunnerTestLevel();
    const directions = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => "."));
    directions[1]![1] = ">";
    directions[3]![3] = "<";
    directions[1]![5] = "^";
    directions[5]![1] = "v";
    level.elementDirections = directions.map((row) => row.join(""));
    level.maxBalls = 2;
    level.maxRunners = 1;
    level.maxBombs = 0;

    const state = initLevel(0, 3, 0, [level]);

    expect(state.player.dir).toBe("right");
    expect(state.creatures.find((creature) => creature.kind === "runner")?.dir).toBe("left");
    expect(state.volcanoes.map((volcano) => volcano.direction)).toEqual(["up", "down"]);
    state.volcanoes.forEach((volcano) => {
      volcano.timer = 0;
    });
    spawnFromVolcanoes(state);
    const balls = state.creatures.filter((creature) => creature.kind === "ball");
    expect(balls.map((creature) => creature.dir)).toEqual(["up", "down"]);
  });

  it("keeps the selected level visual style in game state", () => {
    const level = {
      ...LEVELS[0]!,
      visualStyleId: "ice" as const,
    };

    expect(initLevel(0, 3, 0, [level]).visualStyleId).toBe("ice");
    expect(initLevel(0).visualStyleId).toBe("classic");
  });

  it("loads the two-cell spring as a spring device", () => {
    const state = initLevel(10);

    expect(state.springs).toHaveLength(1);
    expect(state.springs[0]?.cells).toHaveLength(2);
    expect(state.springs[0]?.direction).toBe("right");
    expect(state.grid[state.springs[0]!.cells[0]!.y][state.springs[0]!.cells[0]!.x]).toBe("spring");
    expect(state.mounds).toHaveLength(0);
  });

  it("bounces blocks away from the legacy launcher's right-facing mechanism", () => {
    let state = initLevel(10);
    state.blocks = [
      {
        id: "legacy-spring-impact",
        x: 7,
        y: 3,
        tileX: 7,
        tileY: 3,
        sliding: true,
        slideDir: "left",
        speed: 8.5,
      },
    ];

    for (let frame = 0; frame < 40 && (state.blocks[0]?.springPauseSeconds ?? 0) <= 0; frame++) {
      state = stepGame(state, 1 / 60, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
    }

    expect(state.blocks[0]?.slideDir).toBe("right");
    expect(state.blocks[0]?.springPauseSeconds).toBeGreaterThan(0);
  });

  it("initializes oriented springs in all four directions and blocks movement across them", () => {
    const cases = [
      { marker: "R", direction: "right", mechanism: { x: 4, y: 3 } },
      { marker: "L", direction: "left", mechanism: { x: 2, y: 3 } },
      { marker: "U", direction: "up", mechanism: { x: 3, y: 2 } },
      { marker: "D", direction: "down", mechanism: { x: 3, y: 4 } },
    ] as const;

    for (const { marker, direction, mechanism } of cases) {
      const state = initLevel(0, 3, 0, [createSpringLevel(marker)]);
      const spring = state.springs[0]!;

      expect(spring.direction).toBe(direction);
      expect(spring.mechanism).toEqual(mechanism);
      expect(spring.cells).toHaveLength(2);
      for (const cell of spring.cells) {
        expect(state.grid[cell.y]?.[cell.x]).toBe("spring");
        expect(
          isWalkableForPlayer(
            cell.x,
            cell.y,
            state.grid,
            state.filledLava,
            state.mounds,
            state.blocks,
          ),
        ).toBe(false);
        expect(
          isWalkableForCreature(
            cell.x,
            cell.y,
            state.grid,
            state.filledLava,
            state.mounds,
            state.blocks,
          ),
        ).toBe(false);
      }
    }
  });

  it("applies the direction layer to a spring without changing its base marker", () => {
    const level = createSpringLevel("U");
    const directions = Array.from({ length: 8 }, () => "........".split(""));
    directions[3]![3] = ">";
    level.elementDirections = directions.map((row) => row.join(""));
    level.maxBalls = 2;
    level.maxRunners = 1;
    level.maxBombs = 0;

    const state = initLevel(0, 3, 0, [level]);

    expect(state.springs[0]).toMatchObject({
      direction: "right",
      base: { x: 3, y: 3 },
      mechanism: { x: 4, y: 3 },
    });
  });

  it("applies a saved rotation to a legacy two-cell spring", () => {
    const level = createSpringLevel("M");
    const row = level.map[3]!;
    level.map[3] = `${row.slice(0, 4)}M${row.slice(5)}`;
    const directions = Array.from({ length: 8 }, () => "........".split(""));
    directions[3]![3] = "^";
    level.elementDirections = directions.map((line) => line.join(""));

    const state = initLevel(0, 3, 0, [level]);

    expect(state.springs[0]).toMatchObject({
      direction: "up",
      base: { x: 3, y: 3 },
      mechanism: { x: 3, y: 2 },
    });
    expect(state.springs).toHaveLength(1);
  });

  it("bounces a block only when it strikes the spring mechanism face", () => {
    const cases = [
      { marker: "R", x: 5, y: 3, incoming: "left", outgoing: "right" },
      { marker: "L", x: 1, y: 3, incoming: "right", outgoing: "left" },
      { marker: "U", x: 3, y: 1, incoming: "down", outgoing: "up" },
      { marker: "D", x: 3, y: 5, incoming: "up", outgoing: "down" },
    ] as const;

    for (const { marker, x, y, incoming, outgoing } of cases) {
      const impactState = initLevel(0, 3, 0, [createSpringLevel(marker)]);
      impactState.blocks = [
        {
          id: "spring-impact",
          x,
          y,
          tileX: x,
          tileY: y,
          sliding: true,
          slideDir: incoming,
          speed: 8.5,
        },
      ];
      let approachState = impactState;
      for (
        let frame = 0;
        frame < 20 && approachState.springs[0]?.animationElapsedSeconds === undefined;
        frame++
      ) {
        approachState = stepGame(approachState, 1 / 60, {
          direction: null,
          firePressed: false,
          clubPressed: false,
        });
      }
      const approachingBlock = approachState.blocks[0]!;
      const approachDistance = Math.hypot(
        approachingBlock.x - approachState.springs[0]!.mechanism.x,
        approachingBlock.y - approachState.springs[0]!.mechanism.y,
      );
      expect(approachDistance, marker).toBeGreaterThan(0);
      expect(approachDistance, marker).toBeLessThanOrEqual(SPRING_TRIGGER_DISTANCE_TILES);
      expect(approachingBlock.slideDir).toBe(incoming);

      let bouncedState = approachState;
      for (
        let frame = 0;
        frame < 20 && (bouncedState.blocks[0]?.springPauseSeconds ?? 0) <= 0;
        frame++
      ) {
        bouncedState = stepGame(bouncedState, 1 / 60, {
          direction: null,
          firePressed: false,
          clubPressed: false,
        });
      }

      expect(bouncedState.blocks[0]?.slideDir).toBe(outgoing);
      expect(bouncedState.blocks[0]?.sliding).toBe(true);
      expect(bouncedState.blocks[0]?.springPauseSeconds).toBeGreaterThan(0);
      expect(bouncedState.springs[0]?.animationElapsedSeconds).toBeGreaterThan(0);
      expect(bouncedState.springs[0]?.animationPhase).toBe("separating");
      let releasedState = stepGame(bouncedState, 0.5, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
      expect(releasedState.blocks[0]?.springPauseSeconds).toBe(0);
      expect(releasedState.springs[0]?.animationPhase).toBe("separating");
      expect(releasedState.springs[0]?.animationElapsedSeconds).toBe(
        bouncedState.springs[0]?.animationElapsedSeconds,
      );
      for (let frame = 0; frame < 8; frame++) {
        releasedState = stepGame(releasedState, 1 / 60, {
          direction: null,
          firePressed: false,
          clubPressed: false,
        });
      }
      const block = releasedState.blocks[0]!;
      const spring = releasedState.springs[0]!;
      const distanceFromMechanism = Math.hypot(
        block.x - spring.mechanism.x,
        block.y - spring.mechanism.y,
      );
      expect(distanceFromMechanism, marker).toBeGreaterThan(0.5);
      expect(releasedState.springs[0]?.animationPhase).toBe("releasing");
      expect(releasedState.springs[0]?.animationElapsedSeconds).toBeGreaterThan(
        bouncedState.springs[0]?.animationElapsedSeconds ?? 0,
      );
      expect(releasedState.blocks[0]?.springBounceId, marker).toBeUndefined();
    }

    const wrongFaceState = initLevel(0, 3, 0, [createSpringLevel("R")]);
    wrongFaceState.blocks = [
      {
        id: "spring-wrong-face",
        x: 2,
        y: 3,
        tileX: 2,
        tileY: 3,
        sliding: true,
        slideDir: "right",
        speed: 8.5,
      },
    ];
    const stoppedState = stepGame(wrongFaceState, 0.1, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });

    expect(stoppedState.blocks[0]?.sliding).toBe(false);
    expect(stoppedState.blocks[0]?.x).toBe(2);
  });

  it("takes one life when a moving block hits Taber", () => {
    const state = initLevel(0, 3, 0, [createSpringLevel("R")]);
    state.player.x = 2;
    state.player.y = 2;
    state.player.tileX = 2;
    state.player.tileY = 2;
    state.blocks = [
      {
        id: "player-impact",
        x: 1,
        y: 2,
        tileX: 1,
        tileY: 2,
        sliding: true,
        slideDir: "right",
        speed: 8.5,
      },
    ];

    const nextState = stepGame(state, 0.1, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });

    expect(nextState.player.lives).toBe(2);
    expect(nextState.player.invincibleTimer).toBeGreaterThan(0);
    expect(nextState.player.x).toBe(2);
    expect(nextState.player.y).toBe(2);
  });

  it("lets Taber cross the hammer zone but not its head or handle", () => {
    const state = initLevel(11);
    const hammer = state.hammers[0]!;
    const head = { x: hammer.centerX, y: hammer.centerY - 1 };
    const openZone = { x: hammer.centerX + 1, y: hammer.centerY + 1 };

    expect(
      isWalkableForPlayer(
        openZone.x,
        openZone.y,
        state.grid,
        state.filledLava,
        state.mounds,
        state.blocks,
        state.hammers,
      ),
    ).toBe(true);
    for (const tile of [head, { x: hammer.centerX, y: hammer.centerY }]) {
      expect(
        isWalkableForPlayer(
          tile.x,
          tile.y,
          state.grid,
          state.filledLava,
          state.mounds,
          state.blocks,
          state.hammers,
        ),
      ).toBe(false);
    }
  });

  it("rotates the hammer when Taber pushes its head", () => {
    const state = initLevel(11);
    const hammer = state.hammers[0]!;
    state.player.x = hammer.centerX;
    state.player.y = hammer.centerY - 2;
    state.player.tileX = hammer.centerX;
    state.player.tileY = hammer.centerY - 2;
    state.player.dir = "down";

    const nextState = stepGame(state, 0.016, {
      direction: null,
      firePressed: true,
      clubPressed: false,
    });

    expect(nextState.hammers[0]?.rotation).toBe(0);
    expect(nextState.flames).toHaveLength(0);
  });

  it("allows Taber on rough ground and keeps creatures off it", () => {
    const state = initLevel(0);
    const x = 5;
    const y = 5;
    state.grid[y]![x] = "rough";

    expect(
      isWalkableForPlayer(x, y, state.grid, state.filledLava, state.mounds, state.blocks),
    ).toBe(true);
    expect(
      isWalkableForCreature(x, y, state.grid, state.filledLava, state.mounds, state.blocks),
    ).toBe(false);
  });

  it("prevents living creatures from walking through an uncollected prize", () => {
    let state = initLevel(0);
    state.blocks = [];
    state.volcanoes = [];
    state.prizes = [{ id: "creature-blocking-prize", x: 6, y: 5, marker: "a", collected: false }];
    state.creatures = [
      {
        id: "prize-blocked-enemy",
        kind: "ball",
        x: 5,
        y: 5,
        tileX: 5,
        tileY: 5,
        dir: "right",
        moveCooldown: 0,
        movesSinceRetarget: 0,
        alive: true,
      },
    ];

    state = stepGame(state, 0.05, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });

    expect(state.creatures[0]).toMatchObject({ tileX: 5, tileY: 5 });
    expect(state.prizes[0]?.collected).toBe(false);
  });

  it("collects a prize with a frozen ball for double points and shows a multiplier", () => {
    let state = initLevel(0);
    state.blocks = [];
    state.volcanoes = [];
    state.prizes = [{ id: "frozen-ball-prize", x: 4, y: 5, marker: "a", collected: false }];
    state.creatures = [
      {
        id: "prize-collecting-frozen-ball",
        kind: "ball",
        x: 3,
        y: 5,
        tileX: 3,
        tileY: 5,
        dir: "right",
        moveCooldown: 0,
        frozenSecondsRemaining: 25,
        pushedDirection: "right",
        alive: true,
      },
    ];

    state = stepGame(state, 0.05, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });

    expect(state.prizes[0]?.collected).toBe(true);
    expect(state.score).toBe(800);
    expect(state.prizeScoreEffects[0]).toMatchObject({
      x: 4,
      y: 5,
      text: "2 x 400",
    });
  });

  it("allows a pushed frozen ball to cross rough ground", () => {
    let state = initLevel(0);
    state.blocks = [];
    state.volcanoes = [];
    state.player.x = 5;
    state.player.y = 5;
    state.player.tileX = 5;
    state.player.tileY = 5;
    state.player.dir = "right";
    state.grid[5]![7] = "rough";
    state.grid[5]![8] = "wall";
    state.creatures = [
      {
        id: "rough-ground-frozen-ball",
        kind: "ball",
        x: 6,
        y: 5,
        tileX: 6,
        tileY: 5,
        dir: "left",
        moveCooldown: 0,
        frozenSecondsRemaining: 25,
        alive: true,
      },
    ];

    state = stepGame(state, 0.016, {
      direction: null,
      firePressed: true,
      clubPressed: false,
    });
    state = stepGame(state, PLAYER_PUSH_IMPACT_TIME_SECONDS, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    state = stepGame(state, 0.12, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });

    expect(state.creatures[0]).toMatchObject({
      tileX: 7,
      tileY: 5,
      pushedDirection: undefined,
    });
    expect(state.creatures[0]?.x).toBe(7);
  });

  it("keeps a block stopped when it contacts the outer side of the hammer head", () => {
    let state = initLevel(11);
    const hammer = state.hammers[0]!;
    hammer.rotation = 0;
    const startX = hammer.centerX;
    const startY = hammer.centerY - 2;
    state.blocks = [
      {
        id: "hammer-test-block",
        x: startX,
        y: startY,
        tileX: startX,
        tileY: startY,
        sliding: true,
        slideDir: "down",
        speed: 8.5,
      },
    ];
    state.creatures = [];
    state.volcanoes = [];

    for (let i = 0; i < 10 && !state.hammers[0]?.rotationAnimation; i++) {
      state = stepGame(state, 0.05, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
    }

    const block = state.blocks[0]!;
    expect(state.hammers[0]?.rotationAnimation).toBeDefined();
    expect(state.hammers[0]?.rotationAnimation?.rotationDelta).toBe(360);
    expect(block.sliding).toBe(false);
    expect(block.slideDir).toBeNull();
    const stoppedX = block.x;
    const stoppedY = block.y;
    state = stepGame(state, 0.1, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });

    expect(state.hammers[0]?.rotationAnimation?.elapsedSeconds).toBeGreaterThan(0);
    expect(state.blocks[0]?.x).toBe(stoppedX);
    expect(state.blocks[0]?.y).toBe(stoppedY);

    for (let i = 0; i < 10 && state.hammers[0]?.rotationAnimation; i++) {
      state = stepGame(state, 0.05, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
    }

    expect(state.hammers[0]?.rotationAnimation).toBeUndefined();
    expect(state.hammers[0]?.rotation).toBe(0);
    expect(state.blocks[0]?.slideDir).toBeNull();
    expect(state.blocks[0]?.sliding).toBe(false);
  });

  it("lets a different block interrupt the swing without launching its source block", () => {
    let state = initLevel(11);
    const hammer = state.hammers[0]!;
    hammer.rotation = 0;
    const startX = hammer.centerX;
    const startY = hammer.centerY - 2;
    state.grid[hammer.centerY + 1]![hammer.centerX + 1] = "empty";
    state.blocks = [
      {
        id: "hammer-test-block",
        x: startX,
        y: startY,
        tileX: startX,
        tileY: startY,
        sliding: true,
        slideDir: "down",
        speed: 8.5,
      },
      {
        id: "hammer-interrupting-block",
        x: hammer.centerX + 1,
        y: hammer.centerY,
        tileX: hammer.centerX + 1,
        tileY: hammer.centerY,
        sliding: false,
        slideDir: null,
        speed: 8.5,
      },
    ];
    state.creatures = [];
    state.volcanoes = [];

    for (let i = 0; i < 10 && !state.hammers[0]?.rotationAnimation; i++) {
      state = stepGame(state, 0.05, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
    }

    for (let i = 0; i < 10 && state.hammers[0]?.rotationAnimation; i++) {
      state = stepGame(state, 0.05, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
    }

    expect(state.hammers[0]?.rotationAnimation).toBeUndefined();
    expect(state.hammers[0]?.rotation).toBe(90);
    expect(state.blocks.find((block) => block.id === "hammer-test-block")?.sliding).toBe(false);
    expect(state.blocks.find((block) => block.id === "hammer-test-block")?.slideDir).toBeNull();
    expect(state.blocks.find((block) => block.id === "hammer-interrupting-block")?.slideDir).toBe(
      "down",
    );
  });

  it("keeps a block stopped when it contacts the outer side from below", () => {
    let state = initLevel(11);
    const hammer = state.hammers[0]!;
    hammer.rotation = 180;
    const startX = hammer.centerX;
    const startY = hammer.centerY + 2;
    state.grid[startY]![startX] = "empty";
    state.blocks = [
      {
        id: "hammer-test-block-from-below",
        x: startX,
        y: startY,
        tileX: startX,
        tileY: startY,
        sliding: true,
        slideDir: "up",
        speed: 8.5,
      },
    ];
    state.creatures = [];
    state.volcanoes = [];

    for (let i = 0; i < 10 && !state.hammers[0]?.rotationAnimation; i++) {
      state = stepGame(state, 0.05, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
    }

    for (let i = 0; i < 10 && state.hammers[0]?.rotationAnimation; i++) {
      state = stepGame(state, 0.05, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
    }

    expect(state.hammers[0]?.rotationAnimation).toBeUndefined();
    expect(state.hammers[0]?.rotation).toBe(180);
    expect(state.blocks[0]?.slideDir).toBeNull();
    expect(state.blocks[0]?.sliding).toBe(false);
  });

  it("destroys a block that reaches the hammer handle", () => {
    let state = initLevel(11);
    const hammer = state.hammers[0]!;
    hammer.rotation = 270;
    state.blocks = [
      {
        id: "hammer-handle-block",
        x: hammer.centerX,
        y: hammer.centerY - 2,
        tileX: hammer.centerX,
        tileY: hammer.centerY - 2,
        sliding: true,
        slideDir: "down",
        speed: 8.5,
      },
    ];
    state.creatures = [];
    state.volcanoes = [];

    state = stepGame(state, 0.3, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });

    expect(state.blocks).toHaveLength(0);
    expect(state.hammers[0]?.rotationAnimation).toBeUndefined();
  });

  it("stops a block that hits another block and launches the struck block in the same direction", () => {
    let state = initLevel(0);
    state.player.invincibleTimer = 1;
    state.creatures = [];
    state.volcanoes = [];
    state.blocks = [
      {
        id: "incoming-block",
        x: 2,
        y: 3,
        tileX: 2,
        tileY: 3,
        sliding: true,
        slideDir: "right",
        speed: 8.5,
      },
      {
        id: "struck-block",
        x: 4,
        y: 3,
        tileX: 4,
        tileY: 3,
        sliding: false,
        slideDir: null,
        speed: 8.5,
      },
    ];

    state = stepGame(state, 0.1, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });

    const incomingBlock = state.blocks.find((block) => block.id === "incoming-block");
    const struckBlock = state.blocks.find((block) => block.id === "struck-block");
    expect(incomingBlock).toMatchObject({ x: 3, sliding: false, slideDir: null });
    expect(struckBlock).toMatchObject({ x: 4, sliding: true, slideDir: "right" });
  });

  it("does not allow creatures to enter unfilled lava", () => {
    const state = initLevel(0);
    const lavaY = state.grid.findIndex((row) => row.includes("lava"));
    const lavaX = state.grid[lavaY].indexOf("lava");

    expect(
      isWalkableForCreature(lavaX, lavaY, state.grid, state.filledLava, state.mounds, state.blocks),
    ).toBe(false);

    state.filledLava[lavaY][lavaX] = true;
    expect(
      isWalkableForCreature(lavaX, lavaY, state.grid, state.filledLava, state.mounds, state.blocks),
    ).toBe(true);
  });

  it("finds a walkable route around an obstacle when one exists", () => {
    let state = initLevel(1);
    const creature = state.creatures[0];
    expect(creature).toBeDefined();

    state.player.tileX = 3;
    state.player.tileY = 5;
    state.player.x = 3;
    state.player.y = 5;
    state.player.invincibleTimer = 10;
    creature.tileX = 10;
    creature.tileY = 5;
    creature.x = 10;
    creature.y = 5;
    creature.moveCooldown = 0;
    state.grid[5][9] = "wall";

    state = stepGame(state, 0.016, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });

    expect(state.creatures[0].tileX).toBe(10);
    expect(state.creatures[0].tileY).toBe(4);
    expect(state.creatures[0].dir).toBe("up");

    state = stepGame(state, 0.5, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    expect(state.creatures[0].tileX).toBe(10);
    expect(state.creatures[0].tileY).toBe(4);
  });

  it("moves creatures at a steady pace across the full 0.9-second step", () => {
    const state = initLevel(1);
    state.player.tileX = 8;
    state.player.tileY = 5;
    state.player.x = 8;
    state.player.y = 5;
    state.player.invincibleTimer = 10;
    state.volcanoes = [];
    state.blocks = [];
    state.mounds = [];
    state.creatures = [
      {
        id: "steady-creature",
        x: 5,
        y: 5,
        tileX: 5,
        tileY: 5,
        dir: "right",
        moveCooldown: 0,
        alive: true,
      },
    ];

    const firstStep = stepGame(state, 0.3, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    expect(firstStep.creatures[0].tileX).toBe(6);
    expect(firstStep.creatures[0].x).toBeCloseTo(5 + 1 / 3);

    const secondStep = stepGame(firstStep, 0.3, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    expect(secondStep.creatures[0].x).toBeCloseTo(5 + 2 / 3);
  });

  it("attempts the direct direction even when another creature blocks the cell", () => {
    const state = initLevel(1);
    state.player.tileX = 9;
    state.player.tileY = 5;
    state.player.x = 9;
    state.player.y = 5;
    state.player.invincibleTimer = 10;

    state.creatures = [
      {
        id: "chasing-creature",
        x: 5,
        y: 5,
        tileX: 5,
        tileY: 5,
        dir: "right",
        moveCooldown: 0,
        alive: true,
      },
      {
        id: "blocking-creature",
        x: 6,
        y: 5,
        tileX: 6,
        tileY: 5,
        dir: "left",
        moveCooldown: 10,
        alive: true,
      },
    ];

    const nextState = stepGame(state, 0.016, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });

    const [chaser, blocker] = nextState.creatures;
    expect(chaser.tileX).toBe(5);
    expect(chaser.tileY).toBe(4);
    expect(chaser.dir).toBe("up");
    expect(blocker.tileX).toBe(6);
    expect(blocker.tileY).toBe(5);
    expect(
      nextState.creatures.map((creature) => `${creature.tileX},${creature.tileY}`),
    ).toHaveLength(new Set(nextState.creatures.map((c) => `${c.tileX},${c.tileY}`)).size);
  });

  it("recalculates the ball's path after four successful moves", () => {
    let state = initLevel(1);
    state.player.tileX = 9;
    state.player.tileY = 5;
    state.player.x = 9;
    state.player.y = 5;
    state.player.invincibleTimer = 10;
    state.volcanoes = [];
    state.blocks = [];
    state.mounds = [];
    state.grid = state.grid.map((row, y) =>
      row.map((_, x) =>
        x === 0 || y === 0 || x === row.length - 1 || y === state.grid.length - 1
          ? "wall"
          : "empty",
      ),
    );
    state.hammers = [];
    state.prizes = [];
    state.damagedFloor = [];
    state.creatures = [
      {
        id: "retargeting-creature",
        kind: "ball",
        x: 5,
        y: 5,
        tileX: 5,
        tileY: 5,
        dir: "up",
        moveCooldown: 0,
        alive: true,
      },
    ];

    state = stepGame(state, 0.9, { direction: null, firePressed: false, clubPressed: false });
    expect(state.creatures[0]).toMatchObject({ tileX: 6, tileY: 5, dir: "right" });

    state.player.tileX = 6;
    state.player.tileY = 9;
    state.player.x = 6;
    state.player.y = 9;
    state = stepGame(state, 0.9, { direction: null, firePressed: false, clubPressed: false });
    expect(state.creatures[0]).toMatchObject({ tileX: 7, tileY: 5, dir: "right" });

    state = stepGame(state, 0.9, { direction: null, firePressed: false, clubPressed: false });
    expect(state.creatures[0]).toMatchObject({ tileX: 8, tileY: 5, dir: "right" });

    state = stepGame(state, 0.9, { direction: null, firePressed: false, clubPressed: false });
    expect(state.creatures[0]).toMatchObject({ tileX: 9, tileY: 5, dir: "right" });

    state = stepGame(state, 0.9, { direction: null, firePressed: false, clubPressed: false });
    expect(state.creatures[0]).toMatchObject({ tileX: 9, tileY: 6, dir: "down" });
  });

  it("follows a shortest route around a wall and keeps it until the next retarget", () => {
    let state = initLevel(1);
    state.player.tileX = 9;
    state.player.tileY = 5;
    state.player.x = 9;
    state.player.y = 5;
    state.player.invincibleTimer = 10;
    state.volcanoes = [];
    state.blocks = [];
    state.mounds = [];
    state.hammers = [];
    state.prizes = [];
    state.damagedFloor = [];
    state.grid = state.grid.map((row, y) =>
      row.map((_, x) =>
        x === 0 || y === 0 || x === row.length - 1 || y === state.grid.length - 1
          ? "wall"
          : "empty",
      ),
    );
    state.grid[5]![6] = "wall";
    state.creatures = [
      {
        id: "turning-creature",
        kind: "ball",
        x: 5,
        y: 5,
        tileX: 5,
        tileY: 5,
        dir: "up",
        moveCooldown: 0,
        alive: true,
      },
    ];

    state = stepGame(state, 0.9, { direction: null, firePressed: false, clubPressed: false });
    expect(state.creatures[0]).toMatchObject({
      tileX: 5,
      tileY: 4,
      dir: "up",
      movesSinceRetarget: 1,
    });

    state.player.tileX = 5;
    state.player.tileY = 9;
    state.player.x = 5;
    state.player.y = 9;
    state = stepGame(state, 0.9, { direction: null, firePressed: false, clubPressed: false });
    expect(state.creatures[0]).toMatchObject({
      tileX: 5,
      tileY: 3,
      dir: "up",
      movesSinceRetarget: 2,
    });
  });

  it("ends the level when the 90-second time limit expires", () => {
    const state = initLevel(0);
    state.levelTimeSeconds = state.levelTimeLimitSeconds - 0.05;
    const playerX = state.player.x;
    const playerY = state.player.y;

    const nextState = stepGame(state, 0.1, {
      direction: "right",
      firePressed: false,
      clubPressed: false,
      directionChanged: true,
    });

    expect(nextState.status).toBe("game_over");
    expect(nextState.levelTimeSeconds).toBe(state.levelTimeLimitSeconds);
    expect(nextState.player.x).toBe(playerX);
    expect(nextState.player.y).toBe(playerY);
  });

  it("continues advancing the world after the level timer while a death scene is active", () => {
    const state = initLevel(0);
    state.levelTimeSeconds = state.levelTimeLimitSeconds - 0.05;
    state.player.action = "hit";
    state.player.actionTimer = 0.5;

    const nextState = stepGame(
      state,
      0.1,
      {
        direction: null,
        firePressed: false,
        clubPressed: false,
      },
      true,
    );

    expect(nextState.status).toBe("playing");
    expect(nextState.levelTimeSeconds).toBe(state.levelTimeLimitSeconds);
    expect(nextState.player.actionTimer).toBeCloseTo(0.4);
  });

  it("prevents player from walking into walls or lava", () => {
    const state = initLevel(0);
    // Boundary cell (0, 0) is a wall
    expect(
      isWalkableForPlayer(0, 0, state.grid, state.filledLava, state.mounds, state.blocks),
    ).toBe(false);

    // Find a lava tile in level 1
    let lavaX = -1,
      lavaY = -1;
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        if (state.grid[r][c] === "lava") {
          lavaX = c;
          lavaY = r;
          break;
        }
      }
      if (lavaX !== -1) break;
    }

    expect(lavaX).toBeGreaterThanOrEqual(0);
    // Unfilled lava tile must not be walkable for Taber
    expect(
      isWalkableForPlayer(lavaX, lavaY, state.grid, state.filledLava, state.mounds, state.blocks),
    ).toBe(false);
  });

  it("Taber raises a mound with club and removes it when struck again", () => {
    let state = initLevel(0);
    state.player.tileX = 5;
    state.player.tileY = 5;
    state.player.x = 5;
    state.player.y = 5;
    state.player.dir = "right";

    // Strike club to create mound at (6, 5)
    state = stepGame(state, 0.016, {
      direction: null,
      firePressed: false,
      clubPressed: true,
    });

    const hasMound = state.mounds.some((m) => m.x === 6 && m.y === 5);
    expect(hasMound).toBe(true);

    // Wait for the smash animation cooldown to finish
    state = stepGame(state, 0.3, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });

    // Strike club again in the same direction -> mound must be removed
    state = stepGame(state, 0.016, {
      direction: null,
      firePressed: false,
      clubPressed: true,
    });

    const stillHasMound = state.mounds.some((m) => m.x === 6 && m.y === 5);
    expect(stillHasMound).toBe(false);
  });

  it("shoots flame and calcinates a lava creature into a frozen ball", () => {
    let state = initLevel(1); // Level 2 has an initial creature
    expect(state.creatures.length).toBeGreaterThan(0);

    const creature = state.creatures[0];
    state.player.tileX = creature.tileX - 2;
    state.player.tileY = creature.tileY;
    state.player.x = state.player.tileX;
    state.player.y = state.player.tileY;
    state.player.dir = "right";

    // Fire
    state = stepGame(state, 0.016, {
      direction: null,
      firePressed: true,
      clubPressed: false,
    });

    expect(state.flames.length).toBe(1);

    // Step flame forward until it hits creature
    for (let i = 0; i < 20; i++) {
      state = stepGame(state, 0.05, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
      if ((state.creatures[0]?.frozenSecondsRemaining ?? 0) > 0) break;
    }

    expect(state.blocks).toHaveLength(0);
    expect(state.creatures[0]?.kind).toBe("ball");
    expect(state.creatures[0]?.frozenSecondsRemaining).toBeGreaterThan(0);
  });

  it("stops player flames at uncollected prizes", () => {
    const state = initLevel(0);
    state.grid = state.grid.map((row, y) =>
      row.map((_, x) =>
        x === 0 || y === 0 || x === row.length - 1 || y === state.grid.length - 1
          ? "wall"
          : "empty",
      ),
    );
    state.mounds = [];
    state.creatures = [];
    state.prizes = [{ id: "shot-blocker", x: 4, y: 5, marker: "a", collected: false }];
    state.flames = [
      {
        id: "prize-blocked-shot",
        x: 3,
        y: 5,
        dir: "right",
        speed: 4,
        alive: true,
        originX: 3,
        originY: 5,
      },
    ];

    updateFlames(state, 0.25, state.grid[0]!.length, state.grid.length);
    expect(state.flames).toHaveLength(0);
    expect(state.prizes[0]?.collected).toBe(false);

    state.prizes[0]!.collected = true;
    state.flames = [
      {
        id: "collected-prize-shot",
        x: 3,
        y: 5,
        dir: "right",
        speed: 4,
        alive: true,
        originX: 3,
        originY: 5,
      },
    ];
    updateFlames(state, 0.25, state.grid[0]!.length, state.grid.length);

    expect(state.flames).toHaveLength(1);
    expect(state.flames[0]?.x).toBe(4);
  });

  it("counts a frozen ball toward the volcano spawn limit", () => {
    let state = initLevel(3);
    state.creatures = [
      {
        id: "frozen-ball-test",
        kind: "ball",
        x: 5,
        y: 4,
        tileX: 5,
        tileY: 4,
        dir: "left",
        moveCooldown: 100,
        frozenSecondsRemaining: 25,
        alive: true,
      },
    ];
    state.volcanoes = [{ x: 12, y: 2, cooldown: 100, timer: 100 }];
    state.creatureLimits = { ball: 1, runner: 0, bomb: 0, golem: 0 };

    expect(state.creatures).toHaveLength(1);
    expect(state.creatures[0]?.frozenSecondsRemaining).toBeGreaterThan(0);

    state.volcanoes[0].timer = 0;
    state = stepGame(state, 0.016, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    expect(state.creatures).toHaveLength(1);

    state.creatures = [];
    state.volcanoes[0].timer = 0;
    state = stepGame(state, 0.016, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    state = stepGame(state, VOLCANO_OPEN_DURATION_SECONDS, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    expect(state.creatures).toHaveLength(1);
  });

  it("initializes placed blocks as frozen ball creatures", () => {
    const state = initLevel(0);
    const frozenBall = state.creatures.find((creature) => creature.frozenSecondsRemaining)!;

    expect(frozenBall).toMatchObject({
      kind: "ball",
      frozenSecondsRemaining: 25,
      alive: true,
    });
    expect(state.blocks).toHaveLength(0);
    expect(
      isWalkableForPlayer(
        frozenBall.tileX,
        frozenBall.tileY,
        state.grid,
        state.filledLava,
        state.mounds,
        state.blocks,
        state.hammers,
        state.creatures,
      ),
    ).toBe(false);

    state.volcanoes = [];
    const aged = stepGame(state, 0.2, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    const agedBall = aged.creatures.find((creature) => creature.id === frozenBall.id);
    expect(agedBall?.frozenSecondsRemaining).toBeCloseTo(24.8);

    const expired = stepGame(aged, 24.81, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    expect(expired.creatures.some((creature) => creature.id === frozenBall.id)).toBe(false);
    expect(expired.petrifiedSmokeEffects).toContainEqual(
      expect.objectContaining({ x: frozenBall.x, y: frozenBall.y, kind: "rock" }),
    );
  });

  it("ages frozen balls, shows smoke on expiry, and leaves ordinary blocks intact", () => {
    let state = initLevel(3);
    state.creatures = [
      {
        id: "timed-frozen-ball",
        kind: "ball",
        frozenSecondsRemaining: 10.1,
        x: 5,
        y: 5,
        tileX: 5,
        tileY: 5,
        dir: "left",
        moveCooldown: 100,
        alive: true,
      },
    ];
    state.volcanoes = [];
    state.blocks = [
      {
        id: "ordinary-rock",
        x: 7,
        y: 5,
        tileX: 7,
        tileY: 5,
        sliding: false,
        slideDir: null,
        speed: 8.5,
      },
    ];

    state = stepGame(state, 0.2, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    expect(state.creatures[0]?.frozenSecondsRemaining).toBeCloseTo(9.9);

    state = stepGame(state, 9.91, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    expect(state.creatures).toHaveLength(0);
    expect(state.blocks.map((block) => block.id)).toEqual(["ordinary-rock"]);
    expect(state.petrifiedSmokeEffects).toHaveLength(1);
    expect(state.petrifiedSmokeEffects[0]).toMatchObject({ x: 5, y: 5 });

    state = stepGame(state, 0.8, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    expect(state.petrifiedSmokeEffects).toHaveLength(0);
  });

  it("resets a frozen ball's lifetime when hit by fire", () => {
    let state = initLevel(3);
    state.volcanoes = [];
    state.creatures = [
      {
        id: "resettable-ball",
        kind: "ball",
        frozenSecondsRemaining: 0.1,
        x: 5,
        y: 5,
        tileX: 5,
        tileY: 5,
        dir: "left",
        moveCooldown: 100,
        alive: true,
      },
    ];
    state.flames = [
      {
        id: "reset-flame",
        x: 4.5,
        y: 5,
        dir: "right",
        speed: 10,
        alive: true,
        originX: 4.5,
        originY: 5,
      },
    ];

    state = stepGame(state, 0.05, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });

    expect(state.creatures).toHaveLength(1);
    expect(state.creatures[0]?.frozenSecondsRemaining).toBe(25);
    expect(state.flames).toHaveLength(0);
  });

  it("pushes a frozen ball when struck from an adjacent tile", () => {
    let state = initLevel(0);
    const frozenBall = state.creatures.find((creature) => creature.frozenSecondsRemaining)!;
    state.player.x = frozenBall.x - 1;
    state.player.tileX = frozenBall.tileX - 1;
    state.player.y = frozenBall.y;
    state.player.tileY = frozenBall.tileY;
    state.player.dir = "right";

    state = stepGame(state, 0.016, {
      direction: null,
      firePressed: true,
      clubPressed: false,
    });
    expect(state.creatures[0]?.pushedDirection).toBeUndefined();
    state = stepGame(state, PLAYER_PUSH_IMPACT_TIME_SECONDS, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    expect(state.creatures[0]?.pushedDirection).toBe("right");

    state = stepGame(state, 0.2, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    expect(state.creatures[0]?.x).toBeGreaterThan(frozenBall.x);
    expect(state.creatures[0]?.frozenSecondsRemaining).toBeLessThan(25);
  });

  it("makes a golem strike and launch a frozen ball beside it", () => {
    const state = initLevel(0);
    state.volcanoes = [];
    state.creatures = [
      {
        id: "golem",
        kind: "golem",
        x: 5,
        y: 5,
        tileX: 5,
        tileY: 5,
        dir: "right",
        moveCooldown: 0,
        alive: true,
      },
      {
        id: "frozen-ball",
        kind: "ball",
        x: 6,
        y: 5,
        tileX: 6,
        tileY: 5,
        dir: "down",
        moveCooldown: 0,
        frozenSecondsRemaining: 10,
        alive: true,
      },
    ];

    updateCreatures(state, 0.01, 21, 14);
    expect(state.creatures[0]).toMatchObject({ dir: "right" });
    expect(state.creatures[0]?.golemKickSecondsRemaining).toBeGreaterThan(0);
    expect(state.creatures[1]?.pushedDirection).toBeUndefined();

    updateCreatures(state, GOLEM_KICK_IMPACT_TIME_SECONDS - 0.02, 21, 14);
    expect(state.creatures[1]?.pushedDirection).toBeUndefined();

    updateCreatures(state, 0.03, 21, 14);
    expect(state.creatures[1]?.pushedDirection).toBe("right");

    advanceFrozenBalls(state, 0.1);
    expect(state.creatures[1]?.x).toBeGreaterThan(6);
  });

  it("initializes a golem from the level editor marker", () => {
    const map = LEVELS[0]!.map.map((row) => [...row]);
    map[3]![3] = "G";
    const level = { ...LEVELS[0]!, map: map.map((row) => row.join("")) };

    const state = initLevel(0, 3, 0, [level]);

    expect(state.creatures).toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: "golem", tileX: 3, tileY: 3 })]),
    );
  });

  it("uses the runner freeze-and-destroy flow for a golem", () => {
    const state = initLevel(0);
    state.volcanoes = [];
    state.creatures = [
      {
        id: "golem-to-freeze",
        kind: "golem",
        x: 5,
        y: 5,
        tileX: 5,
        tileY: 5,
        dir: "down",
        moveCooldown: 1,
        alive: true,
      },
    ];
    const flame = (id: string) => ({
      id,
      x: 5,
      y: 5,
      dir: "right" as const,
      speed: 0,
      alive: true,
      originX: 5,
      originY: 5,
    });

    state.flames = [flame("freeze-golem")];
    updateFlames(state, 0, 21, 14);
    expect(state.creatures[0]?.frozenSecondsRemaining).toBeGreaterThan(0);

    updateCreatures(state, RUNNER_FREEZE_DURATION_SECONDS + 0.1, 21, 14);
    expect(state.creatures[0]?.thawingSecondsRemaining).toBe(0);
    state.flames = [flame("destroy-frozen-golem")];
    updateFlames(state, 0, 21, 14);
    expect(state.creatures[0]?.frozenSecondsRemaining).toBe(RUNNER_FREEZE_DURATION_SECONDS);
    expect(state.creatures[0]?.thawingSecondsRemaining).toBeUndefined();
    expect(state.creatures[0]?.petrifiedBreakSecondsRemaining).toBeUndefined();

    state.player.x = state.player.tileX = 4;
    state.player.y = state.player.tileY = 5;
    state.flames = [flame("break-frozen-golem")];
    updateFlames(state, 0, 21, 14);
    expect(state.creatures[0]?.petrifiedBreakSecondsRemaining).toBe(
      ENEMY_BREAK_ANIMATION_DURATION_SECONDS,
    );
    updateCreatures(state, ENEMY_BREAK_ANIMATION_DURATION_SECONDS, 21, 14);
    expect(state.creatures).toHaveLength(0);
    expect(state.petrifiedSmokeEffects[0]?.kind).toBe("golem");
  });

  it("freezes a moving enemy in the tile containing most of its body", () => {
    const freezeRunnerAt = (x: number) => {
      const state = initLevel(0);
      state.volcanoes = [];
      state.creatures = [
        {
          id: "moving-runner",
          kind: "runner",
          x,
          y: 5,
          tileX: 5,
          tileY: 5,
          dir: "right",
          moveCooldown: 0.1,
          alive: true,
        },
      ];
      state.flames = [
        {
          id: "freeze-moving-runner",
          x,
          y: 5,
          dir: "right",
          speed: 0,
          alive: true,
          originX: x,
          originY: 5,
        },
      ];
      updateFlames(state, 0, 21, 14);
      return state.creatures[0];
    };

    expect(freezeRunnerAt(4.35)).toMatchObject({ x: 4, y: 5, tileX: 4, tileY: 5 });
    expect(freezeRunnerAt(4.65)).toMatchObject({ x: 5, y: 5, tileX: 5, tileY: 5 });
  });

  it("destroys an adjacent enemy when the player pushes a frozen block into it", () => {
    let state = initLevel(0);
    state.blocks = [];
    state.volcanoes = [];
    state.player.x = 5;
    state.player.y = 5;
    state.player.tileX = 5;
    state.player.tileY = 5;
    state.player.dir = "right";
    state.creatures = [
      {
        id: "pushed-frozen-block",
        kind: "ball",
        x: 6,
        y: 5,
        tileX: 6,
        tileY: 5,
        dir: "left",
        moveCooldown: 0,
        frozenSecondsRemaining: 25,
        alive: true,
      },
      {
        id: "adjacent-enemy",
        kind: "runner",
        x: 7,
        y: 5,
        tileX: 7,
        tileY: 5,
        dir: "left",
        moveCooldown: 100,
        alive: true,
      },
    ];

    state = stepGame(state, 0.016, {
      direction: null,
      firePressed: true,
      clubPressed: false,
    });
    state = stepGame(state, PLAYER_PUSH_IMPACT_TIME_SECONDS, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    state = stepGame(state, 0.05, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });

    expect(state.creatures.map((creature) => creature.id)).toEqual(["pushed-frozen-block"]);
    expect(state.creatures[0]).toMatchObject({ pushedDirection: "right", tileX: 7 });
    expect(state.score).toBe(50);
    expect(state.petrifiedSmokeEffects).toContainEqual(
      expect.objectContaining({ x: 7, y: 5, kind: "runner" }),
    );
  });

  it("resets a frozen ball's lifetime when shot from a non-adjacent tile", () => {
    let state = initLevel(0);
    const frozenBall = state.creatures.find((creature) => creature.frozenSecondsRemaining)!;
    state.player.x = frozenBall.x - 2;
    state.player.tileX = frozenBall.tileX - 2;
    state.player.y = frozenBall.y;
    state.player.tileY = frozenBall.tileY;
    state.player.dir = "right";
    frozenBall.frozenSecondsRemaining = 1;

    state = stepGame(state, 0.016, {
      direction: null,
      firePressed: true,
      clubPressed: false,
    });
    for (let frame = 0; frame < 5; frame++) {
      state = stepGame(state, 0.05, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
    }

    expect(state.creatures.some((creature) => creature.id === frozenBall.id)).toBe(true);
    expect(
      state.creatures.find((creature) => creature.id === frozenBall.id)?.frozenSecondsRemaining,
    ).toBeGreaterThan(24);
  });

  it("pushes a block with the fire button without shooting a flame", () => {
    let state = initLevel(0);
    state.player.tileX = 5;
    state.player.tileY = 5;
    state.player.x = 5;
    state.player.y = 5;
    state.player.dir = "right";
    state.blocks = [
      {
        id: "push-test",
        x: 6,
        y: 5,
        tileX: 6,
        tileY: 5,
        sliding: false,
        slideDir: null,
        speed: 8,
      },
    ];

    state = stepGame(state, 0.016, {
      direction: null,
      firePressed: true,
      clubPressed: false,
    });

    expect(state.blocks[0].sliding).toBe(false);
    state = stepGame(state, PLAYER_PUSH_IMPACT_TIME_SECONDS, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    expect(state.blocks[0].sliding).toBe(true);
    expect(state.blocks[0].slideDir).toBe("right");
    expect(state.flames).toHaveLength(0);
  });

  it("breaks a pushed frozen block when a wall blocks its path", () => {
    const state = initLevel(0);
    state.player.x = 5;
    state.player.y = 5;
    state.player.tileX = 5;
    state.player.tileY = 5;
    state.player.dir = "right";
    state.blocks = [];
    state.creatures = [
      {
        id: "pushed-frozen-block",
        kind: "ball",
        x: 6,
        y: 5,
        tileX: 6,
        tileY: 5,
        dir: "left",
        moveCooldown: 0,
        frozenSecondsRemaining: 25,
        alive: true,
      },
    ];
    state.volcanoes = [];
    state.grid[5][7] = "wall";

    let nextState = stepGame(state, 0.016, {
      direction: null,
      firePressed: true,
      clubPressed: false,
    });

    nextState = stepGame(nextState, PLAYER_PUSH_IMPACT_TIME_SECONDS, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    expect(nextState.creatures).toHaveLength(0);
    expect(nextState.blockBreakEffects).toHaveLength(1);
    expect(nextState.blockBreakEffects[0]).toMatchObject({ x: 6, y: 5, dir: "right" });
  });

  it("fills lava when a pushed frozen block reaches it", () => {
    let state = initLevel(0);
    state.player.x = 5;
    state.player.y = 5;
    state.player.tileX = 5;
    state.player.tileY = 5;
    state.player.dir = "right";
    state.blocks = [];
    state.creatures = [
      {
        id: "lava-bound-frozen-block",
        kind: "ball",
        x: 6,
        y: 5,
        tileX: 6,
        tileY: 5,
        dir: "left",
        moveCooldown: 0,
        frozenSecondsRemaining: 25,
        alive: true,
      },
    ];
    state.volcanoes = [];
    state.grid[5][7] = "lava";
    state.filledLava[5][7] = false;

    state = stepGame(state, 0.016, {
      direction: null,
      firePressed: true,
      clubPressed: false,
    });
    expect(state.filledLava[5][7]).toBe(false);
    state = stepGame(state, 0.05, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    expect(state.filledLava[5][7]).toBe(false);
    expect(state.creatures[0]?.x).toBeLessThan(7);
    for (let frame = 0; frame < 10 && !state.filledLava[5][7]; frame++) {
      state = stepGame(state, 0.05, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
    }

    expect(state.filledLava[5][7]).toBe(true);
    expect(state.creatures).toHaveLength(0);
    expect(state.score).toBe(100);
  });

  it("stops a pushed frozen block and launches the block it hits", () => {
    let state = initLevel(0);
    state.player.x = 5;
    state.player.y = 5;
    state.player.tileX = 5;
    state.player.tileY = 5;
    state.player.dir = "right";
    state.blocks = [];
    state.creatures = [6, 7].map((x) => ({
      id: `frozen-block-${x}`,
      kind: "ball" as const,
      x,
      y: 5,
      tileX: x,
      tileY: 5,
      dir: "left" as const,
      moveCooldown: 0,
      frozenSecondsRemaining: 25,
      alive: true,
    }));
    state.volcanoes = [];

    state = stepGame(state, 0.016, {
      direction: null,
      firePressed: true,
      clubPressed: false,
    });
    state = stepGame(state, PLAYER_PUSH_IMPACT_TIME_SECONDS, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    state = stepGame(state, 0.05, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });

    expect(state.creatures.find((creature) => creature.id === "frozen-block-6")).toMatchObject({
      tileX: 6,
      pushedDirection: undefined,
    });
    expect(state.creatures.find((creature) => creature.id === "frozen-block-7")).toMatchObject({
      tileX: 7,
      pushedDirection: "right",
    });
  });

  it("destroys an enemy hit by a launched frozen ball and continues its movement", () => {
    let state = initLevel(0);
    state.blocks = [];
    state.volcanoes = [];
    state.creatures = [
      {
        id: "launched-frozen-ball",
        kind: "ball",
        x: 3,
        y: 5,
        tileX: 3,
        tileY: 5,
        dir: "right",
        moveCooldown: 0,
        frozenSecondsRemaining: 25,
        pushedDirection: "right",
        alive: true,
      },
      {
        id: "enemy-in-path",
        kind: "runner",
        x: 4,
        y: 5,
        tileX: 4,
        tileY: 5,
        dir: "left",
        moveCooldown: 100,
        alive: true,
      },
    ];

    state = stepGame(state, 0.05, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });

    expect(state.creatures.map((creature) => creature.id)).toEqual(["launched-frozen-ball"]);
    expect(state.creatures[0]).toMatchObject({
      tileX: 4,
      pushedDirection: "right",
    });
    expect(state.score).toBe(50);
    expect(state.petrifiedSmokeEffects).toContainEqual(
      expect.objectContaining({ x: 4, y: 5, kind: "runner" }),
    );
  });

  it("launches a pushed frozen block from the spring and animates the spring", () => {
    let state = initLevel(0, 3, 0, [createSpringLevel("R")]);
    state.blocks = [];
    state.creatures = [
      {
        id: "spring-frozen-block",
        kind: "ball",
        x: 5,
        y: 3,
        tileX: 5,
        tileY: 3,
        dir: "left",
        moveCooldown: 0,
        frozenSecondsRemaining: 25,
        pushedDirection: "left",
        alive: true,
      },
    ];
    state.volcanoes = [];

    for (let frame = 0; frame < 60 && state.creatures[0]?.pushedDirection !== "right"; frame++) {
      state = stepGame(state, 1 / 60, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
    }

    expect(state.creatures[0]).toMatchObject({
      tileX: 4,
      tileY: 3,
      pushedDirection: "right",
      springBounceId: "spring-1",
    });
    expect(state.springs[0]?.animationPhase).toBe("separating");
  });

  it("starts a hammer swing when a pushed frozen block hits its head", () => {
    let state = initLevel(11);
    const hammer = state.hammers[0]!;
    hammer.rotation = 0;
    state.grid[hammer.centerY + 1]![hammer.centerX + 1] = "empty";
    state.blocks = [];
    state.creatures = [
      {
        id: "hammer-frozen-block",
        kind: "ball",
        x: hammer.centerX,
        y: hammer.centerY - 2,
        tileX: hammer.centerX,
        tileY: hammer.centerY - 2,
        dir: "down",
        moveCooldown: 0,
        frozenSecondsRemaining: 25,
        pushedDirection: "down",
        alive: true,
      },
      {
        id: "hammer-struck-frozen-block",
        kind: "ball",
        x: hammer.centerX + 1,
        y: hammer.centerY,
        tileX: hammer.centerX + 1,
        tileY: hammer.centerY,
        dir: "left",
        moveCooldown: 0,
        frozenSecondsRemaining: 25,
        alive: true,
      },
    ];
    state.volcanoes = [];

    for (let frame = 0; frame < 10 && !state.hammers[0]?.rotationAnimation; frame++) {
      state = stepGame(state, 0.05, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
    }

    expect(state.hammers[0]?.rotationAnimation).toBeDefined();
    expect(state.creatures[0]?.pushedDirection).toBeUndefined();
    for (let frame = 0; frame < 10 && state.hammers[0]?.rotationAnimation; frame++) {
      state = stepGame(state, 0.05, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
    }

    expect(state.hammers[0]?.rotationAnimation).toBeUndefined();
    expect(
      state.creatures.find((creature) => creature.id === "hammer-struck-frozen-block")
        ?.pushedDirection,
    ).toBeDefined();
  });

  it("breaks a pushed block against a wall and creates a break effect", () => {
    let state = initLevel(0);
    state.player.tileX = 5;
    state.player.tileY = 5;
    state.player.x = 5;
    state.player.y = 5;
    state.player.dir = "right";
    state.grid[5][7] = "wall";
    state.blocks = [
      {
        id: "break-test",
        x: 6,
        y: 5,
        tileX: 6,
        tileY: 5,
        sliding: false,
        slideDir: null,
        speed: 8,
      },
    ];

    state = stepGame(state, 0.016, {
      direction: null,
      firePressed: true,
      clubPressed: false,
    });

    state = stepGame(state, PLAYER_PUSH_IMPACT_TIME_SECONDS, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });
    expect(state.blocks).toHaveLength(0);
    expect(state.blockBreakEffects).toHaveLength(1);
    expect(state.blockBreakEffects[0]).toMatchObject({ x: 6, y: 5, dir: "right" });
    expect(state.flames).toHaveLength(0);
  });

  it("sliding block fills lava and transforms it into walkable ground", () => {
    let state = initLevel(0);
    // Put a stone block directly adjacent to a lava tile and push it
    let lavaX = -1,
      lavaY = -1;
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        if (state.grid[r][c] === "lava") {
          lavaX = c;
          lavaY = r;
          break;
        }
      }
      if (lavaX !== -1) break;
    }

    // Place a block at (lavaX - 1, lavaY) sliding right into lava
    state.blocks = [
      {
        id: "test-block",
        x: lavaX - 1,
        y: lavaY,
        tileX: lavaX - 1,
        tileY: lavaY,
        sliding: true,
        slideDir: "right",
        speed: 10,
      },
    ];

    expect(state.filledLava[lavaY][lavaX]).toBe(false);

    // Step block forward into lava
    for (let i = 0; i < 15; i++) {
      state = stepGame(state, 0.05, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
      if (state.filledLava[lavaY][lavaX]) break;
    }

    // Lava is filled, block consumed, now walkable!
    expect(state.filledLava[lavaY][lavaX]).toBe(true);
    expect(state.blocks.length).toBe(0);
    expect(
      isWalkableForPlayer(lavaX, lavaY, state.grid, state.filledLava, state.mounds, state.blocks),
    ).toBe(true);
  });

  it("sliding block stops in the cell immediately before a mound", () => {
    let state = initLevel(0);
    state.mounds = [{ x: 10, y: 5 }];
    state.blocks = [
      {
        id: "slide-test",
        x: 6,
        y: 5,
        tileX: 6,
        tileY: 5,
        sliding: true,
        slideDir: "right",
        speed: 10,
      },
    ];

    for (let i = 0; i < 30; i++) {
      state = stepGame(state, 0.05, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
      if (!state.blocks[0].sliding) break;
    }

    // Stopped at cell 9 (immediately before mound at 10)
    expect(state.blocks[0].sliding).toBe(false);
    expect(state.blocks[0].tileX).toBe(9);
    expect(state.blocks[0].tileY).toBe(5);
  });

  it("collecting all eggs triggers level_won", () => {
    let state = initLevel(0);
    state.score = 500;
    state.levelTimeSeconds = 30.25;
    // Mark all eggs collected except one
    for (let i = 1; i < state.eggs.length; i++) {
      state.eggs[i].collected = true;
      state.eggsCollected++;
    }

    const lastEgg = state.eggs[0];
    state.player.tileX = lastEgg.x;
    state.player.tileY = lastEgg.y;
    state.player.startX = lastEgg.x;
    state.player.startY = lastEgg.y;
    state.player.targetX = lastEgg.x;
    state.player.targetY = lastEgg.y;
    state.player.moving = true;
    state.player.moveProgress = 0.99;

    state = stepGame(state, 0.05, {
      direction: null,
      firePressed: false,
      clubPressed: false,
    });

    expect(state.status).toBe("level_won");
    expect(state.score).toBe(500 + 150);
  });

  it("converts five remaining seconds into 500 bonus points per tick", () => {
    const state = initLevel(0);
    state.status = "level_won";
    state.score = 650;
    state.levelTimeSeconds = 30.25;

    const next = applyTimeBonusTick(state);

    expect(next.levelTimeSeconds).toBe(35.25);
    expect(next.score).toBe(1_150);
  });

  it("converts only the remaining fraction in the final time bonus tick", () => {
    const state = initLevel(0);
    state.status = "level_won";
    state.levelTimeSeconds = 89.5;

    const next = applyTimeBonusTick(state);

    expect(next.levelTimeSeconds).toBe(90);
    expect(next.score).toBe(50);
  });

  it("launches a ring in a flying spin to the creature's previous tile when a creature steps on it", () => {
    let state = initLevel(0);
    state.eggs = [{ id: "ring-1", x: 5, y: 5, collected: false }];
    state.totalEggs = 1;
    state.creatures = [
      {
        id: "cr-1",
        kind: "ball",
        x: 4,
        y: 5,
        tileX: 4,
        tileY: 5,
        dir: "right",
        moveCooldown: 0.01,
        movesSinceRetarget: 0,
        alive: true,
      },
    ];
    state.player.tileX = 18;
    state.player.tileY = 12;
    state.player.x = 18;
    state.player.y = 12;

    state = stepGame(state, 0.02, {
      direction: null,
      firePressed: false,
      clubPressed: false,
      directionChanged: false,
    });

    expect(state.creatures[0].tileX).toBe(5);
    expect(state.eggs[0].x).toBe(4);
    expect(state.eggs[0].y).toBe(5);
    expect(state.eggs[0].flyFromX).toBe(5);
    expect(state.eggs[0].flyFromY).toBe(5);
    expect(state.eggs[0].flyDurationSeconds).toBeGreaterThan(0);

    // Advance until flight completes
    for (let i = 0; i < 10; i++) {
      state = stepGame(state, 0.05, {
        direction: null,
        firePressed: false,
        clubPressed: false,
        directionChanged: false,
      });
    }

    expect(state.eggs[0].flyDurationSeconds).toBeUndefined();
    expect(state.eggs[0].x).toBe(4);
    expect(state.eggs[0].y).toBe(5);
  });

  it("launches a ring in a flying spin to the block's previous tile when a sliding block passes over it", () => {
    let state = initLevel(0);
    state.eggs = [{ id: "ring-1", x: 6, y: 5, collected: false }];
    state.totalEggs = 1;
    state.blocks = [
      {
        id: "blk-1",
        x: 5,
        y: 5,
        tileX: 5,
        tileY: 5,
        sliding: true,
        slideDir: "right",
        speed: 10,
      },
    ];

    // Step enough for block to cross from tile 5 to tile 6
    state = stepGame(state, 0.06, {
      direction: null,
      firePressed: false,
      clubPressed: false,
      directionChanged: false,
    });

    expect(state.eggs[0].x).toBe(5);
    expect(state.eggs[0].y).toBe(5);
    expect(state.eggs[0].flyFromX).toBe(6);
    expect(state.eggs[0].flyFromY).toBe(5);
    expect(state.eggs[0].flyDurationSeconds).toBeGreaterThan(0);
  });

  it("collects a displaced ring only after it lands on the player's tile", () => {
    let state = initLevel(0);
    state.eggs = [{ id: "ring-1", x: 6, y: 5, collected: false }];
    state.totalEggs = 1;
    state.player.tileX = 5;
    state.player.tileY = 5;
    state.player.x = 5;
    state.player.y = 5;
    state.creatures = [
      {
        id: "cr-1",
        kind: "ball",
        x: 5,
        y: 5,
        tileX: 5,
        tileY: 5,
        dir: "right",
        moveCooldown: 0.01,
        movesSinceRetarget: 0,
        alive: true,
      },
    ];
    state.player.invincibleTimer = 2.0;

    state = stepGame(state, 0.02, {
      direction: null,
      firePressed: false,
      clubPressed: false,
      directionChanged: false,
    });

    // Mid-flight: not yet collected
    expect(state.eggs[0].collected).toBe(false);
    expect(state.status).toBe("playing");

    // Advance until flight finishes
    for (let i = 0; i < 10; i++) {
      state = stepGame(state, 0.05, {
        direction: null,
        firePressed: false,
        clubPressed: false,
        directionChanged: false,
      });
    }

    expect(state.eggs[0].collected).toBe(true);
    expect(state.status).toBe("level_won");
  });

  it("primes after fifteen tile moves, with only the first five slowed", () => {
    let state = initLevel(0);
    state.volcanoes = [];
    state.grid = state.grid.map((row, y) =>
      row.map((_, x) =>
        x === 0 || y === 0 || x === row.length - 1 || y === state.grid.length - 1
          ? "wall"
          : "empty",
      ),
    );
    state.filledLava = state.grid.map((row) => row.map(() => false));
    state.blocks = [];
    state.mounds = [];
    state.hammers = [];
    state.prizes = [];
    state.damagedFloor = [];
    state.player.tileX = 16;
    state.player.tileY = 4;
    state.player.x = 16;
    state.player.y = 4;
    state.creatures = [
      {
        id: "bomb-1",
        kind: "bomb",
        x: 1,
        y: 5,
        tileX: 1,
        tileY: 5,
        dir: "right",
        moveCooldown: BOMB_SLOW_MOVE_INTERVAL_SECONDS,
        bombPhase: "running",
        bombMoves: 0,
        alive: true,
      },
    ];

    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      for (let move = 0; move < 4; move++) {
        state = stepGame(state, BOMB_SLOW_MOVE_INTERVAL_SECONDS, {
          direction: null,
          firePressed: false,
          clubPressed: false,
        });
      }
      expect(state.creatures[0]).toMatchObject({
        tileX: 5,
        bombMoves: 4,
        bombPhase: "running",
      });

      state = stepGame(state, BOMB_SLOW_MOVE_INTERVAL_SECONDS, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
      expect(state.creatures[0]).toMatchObject({ tileX: 6, bombMoves: 5 });
      expect(state.creatures[0]?.moveCooldown).toBeCloseTo(BOMB_MOVE_INTERVAL_SECONDS);

      for (let move = 0; move < 9; move++) {
        state = stepGame(state, BOMB_MOVE_INTERVAL_SECONDS, {
          direction: null,
          firePressed: false,
          clubPressed: false,
        });
      }
      expect(state.creatures[0]).toMatchObject({
        tileX: 15,
        bombMoves: 14,
        bombPhase: "running",
      });

      state = stepGame(state, BOMB_MOVE_INTERVAL_SECONDS, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
      expect(state.creatures[0]).toMatchObject({
        tileX: 16,
        bombMoves: 15,
        bombPhase: "priming",
        bombPhaseElapsedSeconds: 0,
      });

      state.creatures.push(
        {
          id: "victim-in",
          kind: "ball",
          x: 14,
          y: 4,
          tileX: 14,
          tileY: 4,
          dir: "down",
          moveCooldown: 99,
          alive: true,
        },
        {
          id: "survivor-out",
          kind: "ball",
          x: 20,
          y: 5,
          tileX: 20,
          tileY: 5,
          dir: "down",
          moveCooldown: 99,
          alive: true,
        },
      );
      state = stepGame(state, 0.85, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
      expect(state.creatures.find((creature) => creature.id === "bomb-1")?.bombPhase).toBe(
        "exploding",
      );
      expect(state.player.lives).toBe(2);
      expect(state.creatures.find((creature) => creature.id === "victim-in")).toBeUndefined();
      expect(state.creatures.find((creature) => creature.id === "survivor-out")).toBeDefined();

      state = stepGame(state, 0.7, {
        direction: null,
        firePressed: false,
        clubPressed: false,
      });
      expect(state.creatures.find((creature) => creature.id === "bomb-1")).toBeUndefined();
    } finally {
      random.mockRestore();
    }
  });

  it("removes a player flame when it reaches a bomb without changing the bomb", () => {
    const state = initLevel(0);
    state.volcanoes = [];
    state.player.tileX = 5;
    state.player.tileY = 5;
    state.player.x = 5;
    state.player.y = 5;
    state.player.dir = "right";
    state.creatures = [
      {
        id: "bomb-1",
        kind: "bomb",
        x: 6,
        y: 5,
        tileX: 6,
        tileY: 5,
        dir: "left",
        moveCooldown: 99,
        bombPhase: "running",
        alive: true,
      },
    ];

    const next = stepGame(state, 0.05, {
      direction: null,
      firePressed: true,
      clubPressed: false,
      directionChanged: false,
    });

    expect(next.flames).toHaveLength(0);
    expect(next.creatures.find((creature) => creature.id === "bomb-1")?.alive).toBe(true);
    expect(next.creatures.find((creature) => creature.id === "bomb-1")?.bombPhase).toBe("running");
  });

  it("spawns bomb enemies from a volcano respecting maxBombs", () => {
    const level = {
      ...LEVELS[0]!,
      columns: 7,
      rows: 5,
      map: ["#######", "#P...E#", "#..V..#", "#.....#", "#######"],
      terrainMap: ["#######", "#.....#", "#.....#", "#.....#", "#######"],
      elementsMap: [
        ".P...E.".padEnd(7, ".").replace(/^./, "."),
        ".P...E.",
        "...Z...",
        ".......",
        ".......",
      ],
      maxCreatures: 0,
      maxBombs: 1,
      volcanoCooldown: 1,
    };
    level.elementsMap = [".......", ".P...E.", "...Z...", ".......", "......."];
    let state = initLevel(0, 3, 0, [level]);
    expect(state.creatureLimits.bomb).toBe(1);

    state = stepGame(state, 1.05, {
      direction: null,
      firePressed: false,
      clubPressed: false,
      directionChanged: false,
    });
    state = stepGame(state, VOLCANO_OPEN_DURATION_SECONDS, {
      direction: null,
      firePressed: false,
      clubPressed: false,
      directionChanged: false,
    });
    const bombs = state.creatures.filter((c) => c.kind === "bomb");
    expect(bombs).toHaveLength(1);
    expect(bombs[0]?.bombPhase).toBe("running");
    expect(bombs[0]?.bombMoves).toBe(1);
    expect(bombs[0]?.moveCooldown).toBeCloseTo(BOMB_SLOW_MOVE_INTERVAL_SECONDS);
  });
});
