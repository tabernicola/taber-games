import { playEffect, setEffectsEnabled, unlockEffects } from "./soundEffects";

/**
 * Audio module for Tabernicle Cubicle background music.
 * Handles loading, looping playback, and level-start initialization.
 */

/**
 * Path to the background music file.
 */
const MUSIC_PATH = "/tabernicle-cubicle/sound/level1.mp3";
const ISLAND_SELECT_MUSIC_PATH = "/tabernicle-cubicle/sound/start.mp3";
const LEVEL_INTRO_PATH = "/tabernicle-cubicle/sound/level-intro.mp3";
const SHOOT_PATH = "/tabernicle-cubicle/sound/shoot.mp3";
const SPRING_PATH = "/tabernicle-cubicle/sound/spring.mp3";
const HAMMER_PATH = "/tabernicle-cubicle/sound/hammer.mp3";
const ICE_LAVA_PATH = "/tabernicle-cubicle/sound/ice-lava.mp3";
const SUCCESS_PATH = "/tabernicle-cubicle/sound/succes.mp3";

/**
 * Single HTMLAudioElement instance for background music.
 * Reused across levels to avoid multiple audio elements.
 */
let musicElement: HTMLAudioElement | null = null;
let islandSelectMusicElement: HTMLAudioElement | null = null;
let levelIntroElement: HTMLAudioElement | null = null;
let shootElement: HTMLAudioElement | null = null;
let springElement: HTMLAudioElement | null = null;
let hammerElement: HTMLAudioElement | null = null;
let iceLavaElement: HTMLAudioElement | null = null;
let successElement: HTMLAudioElement | null = null;

/**
 * Whether music playback has been blocked by browser autoplay policy.
 * When true, the music will attempt to start on the next user interaction.
 */
let autoplayBlocked = false;
let islandSelectAutoplayBlocked = false;
let urgencyMusic = false;

const NORMAL_PLAYBACK_RATE = 1;
const URGENCY_PLAYBACK_RATE = 1.25;

/**
 * Audio settings object used by UI components.
 * Controls whether sound is enabled/muted.
 */
export const sounds = {
  enabled: true,
};

/** Plays a cached MP3 effect from the start without overlapping stale positions. */
function playCachedEffect(element: HTMLAudioElement | null, volume: number): void {
  if (!sounds.enabled || !element) return;
  element.pause();
  element.currentTime = 0;
  element.volume = volume;
  element.play().catch(() => undefined);
}

/** Plays the level introduction sound. */
export function playLevelIntro(): void {
  if (typeof window === "undefined") return;
  levelIntroElement ??= new Audio(LEVEL_INTRO_PATH);
  playCachedEffect(levelIntroElement, 0.4);
}

/**
 * Initializes the audio element with the background music file.
 * This can be called safely multiple times; it returns the existing element if already loaded.
 *
 * @returns The HTMLAudioElement instance, or null if running in a server-side environment.
 */
export function initMusic(): HTMLAudioElement | null {
  if (typeof window === "undefined") {
    return null;
  }

  if (musicElement) {
    return musicElement;
  }

  const audio = new Audio(MUSIC_PATH);
  audio.loop = true;
  audio.volume = 0.4;
  audio.playbackRate = urgencyMusic ? URGENCY_PLAYBACK_RATE : NORMAL_PLAYBACK_RATE;
  musicElement = audio;

  return audio;
}

/** Starts the looping background music for the island-selection map. */
export function startIslandSelectMusic(): void {
  if (typeof window === "undefined") return;
  islandSelectMusicElement ??= new Audio(ISLAND_SELECT_MUSIC_PATH);
  islandSelectMusicElement.loop = true;
  islandSelectMusicElement.currentTime = 0;
  islandSelectMusicElement.volume = sounds.enabled ? 0.4 : 0;
  islandSelectMusicElement.play().then(
    () => {
      islandSelectAutoplayBlocked = false;
    },
    () => {
      islandSelectAutoplayBlocked = true;
    },
  );
}

/** Resumes map music after a user gesture if autoplay was blocked or paused. */
export function resumeIslandSelectMusic(): void {
  if (
    !islandSelectMusicElement ||
    (!islandSelectAutoplayBlocked && !islandSelectMusicElement.paused)
  )
    return;
  islandSelectMusicElement.play().then(
    () => {
      islandSelectAutoplayBlocked = false;
    },
    () => {
      islandSelectAutoplayBlocked = true;
    },
  );
}

/** Stops the island-selection music and resets it for the next map visit. */
export function stopIslandSelectMusic(): void {
  if (!islandSelectMusicElement) return;
  islandSelectMusicElement.pause();
  islandSelectMusicElement.currentTime = 0;
}

