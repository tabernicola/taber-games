import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TabernicleGameProps } from "../components/TabernicleGame";
import type { LevelMapProps } from "../components/LevelMap";
import { LEVELS } from "../logic/levels";

const mocks = vi.hoisted(() => ({
  stage: undefined as number | undefined,
  navigate: vi.fn(),
  gameProps: null as TabernicleGameProps | null,
  mapProps: null as LevelMapProps | null,
}));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
  useSearch: () => ({ stage: mocks.stage }),
}));
vi.mock("@/platform/i18n", () => ({ useI18n: () => ({ slug: "es" }) }));
vi.mock("../logic/levelStore", () => ({ useTabernicleLevels: () => ({ data: undefined }) }));
vi.mock("../components/TabernicleGame", () => ({
  TabernicleGame: (props: TabernicleGameProps) => {
    mocks.gameProps = props;
    return null;
  },
}));
vi.mock("../components/LevelMap", () => ({
  LevelMap: (props: LevelMapProps) => {
    mocks.mapProps = props;
    return null;
  },
}));

import { PlayPage } from "./PlayPage";

/** Renders the page and captures its child component's public props. */
function renderPage(): void {
  renderToStaticMarkup(createElement(PlayPage));
}

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  });
  mocks.stage = undefined;
  mocks.gameProps = null;
  mocks.mapProps = null;
  mocks.navigate.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe("PlayPage island flow", () => {
  it("starts on the map without falsely completed islands", () => {
    renderPage();
    expect(mocks.mapProps).toMatchObject({ tutorialCompleted: false, worldCompleted: false });
  });

  it.each([
    [5, 4, 5],
    [6, 5, LEVELS.length],
    [LEVELS.length, LEVELS.length - 1, LEVELS.length],
  ])("keeps direct stage %i inside its island", (stage, initialLevel, levelEndExclusive) => {
    mocks.stage = stage;
    renderPage();
    expect(mocks.gameProps?.initialLevel).toBe(initialLevel);
    expect(mocks.gameProps?.levelEndExclusive).toBe(levelEndExclusive);
  });

  it("records the win and clears direct-stage navigation when the island ends", () => {
    mocks.stage = 5;
    renderPage();
    mocks.gameProps?.onLevelComplete?.(4);
    mocks.gameProps?.onGroupComplete?.({ lives: 2, score: 1234 });
    expect(localStorage.getItem("tabernicle_completed_levels")).toBe("[4]");
    expect(mocks.navigate).toHaveBeenCalledWith({
      to: "/$lang/tabernicle-cubicle/play",
      params: { lang: "es" },
      search: { stage: undefined },
    });
  });

  it("restores completion on the map only after every tutorial level was won", () => {
    mocks.stage = 1;
    renderPage();
    for (let index = 0; index < 5; index++) mocks.gameProps?.onLevelComplete?.(index);
    mocks.stage = undefined;
    renderPage();
    expect(mocks.mapProps?.tutorialCompleted).toBe(true);
    expect(mocks.mapProps?.worldCompleted).toBe(false);
  });
});
