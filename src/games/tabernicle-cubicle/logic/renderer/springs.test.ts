import { describe, expect, it, vi } from "vitest";
import { initLevel } from "../engine/init-level";
import { getSpringDelta } from "../springs";
import type { Direction, Spring } from "../types";
import { renderSprings } from "./springs";

describe("spring sprite placement", () => {
  it.each(["up", "down", "left", "right"] as const)(
    "draws a %s spring over exactly its two collision cells",
    (direction: Direction) => {
      const base = { x: 4, y: 5 };
      const delta = getSpringDelta(direction);
      const mechanism = { x: base.x + delta.x, y: base.y + delta.y };
      const spring: Spring = { id: "spring", base, mechanism, cells: [base, mechanism], direction };
      const state = initLevel(0);
      state.springs = [spring];
      const translate = vi.fn();
      const rotate = vi.fn();
      const scale = vi.fn();
      const drawImage = vi.fn();
      const ctx = {
        save: vi.fn(),
        restore: vi.fn(),
        translate,
        rotate,
        scale,
        drawImage,
      } as unknown as CanvasRenderingContext2D;
      const sprite = { complete: true, naturalWidth: 320, naturalHeight: 240 } as HTMLImageElement;
      const cellW = 27;
      const cellH = 19;

      renderSprings(ctx, state, cellW, cellH, sprite);

      const minX = Math.min(base.x, mechanism.x) * cellW;
      const minY = Math.min(base.y, mechanism.y) * cellH;
      const horizontal = direction === "left" || direction === "right";
      expect(translate).toHaveBeenCalledWith(
        minX + (horizontal ? cellW : cellW / 2),
        minY + (horizontal ? cellH / 2 : cellH),
      );
      expect(drawImage).toHaveBeenCalledWith(
        sprite,
        0,
        0,
        160,
        80,
        horizontal ? -cellW : -cellH,
        horizontal ? -cellH / 2 : -cellW / 2,
        horizontal ? cellW * 2 : cellH * 2,
        horizontal ? cellH : cellW,
      );
      if (direction === "up") expect(rotate).toHaveBeenCalledWith(-Math.PI / 2);
      if (direction === "down") expect(rotate).toHaveBeenCalledWith(Math.PI / 2);
      if (direction === "left") expect(scale).toHaveBeenCalledWith(-1, 1);
    },
  );
});