/**
 * Starts or restarts the background music from the beginning.
 * Handles browser autoplay restrictions gracefully.
 *
 * If playback is blocked by autoplay policy, the function records this state
 * and will attempt to play again when the user interacts with the game.
 */
export function startMusic(): void {
  const audio = initMusic();
  if (!audio) {
    return;
  }

  audio.currentTime = 0;
  audio.volume = sounds.enabled ? 0.4 : 0;

  audio.play().catch(() => {
    // Cualquier fallo de reproducción se trata como bloqueo de autoplay.
    // El reintento se hará en la próxima interacción del usuario.
    autoplayBlocked = true;
  });
}

/**
 * Prepares music playback from a user gesture for mobile browsers.
 *
 * Keep the audio element playing silently so mobile browsers retain the
 * user-gesture playback authorization until the level intro finishes.
 */
export function unlockAudio(): void {
  unlockEffects();
  const audio = initMusic();
  if (!audio) {
    return;
  }

  audio.volume = 0;
  audio.muted = false;

  const playback = audio.play();
  if (playback && typeof playback.then === "function") {
    playback
      .then(() => {
        autoplayBlocked = false;
      })
      .catch(() => {
        autoplayBlocked = true;
      });
  } else {
    autoplayBlocked = false;
  }
}

/**
 * Resumes music playback if it was paused.
 * This is called when the user interacts with the game after autoplay was blocked.
 */
export function resumeMusic(): void {
  if (!musicElement || autoplayBlocked) {
    return;
  }

  musicElement.play().catch(() => {
    autoplayBlocked = true;
  });
}

/**
 * Stops the background music and resets playback to the beginning.
 */
export function stopMusic(): void {
  if (!musicElement) {
    return;
  }

  musicElement.pause();
  musicElement.currentTime = 0;
}

/**
 * Pauses the background music without resetting playback position.
 */
export function pauseMusic(): void {
  if (!musicElement) {
    return;
  }

  musicElement.pause();
}

/**
 * Speeds up the background music during the final seconds of a level.
 */
export function setMusicUrgency(enabled: boolean): void {
  urgencyMusic = enabled;
  if (musicElement) {
    musicElement.playbackRate = enabled ? URGENCY_PLAYBACK_RATE : NORMAL_PLAYBACK_RATE;
  }
}

/**
 * Attempts to start music after a user interaction, in case autoplay was blocked.
 * This should be called on the first user interaction (keydown, touch, click).
 */
export function tryPlayMusicOnInteraction(): void {
  unlockEffects();
  if (autoplayBlocked && musicElement) {
    autoplayBlocked = false;
    musicElement.play().catch(() => {
      autoplayBlocked = true;
    });
  }
}

/**
 * Updates the audio volume based on the current mute state.
 * Should be called whenever the user toggles the sound in the UI.
 */
export function updateVolume(): void {
  setEffectsEnabled(sounds.enabled);
  if (islandSelectMusicElement) {
    islandSelectMusicElement.volume = sounds.enabled ? 0.4 : 0;
  }
  if (musicElement) {
    musicElement.volume = sounds.enabled ? 0.4 : 0;
  }
  if (levelIntroElement) {
    levelIntroElement.volume = sounds.enabled ? 0.4 : 0;
  }
  if (shootElement) {
    shootElement.volume = sounds.enabled ? 0.4 : 0;
  }
  if (springElement) {
    springElement.volume = sounds.enabled ? 0.4 : 0;
  }
  if (hammerElement) {
    hammerElement.volume = sounds.enabled ? 0.4 : 0;
  }
  if (iceLavaElement) {
    iceLavaElement.volume = sounds.enabled ? 0.4 : 0;
  }
  if (successElement) {
    successElement.volume = sounds.enabled ? 0.4 : 0;
  }
}

/** Plays the supplied shoot effect when firing. */
export function playFire(): void {
  if (typeof window === "undefined") return;
  shootElement ??= new Audio(SHOOT_PATH);
  playCachedEffect(shootElement, 0.4);
}

/** Plays the impact sound when a block or frozen ball reaches a spring mechanism. */
export function playSpringImpact(): void {
  if (typeof window === "undefined") return;
  springElement ??= new Audio(SPRING_PATH);
  playCachedEffect(springElement, 0.4);
}

/** Plays the impact sound when the hammer is struck or hits a movable object. */
export function playHammerImpact(): void {
  if (typeof window === "undefined") return;
  hammerElement ??= new Audio(HAMMER_PATH);
  playCachedEffect(hammerElement, 0.4);
}

/** Plays the sound of ice and a stone sinking into lava. */
export function playIceLava(): void {
  if (typeof window === "undefined") return;
  iceLavaElement ??= new Audio(ICE_LAVA_PATH);
  playCachedEffect(iceLavaElement, 0.4);
}

