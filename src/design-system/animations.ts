// ---------------------------------------------------------------------------
// FrostDeck  -  Motion
// ---------------------------------------------------------------------------
//
// Things appear or are wiped clear. Nothing bounces, flies in, floats or
// pulses. 120 ms for hover, press and menus, 260 ms when something is cleared
// or revealed. The same values are in frost-tokens.css as --fr-time-*.
// ---------------------------------------------------------------------------

import type { Transition, Variants } from 'framer-motion'

const ease = [0.22, 1, 0.36, 1] as [number, number, number, number]

export const durations = {
  fast: 0.12,
  normal: 0.26,
} as const

export const easings = {
  easeOut: ease,
} as const

export const transitions = {
  fast: { duration: durations.fast, ease } satisfies Transition,
  normal: { duration: durations.normal, ease } satisfies Transition,
} as const

const fade: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: transitions.fast },
  exit: { opacity: 0, transition: transitions.fast },
}

export const pageTransition: Variants = fade
export const listItemVariants: Variants = fade
