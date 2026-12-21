import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

/** Provides controllable audio elements for background music tests. */
function stubAudio(rejectPlaybackInitially = false): Array<{
  src: string;
  loop: boolean;
  volume: number;
  currentTime: number;
  paused: boolean;
  rejectPlayback: boolean;
  play: ReturnType<typeof vi.fn>;
  pause: ReturnType<typeof vi.fn>;
}> {
  const elements: Array<{
    src: string;
    loop: boolean;
    volume: number;
    currentTime: number;
    paused: boolean;
    rejectPlayback: boolean;
    play: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
  }> = [];
  class FakeAudio {
    loop = false;
    volume = 1;
    currentTime = 0;
    paused = true;
    rejectPlayback = rejectPlaybackInitially;
    play = vi.fn(() => {
      if (this.rejectPlayback) return Promise.reject(new Error("autoplay blocked"));
      this.paused = false;
      return Promise.resolve();
    });
    pause = vi.fn(() => {
      this.paused = true;
    });

    constructor(public src: string) {
      elements.push(this);
    }
  }
  vi.stubGlobal("window", {});
  vi.stubGlobal("Audio", FakeAudio);
  return elements;
}

describe("island-selection music", () => {
  it("loops on the map, follows the sound toggle, and resets when stopped", async () => {
    const audioElements = stubAudio();
    const { sounds, startIslandSelectMusic, stopIslandSelectMusic, updateVolume } =
      await import("./audio");

    startIslandSelectMusic();
    const [music] = audioElements;
    expect(music?.src).toBe("/tabernicle-cubicle/sound/start.mp3");
    expect(music).toMatchObject({ loop: true, volume: 0.4, currentTime: 0, paused: false });

    sounds.enabled = false;
    updateVolume();
    expect(music?.volume).toBe(0);

    stopIslandSelectMusic();
    expect(music?.pause).toHaveBeenCalledOnce();
    expect(music?.currentTime).toBe(0);
    sounds.enabled = true;
  });

  it("retries playback after autoplay was blocked when the player interacts", async () => {
    const audioElements = stubAudio(true);
    const { resumeIslandSelectMusic, startIslandSelectMusic } = await import("./audio");

    startIslandSelectMusic();
    const music = audioElements[0]!;
    await Promise.resolve();
    music.rejectPlayback = false;

    resumeIslandSelectMusic();

    expect(music.play).toHaveBeenCalledTimes(2);
    expect(music.paused).toBe(false);
  });
});
