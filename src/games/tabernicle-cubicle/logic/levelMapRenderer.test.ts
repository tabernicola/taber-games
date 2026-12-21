import { afterEach, describe, expect, it, vi } from "vitest";
import { drawIslandMap } from "./levelMapRenderer";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("drawIslandMap", () => {
  it("draws island numbers and status captions without island names", () => {
    const fillText = vi.fn((_text: string) => {});
    const context = new Proxy(
      {
        fillText,
        measureText: (text: string) => ({ width: text.length * 7 }),
        createLinearGradient: () => ({ addColorStop: vi.fn() }),
      },
      { get: (target, key) => Reflect.get(target, key) ?? vi.fn() },
    ) as unknown as CanvasRenderingContext2D;
    const canvas = {
      clientWidth: 960,
      clientHeight: 560,
      width: 960,
      height: 560,
      getContext: () => context,
    } as unknown as HTMLCanvasElement;
    vi.stubGlobal("window", { devicePixelRatio: 1 });

    drawIslandMap({
      canvas,
      fromNode: "start",
      toNode: "start",
      moveProgress: 1,
      maxUnlockedGroup: 1,
      completedGroups: [false, false],
      copy: { locked: "Bloqueado", completed: "Completado", enter: "Entrar" },
      playerImage: null,
      timeSeconds: 0,
    });

    const texts = fillText.mock.calls.map(([text]) => text);
    expect(texts).toContain("S");
    expect(texts).toContain("1");
    expect(texts).toContain("2");
    expect(texts).toContain("3");
    expect(texts).toContain("Entrar");
    expect(texts).toContain("Bloqueado");
    expect(texts).not.toContain("Aprendizaje");
    expect(texts).not.toContain("Primer mundo");
    expect(texts).not.toContain("Bosque de Lava");
  });

  it("uses the supplied artwork for the start and first two islands", () => {
    const artwork = [0, 1, 2].map(
      () => ({ complete: true, naturalWidth: 256, naturalHeight: 227 }) as HTMLImageElement,
    );
    const drawImage = vi.fn();
    const context = new Proxy(
      {
        drawImage,
        measureText: (text: string) => ({ width: text.length * 7 }),
        createLinearGradient: () => ({ addColorStop: vi.fn() }),
      },
      { get: (target, key) => Reflect.get(target, key) ?? vi.fn() },
    ) as unknown as CanvasRenderingContext2D;
    const canvas = {
      clientWidth: 960,
      clientHeight: 560,
      width: 960,
      height: 560,
      getContext: () => context,
    } as unknown as HTMLCanvasElement;
    vi.stubGlobal("window", { devicePixelRatio: 1 });

    drawIslandMap({
      canvas,
      islandImages: artwork,
      fromNode: "start",
      toNode: "start",
      moveProgress: 1,
      maxUnlockedGroup: 1,
      completedGroups: [false, false],
      copy: { locked: "Bloqueado", completed: "Completado", enter: "Entrar" },
      playerImage: null,
      timeSeconds: 0,
    });

    expect(drawImage.mock.calls.map(([image]) => image)).toEqual(artwork);
  });

  it.each([420, 560])("scales island artwork to avoid overlap in a %i px map", (height) => {
    const artwork = [0, 1, 2].map(
      () => ({ complete: true, naturalWidth: 256, naturalHeight: 227 }) as HTMLImageElement,
    );
    const drawImage = vi.fn();
    const context = new Proxy(
      {
        drawImage,
        measureText: (text: string) => ({ width: text.length * 7 }),
        createLinearGradient: () => ({ addColorStop: vi.fn() }),
      },
      { get: (target, key) => Reflect.get(target, key) ?? vi.fn() },
    ) as unknown as CanvasRenderingContext2D;
    const canvas = {
      clientWidth: 320,
      clientHeight: height,
      width: 320,
      height,
      getContext: () => context,
    } as unknown as HTMLCanvasElement;
    vi.stubGlobal("window", { devicePixelRatio: 1 });

    drawIslandMap({
      canvas,
      islandImages: artwork,
      fromNode: "start",
      toNode: "start",
      moveProgress: 1,
      maxUnlockedGroup: 1,
      completedGroups: [false, false],
      copy: { locked: "Bloqueado", completed: "Completado", enter: "Entrar" },
      playerImage: null,
      timeSeconds: 0,
    });

    const bounds = drawImage.mock.calls.map(([, x, y, width, imageHeight]) => ({
      left: x,
      right: x + width,
      top: y,
      bottom: y + imageHeight,
    }));
    for (let first = 0; first < bounds.length; first++) {
      for (let second = first + 1; second < bounds.length; second++) {
        const a = bounds[first]!;
        const b = bounds[second]!;
        expect(
          a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
        ).toBe(true);
      }
    }
    expect(drawImage.mock.calls.every(([, , , width]) => width <= height * 0.25)).toBe(true);
  });
});
