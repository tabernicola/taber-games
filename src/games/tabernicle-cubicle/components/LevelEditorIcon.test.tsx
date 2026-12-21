import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LevelEditorIcon } from "./LevelEditorIcon";

describe("LevelEditorIcon enemy previews", () => {
  it("renders a bomb volcano with the same icon as a standard volcano", () => {
    const render = (char: string) =>
      renderToStaticMarkup(
        createElement(LevelEditorIcon, { char, direction: "down", className: "h-5 w-5" }),
      );

    expect(render("Z")).toBe(render("V"));
  });

  it.each([
    ["C", "enemy1-128x128.png"],
    ["N", "enemy2-128x128.png"],
  ] as const)("shows %s using the first sprite frame", (char, spriteFile) => {
    const markup = renderToStaticMarkup(
      createElement(LevelEditorIcon, { char, direction: "left", className: "h-5 w-5" }),
    );

    expect(markup).toContain(spriteFile);
    expect(markup).toContain("background-position:0% 0%");
    expect(markup).toContain("background-size:800% 400%");
  });
});
