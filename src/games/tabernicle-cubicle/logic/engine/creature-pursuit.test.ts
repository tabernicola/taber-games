import { describe, expect, it } from "vitest";
import type { Direction } from "../types";
import { initLevel, stepGame } from "../engine";

const noInput = { direction: null, firePressed: false, clubPressed: false } as const;

/** Creates an enclosed test board with one ball and no unrelated obstacles. */
function createBallScenario(
  ball: { x: number; y: number; direction: Direction },
  player: { x: number; y: number },
) {
  const state = initLevel(0);
  const rows = state.grid.length;
  const columns = state.grid[0]?.length ?? 0;
  state.grid = Array.from({ length: rows }, (_, y) =>
    Array.from({ length: columns }, (_, x) =>
      x === 0 || y === 0 || x === columns - 1 || y === rows - 1 ? "wall" : "empty",
    ),
  );
  state.filledLava = Array.from({ length: rows }, () =>
    Array.from({ length: columns }, () => false),
  );
  state.player.x = player.x;
  state.player.y = player.y;
  state.player.tileX = player.x;
  state.player.tileY = player.y;
  state.player.invincibleTimer = 100;
  state.creatures = [
    {
      id: "pursuing-ball",
      kind: "ball",
      x: ball.x,
      y: ball.y,
      tileX: ball.x,
      tileY: ball.y,
      dir: ball.direction,
      moveCooldown: 0,
      movesSinceRetarget: 4,
      alive: true,
    },
  ];
  state.volcanoes = [];
  state.blocks = [];
  state.mounds = [];
  state.hammers = [];
  state.prizes = [];
  state.damagedFloor = [];
  return state;
}

describe("ball pursuit", () => {
  it("uses a shortest walkable route around an obstacle when one exists", () => {
    let state = createBallScenario({ x: 5, y: 5, direction: "right" }, { x: 8, y: 5 });
    state.grid[5]![6] = "wall";

    state = stepGame(state, 0.9, noInput);

    expect(state.creatures[0]).toMatchObject({ tileX: 5, tileY: 4, dir: "up" });
  });

  it("moves straight toward the player when no route exists, then takes a free side", () => {
    let state = createBallScenario({ x: 5, y: 5, direction: "up" }, { x: 8, y: 5 });
    for (const row of state.grid) row[6] = "wall";

    state = stepGame(state, 0.9, noInput);
    expect(state.creatures[0]).toMatchObject({ tileX: 5, tileY: 5, dir: "down" });

    state = stepGame(state, 0.9, noInput);
    expect(state.creatures[0]).toMatchObject({ tileX: 5, tileY: 6, dir: "down" });
  });

  it("recalculates its path after four successful moves", () => {
    let state = createBallScenario({ x: 5, y: 5, direction: "right" }, { x: 5, y: 10 });
    state = stepGame(state, 0.9, noInput);
    expect(state.creatures[0]).toMatchObject({ tileX: 5, tileY: 6, dir: "down" });

    state.player.x = 12;
    state.player.tileX = 12;
    state.player.y = 7;
    state.player.tileY = 7;

    for (let move = 0; move < 3; move++) state = stepGame(state, 0.9, noInput);
    expect(state.creatures[0]).toMatchObject({ tileX: 5, tileY: 9, dir: "down" });

    state = stepGame(state, 0.9, noInput);
    expect(state.creatures[0]).toMatchObject({
      tileX: 5,
      tileY: 8,
      dir: "up",
      movesSinceRetarget: 1,
    });
  });
});
