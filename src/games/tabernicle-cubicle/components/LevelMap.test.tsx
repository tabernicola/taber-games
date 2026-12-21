import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LevelMap } from "./LevelMap";

describe("LevelMap island labels", () => {
  it.each([
    [null, "Salida"],
    ["tutorial", "Isla 1"],
    ["world", "Isla 2"],
  ] as const)("initially selects %s at the map", (initialGroup, selectedLabel) => {
    const markup = renderToStaticMarkup(
      createElement(LevelMap, {
        lang: "es",
        tutorialCompleted: false,
        worldCompleted: false,
        initialGroup,
        onConfirmGroup: vi.fn(),
      }),
    );

    expect(markup).toContain(`<p aria-live="polite">${selectedLabel}</p>`);
  });

  it.each([
    ["es", "Isla 1 — Completado", "Isla 2 — Entrar", "Isla 3 — Bloqueado"],
    ["en", "Island 1 — Completed", "Island 2 — Enter", "Island 3 — Locked"],
    ["eus", "Uhartea 1 — Osatuta", "Uhartea 2 — Sartu", "Uhartea 3 — Blokeatuta"],
  ] as const)(
    "exposes numbered islands and their status without names in %s",
    (lang, first, second, third) => {
      const markup = renderToStaticMarkup(
        createElement(LevelMap, {
          lang,
          tutorialCompleted: true,
          worldCompleted: false,
          onConfirmGroup: vi.fn(),
        }),
      );

      expect(markup).toContain(first);
      expect(markup).toContain(second);
      expect(markup).toContain(third);
      expect(markup).toContain('aria-live="polite"');
      expect(markup).not.toContain("Aprendizaje");
      expect(markup).not.toContain("Primer mundo");
      expect(markup).toMatch(/(?:Completado|Completed|Osatuta)/);
      expect(markup).toMatch(/(?:Bloqueado|Locked|Blokeatuta)/);
    },
  );
});
