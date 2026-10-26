import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { useSyncExternalStore } from 'react';

import { haptic } from '@/lib/haptics';

// Stocky's sound + haptic moments. Each sound is paired with a haptic that feels like it:
//   pop   adding something        → light tap
//   tick  ticking off the list    → selection tick
//   chirp poking the mascot       → light tap
//   yay   restocked / refilled    → success + two little taps (a tiny celebration)
//   sad   something ran out       → warning + a soft thud
// Sounds respect the silent switch and can be turned off in Settings; haptics always play.

setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});

const SOURCES = {
  pop: require('@/assets/sounds/pop.wav'),
  tick: require('@/assets/sounds/tick.wav'),
  chirp: require('@/assets/sounds/chirp.wav'),
  yay: require('@/assets/sounds/yay.wav'),
  sad: require('@/assets/sounds/sad.wav'),
} as const;
type Sound = keyof typeof SOURCES;

// One player per sound for the app's lifetime (they're tiny), created on first use.
const players: Partial<Record<Sound, AudioPlayer>> = {};

const KEY = 'stocky.sounds';
let soundsOn = (() => {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
})();
const listeners = new Set<() => void>();

export function setSounds(on: boolean) {
  soundsOn = on;
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {}
  listeners.forEach((l) => l());
}

export function useSoundsOn(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => soundsOn,
  );
}

function play(sound: Sound) {
  if (!soundsOn) return;
  try {
    const player = (players[sound] ??= createAudioPlayer(SOURCES[sound]));
    player.seekTo(0).catch(() => {});
    player.play();
  } catch {
    // Sound is a nicety; never let it break an action.
  }
}

const later = (ms: number, fn: () => void) => setTimeout(fn, ms);

export const feedback = {
  pop: () => {
    play('pop');
    haptic.tap();
  },
  tick: () => {
    play('tick');
    haptic.select();
  },
  chirp: () => {
    play('chirp');
    haptic.tap();
  },
  yay: () => {
    play('yay');
    haptic.success();
    later(140, haptic.tap);
    later(260, haptic.tap);
  },
  sad: () => {
    play('sad');
    haptic.warning();
    later(320, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(() => {}));
  },
};
