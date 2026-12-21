import { describe, expect, it, vi } from "vitest";
import { renderLevelIntro } from "./renderer";

describe("renderLevelIntro", () => {
  it.each([
    ["es", "1-5", "FASE 1-5"],
    ["en", "2-1", "LEVEL 2-1"],
    ["eu", "2-5", "MAILA 2-5"],
  ] as const)("renders the supplied label in %s", (lang, levelNumber, expected) => {
    const fillText = vi.fn((_text: string) => {});
    const ctx = {
      fillRect: vi.fn(),
      measureText: (text: string) => ({ width: text.length * 10 }),
      save: vi.fn(),
      restore: vi.fn(),
      strokeText: vi.fn(),
      fillText,
    } as unknown as CanvasRenderingContext2D;

    renderLevelIntro(ctx, 800, 600, { levelNumber, progress: 0.5, lang });

    expect(fillText.mock.calls.map(([letter]) => letter).join("")).toBe(expected);
  });
});