/** Stops the level music and plays the MP3 used for collecting all rings. */
export function playSuccess(): void {
  if (typeof window === "undefined") return;
  stopMusic();
  successElement ??= new Audio(SUCCESS_PATH);
  playCachedEffect(successElement, 0.5);
}
/** A quick club swing followed by a rounded wooden impact. */
export function playClubSmash(): void {
  playEffect(sounds.enabled, [
    { type: "noise", frequency: 1500, endFrequency: 420, duration: 0.1, volume: 0.11 },
    {
      type: "triangle",
      frequency: 210,
      endFrequency: 72,
      duration: 0.17,
      volume: 0.18,
      delay: 0.055,
    },
    { type: "noise", frequency: 600, endFrequency: 180, duration: 0.075, volume: 0.1, delay: 0.06 },
  ]);
}

/** A quiet earthy footstep, once per completed tile. */
export function playFootstep(): void {
  playEffect(sounds.enabled, [
    { type: "noise", frequency: 500, endFrequency: 140, duration: 0.065, volume: 0.07 },
  ]);
}

/** A bright two-note reward for collecting an egg. */
export function playEggCollect(): void {
  playEffect(sounds.enabled, [
    { frequency: 880, endFrequency: 880, duration: 0.12, volume: 0.12 },
    { frequency: 1320, endFrequency: 1320, duration: 0.2, volume: 0.1, delay: 0.09 },
  ]);
}

/** A short original ascending fanfare for clearing a level. */
export function playStageClear(): void {
  playEffect(
    sounds.enabled,
    [523, 659, 784, 1047].map((frequency, index) => ({
      frequency,
      endFrequency: frequency,
      duration: 0.24,
      volume: 0.1,
      delay: index * 0.13,
    })),
  );
}

/** A gritty rumble when a rock starts sliding. */
export function playBlockSlide(): void {
  playEffect(sounds.enabled, [
    { type: "noise", frequency: 700, endFrequency: 180, duration: 0.3, volume: 0.18 },
  ]);
}

/** A brittle crack when a creature turns to stone. */
export function playCalcine(): void {
  playEffect(sounds.enabled, [
    { type: "noise", frequency: 2400, endFrequency: 500, duration: 0.17, volume: 0.25 },
  ]);
}

/** A bubbling lava gulp and a short hiss as a block sinks into the lava. */
export function playLavaFill(): void {
  playEffect(sounds.enabled, [
    { type: "noise", frequency: 2200, endFrequency: 320, duration: 0.3, volume: 0.13 },
    { type: "sine", frequency: 125, endFrequency: 58, duration: 0.28, volume: 0.2 },
    { type: "sine", frequency: 230, endFrequency: 95, duration: 0.16, volume: 0.12, delay: 0.08 },
    { type: "sine", frequency: 170, endFrequency: 70, duration: 0.18, volume: 0.1, delay: 0.19 },
  ]);
}

/** A heavy impact when a rolling rock stops or breaks. */
export function playBlockStop(): void {
  playEffect(sounds.enabled, [
    { frequency: 120, endFrequency: 40, duration: 0.14, volume: 0.2 },
    { type: "noise", frequency: 950, endFrequency: 160, duration: 0.12, volume: 0.15 },
  ]);
}

/** A sharp stone crack followed by a short crumbling tail. */
export function playBlockBreak(): void {
  playEffect(sounds.enabled, [
    { type: "noise", frequency: 2600, endFrequency: 500, duration: 0.12, volume: 0.2 },
    {
      type: "triangle",
      frequency: 190,
      endFrequency: 52,
      duration: 0.22,
      volume: 0.16,
      delay: 0.015,
    },
    { type: "noise", frequency: 900, endFrequency: 140, duration: 0.2, volume: 0.12, delay: 0.07 },
  ]);
}

/** A bubbling, rising rumble as a lava creature emerges from a volcano. */
export function playCreatureSpawn(): void {
  playEffect(sounds.enabled, [
    { type: "sine", frequency: 85, endFrequency: 210, duration: 0.3, volume: 0.18 },
    {
      type: "noise",
      frequency: 500,
      endFrequency: 1500,
      duration: 0.24,
      volume: 0.12,
      delay: 0.04,
    },
    { type: "sine", frequency: 330, endFrequency: 180, duration: 0.12, volume: 0.08, delay: 0.21 },
  ]);
}

/** A falling buzzy tone when Taber takes damage. */
export function playHurt(): void {
  playEffect(sounds.enabled, [
    { type: "sawtooth", frequency: 420, endFrequency: 95, duration: 0.34, volume: 0.18 },
  ]);
}

/** A soft tally tone for each time bonus increment. */
export function playTimeBonusTick(): void {
  playEffect(sounds.enabled, [{ frequency: 880, endFrequency: 660, duration: 0.07, volume: 0.08 }]);
}
