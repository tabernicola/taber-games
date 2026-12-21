import { afterEach, describe, expect, it, vi } from "vitest";
import { getPlayerDeathFrameCol, renderPlayer } from "./player";
import { initLevel } from "../engine/init-level";
import {
  PLAYER_PUSH_ANIMATION_DURATION_SECONDS,
  PLAYER_PUSH_IMPACT_TIME_SECONDS,
} from "../engine/constants";
import { loadTaberImages } from "../renderer";

describe("getPlayerDeathFrameCol", () => {
  it("maps the hit animation duration across all ten frames", () => {
    expect(getPlayerDeathFrameCol(0.8)).toBe(0);
    expect(getPlayerDeathFrameCol(0.72)).toBe(1);
    expect(getPlayerDeathFrameCol(0.08)).toBe(9);
    expect(getPlayerDeathFrameCol(0)).toBe(9);
  });

  describe("player push rendering", () => {
    afterEach(() => vi.unstubAllGlobals());

    it("loads the push spritesheet in the browser and leaves it null on the server", () => {
      expect(loadTaberImages().pushSpritesheet).toBeNull();
      vi.stubGlobal("window", {});
      vi.stubGlobal(
        "Image",
        class {
          src = "";
        },
      );
      expect(loadTaberImages().pushSpritesheet?.src).toBe(
        "/tabernicle-cubicle/sprites/taber-push-128x128.png",
      );
    });

    it.each([
      ["down", 0],
      ["up", 1],
      ["left", 2],
      ["right", 3],
    ] as const)("uses the correct row and fourth frame facing %s", (dir, row) => {
      const state = initLevel(0);
      state.player.action = "pushing";
      state.player.dir = dir;
      state.player.actionTimer =
        PLAYER_PUSH_ANIMATION_DURATION_SECONDS - PLAYER_PUSH_IMPACT_TIME_SECONDS;
      const images = loadTaberImages();
      const push = { complete: true, naturalWidth: 1344, naturalHeight: 672 } as HTMLImageElement;
      images.pushSpritesheet = push;
      const drawImage = vi.fn();
      const ctx = {
        save: vi.fn(),
        restore: vi.fn(),
        beginPath: vi.fn(),
        ellipse: vi.fn(),
        fill: vi.fn(),
        drawImage,
      } as unknown as CanvasRenderingContext2D;

      renderPlayer(ctx, state, images, 32, 32, 0);

      expect(drawImage).toHaveBeenCalledOnce();
      expect(drawImage.mock.calls[0].slice(0, 5)).toEqual([push, 3 * 168, row * 168, 168, 168]);
    });

    it("uses every push frame and falls back to the normal sheet if push art is unavailable", () => {
      const state = initLevel(0);
      state.player.action = "pushing";
      const images = loadTaberImages();
      const normal = { complete: true, naturalWidth: 1024, naturalHeight: 512 } as HTMLImageElement;
      const push = { complete: true, naturalWidth: 1344, naturalHeight: 672 } as HTMLImageElement;
      images.spritesheet = normal;
      images.pushSpritesheet = push;
      const drawImage = vi.fn();
      const ctx = {
        save: vi.fn(),
        restore: vi.fn(),
        beginPath: vi.fn(),
        ellipse: vi.fn(),
        fill: vi.fn(),
        drawImage,
      } as unknown as CanvasRenderingContext2D;
      for (let frame = 0; frame < 8; frame++) {
        state.player.actionTimer = PLAYER_PUSH_ANIMATION_DURATION_SECONDS * (1 - (frame + 0.1) / 8);
        renderPlayer(ctx, state, images, 32, 32, 0);
        expect(drawImage.mock.lastCall?.[1]).toBe(frame * 168);
      }
      images.pushSpritesheet = null;
      renderPlayer(ctx, state, images, 32, 32, 0);
      expect(drawImage.mock.lastCall?.[0]).toBe(normal);
      expect(drawImage.mock.lastCall?.[3]).toBe(128);
    });
  });

  it("clamps action timers outside the animation duration", () => {
    expect(getPlayerDeathFrameCol(1)).toBe(0);
    expect(getPlayerDeathFrameCol(-1)).toBe(9);
  });
});
