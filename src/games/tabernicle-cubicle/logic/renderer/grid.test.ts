import { describe, expect, it, vi } from "vitest";
import { initLevel } from "../engine";
import { TABERNICLE_VISUAL_STYLES, type TabernicleVisualStyleId } from "../visualStyles";
import { renderGridBase } from "./grid";
import { renderRoughGround } from "./rough";

describe("renderGridBase", () => {
  it("renders individual normal floor tiles with subtle gradients and no borders for every style", () => {
    for (const styleId of Object.keys(TABERNICLE_VISUAL_STYLES) as TabernicleVisualStyleId[]) {
      const state = initLevel(0);
      state.grid = [
        ["empty", "empty"],
        ["empty", "empty"],
      ];
      state.filledLava = [
        [false, false],
        [false, false],
      ];
      state.damagedFloor = [];
      state.visualStyleId = styleId;

      const fillCalls: { style: unknown; args: number[] }[] = [];
      const createLinearGradient = vi.fn(() => ({
        addColorStop: vi.fn(),
      }));
      const mockContext = {
        fillStyle: "",
        fillRect(...args: number[]) {
          fillCalls.push({ style: mockContext.fillStyle, args });
        },
        createLinearGradient,
        strokeRect: vi.fn(),
      };
      const ctx = mockContext as unknown as CanvasRenderingContext2D;

      renderGridBase(ctx, state, 20.5, 15.5, 0, null);

      expect(fillCalls).toHaveLength(8);
      expect(fillCalls.filter((_, index) => index % 2 === 0).map(({ style }) => style)).toEqual(
        Array(4).fill(TABERNICLE_VISUAL_STYLES[styleId].floor[0]),
      );
      expect(
        fillCalls.filter((_, index) => index % 2 === 1).every(({ style }) => style !== ""),
      ).toBe(true);
      expect(createLinearGradient).toHaveBeenCalledTimes(4);
      expect(createLinearGradient).toHaveBeenNthCalledWith(1, 0, 0, 20.5, 15.5);
      expect(createLinearGradient).toHaveBeenNthCalledWith(2, 20.5, 0, 41, 15.5);
      expect(ctx.strokeRect).not.toHaveBeenCalled();
    }
  });

  it("includes help and filled lava while excluding obstacles and damaged floor", () => {
    const state = initLevel(0);
    state.grid = [["empty", "help", "lava", "lava", "rough", "wall", "empty"]];
    state.filledLava = [[false, false, true, false, false, false, false]];
    state.damagedFloor = [{ x: 6, y: 0, timeRemaining: 3 }];
    const ctx = {
      rect: vi.fn(),
      beginPath: vi.fn(),
      fill: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      stroke: vi.fn(),
      fillText: vi.fn(),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      globalAlpha: 1,
    } as unknown as CanvasRenderingContext2D;

    renderGridBase(ctx, state, 20, 20, 0, null);

    expect(ctx.rect).not.toHaveBeenCalled();
    expect(ctx.fillText).toHaveBeenCalledWith("?", 30, 10);
    expect(ctx.createLinearGradient).toHaveBeenCalledTimes(5);
  });
});

describe("renderRoughGround", () => {
  it("renders rough tiles with only bevel shading and no surface drawings", () => {
    const state = initLevel(0);
    state.grid = [["rough"]];
    state.damagedFloor = [];
    const ctx = {
      fillStyle: "",
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      stroke: vi.fn(),
    } as unknown as CanvasRenderingContext2D;

    renderRoughGround(ctx, state, 20, 20);

    expect(ctx.fillRect).toHaveBeenCalledTimes(6);
    expect(ctx.beginPath).not.toHaveBeenCalled();
    expect(ctx.stroke).not.toHaveBeenCalled();
  });
});
