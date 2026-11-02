import { Easing, FadeIn, FadeOut, Keyframe, LinearTransition, SlideOutLeft, SlideOutRight } from 'react-native-reanimated';

// Stocky's motion vocabulary. Playful through *what* moves (the jar fills, ticks draw themselves,
// bought things slide off toward the pantry), never through overshoot: no springs, no bounce.
// Everything decelerates into place. Reanimated honours the system "Remove animations" setting.

export const Ease = {
  /** Arrivals: quick start, long gentle settle. */
  out: Easing.bezier(0.16, 1, 0.3, 1),
  /** Departures: leave briskly. */
  in: Easing.bezier(0.4, 0, 1, 1),
  /** Things that go there and back (a tilt, a nod). */
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
} as const;

export const Duration = {
  /** Touch feedback. */
  press: 90,
  release: 220,
  /** Routine state changes. */
  base: 200,
  /** Layout moves and section changes. */
  move: 280,
  /** Exits run faster than entrances. */
  exit: 160,
} as const;

export const Motion = {
  enter: FadeIn.duration(Duration.base).easing(Ease.out),
  exit: FadeOut.duration(Duration.exit).easing(Ease.in),
  /** Siblings glide to their new place when a neighbour arrives or leaves. */
  layout: LinearTransition.duration(Duration.move).easing(Ease.out),
  /** Deleted: swept away to the left. */
  discard: SlideOutLeft.duration(240).easing(Ease.in),
  /** Bought and restocked: slides off toward the pantry. */
  restock: SlideOutRight.duration(320).easing(Ease.in),
  /** A small rise into place, for banners and messages. */
  rise: new Keyframe({
    0: { opacity: 0, transform: [{ translateY: 8 }] },
    100: { opacity: 1, transform: [{ translateY: 0 }], easing: Ease.out },
  }).duration(260),
} as const;

/** Text that changes value rolls in from the direction it moved: up for more, down for less. */
export function rollIn(direction: 1 | -1) {
  return new Keyframe({
    0: { opacity: 0, transform: [{ translateY: 10 * direction }] },
    100: { opacity: 1, transform: [{ translateY: 0 }], easing: Ease.out },
  }).duration(Duration.base);
}

export function rollOut(direction: 1 | -1) {
  return new Keyframe({
    0: { opacity: 1, transform: [{ translateY: 0 }] },
    100: { opacity: 0, transform: [{ translateY: -10 * direction }], easing: Ease.in },
  }).duration(Duration.exit);
}
