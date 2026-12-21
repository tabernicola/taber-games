import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { GameState } from "../logic/types";
import { VictoryModal } from "./VictoryModal";

describe("VictoryModal completion copy", () => {
  it.each(["es", "en", "eus"] as const)("avoids misleading stage numbers in %s", (lang) => {
    const state = { status: "game_completed", score: 123 } as GameState;
    const markup = renderToStaticMarkup(
      createElement(VictoryModal, {
        state,
        lang,
        onRetryLevel: vi.fn(),
        onRestartGame: vi.fn(),
      }),
    );

    expect(markup).toContain("123");
    expect(markup).not.toMatch(/\b(?:10|1)\b/);
    expect(markup).toContain("<button");
  });
});
