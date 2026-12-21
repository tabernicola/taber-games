import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { GameState } from "../logic/types";
import { GameStatusBar } from "./GameHud";

describe("GameStatusBar island-stage label", () => {
  it.each([
    [0, "1-1"],
    [4, "1-5"],
    [5, "2-1"],
    [9, "2-5"],
  ])("displays the label for global index %i", (levelIndex, expected) => {
    const state = {
      levelIndex,
      score: 0,
      levelTimeLimitSeconds: 100,
      levelTimeSeconds: 0,
      player: { lives: 3 },
    } as GameState;
    const markup = renderToStaticMarkup(createElement(GameStatusBar, { state, lang: "es" }));

    expect(markup).toContain(`aria-label="Fase: ${expected}"`);
    expect(markup).toContain(`>${expected}</div>`);
  });
});
