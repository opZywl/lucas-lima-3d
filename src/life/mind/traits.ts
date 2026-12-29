import type { ActId } from '../skin/acts.ts'
import type { AnimalPose, SpeciesId } from '../types.ts'

export type Still = 'idle' | 'graze' | 'rest' | 'sit' | 'swim' | 'alert' | 'wave' | 'freeze' | 'kick'
export type Deed = Still | Exclude<ActId, 'alert' | 'freeze' | 'kick'> | 'wander'
export type Habit = readonly [deed: Deed, weight: number, least: number, most: number]

export interface Trait {
  size: number
  half: number
  long: number
  turn: number
  roam: 'walk' | 'trot'
  shy: number
  nerve: number
  flight: number
  escape: number
  notice: number
  patience: number
  view: number
  spread: number
  ears: number
  wag: number
  habits: Partial<Record<AnimalPose, readonly Habit[]>> & { stand: readonly Habit[] }
}

export const SEATED = new Set<Deed>(['scratch', 'groom'])
export const LOOPS = new Set<Deed>(['idle', 'graze', 'rest', 'sit', 'swim', 'alert', 'wave', 'freeze', 'kick'])
export const LYING = new Set<Deed>(['rest', 'swim'])

export const TRAITS: Record<SpeciesId, Trait> = {
  capybara: {
    size: 1.6,
    half: 0.4,
    long: 0.88,
    turn: 1.5,
    roam: 'walk',
    shy: 0.35,
    nerve: 1.7,
    flight: 0,
    escape: 0,
    notice: 15,
    patience: 5,
    view: 205,
    spread: 1.15,
    ears: 1.3,
    wag: 0,
    habits: {
      stand: [['idle', 3, 6, 14], ['graze', 3, 9, 20], ['wander', 2, 0, 0], ['sit', 1.6, 14, 30], ['rest', 1, 25, 60], ['yawn', 0.45, 0, 0]],
      graze: [['graze', 6, 9, 22], ['idle', 1.4, 5, 10], ['wander', 2.6, 0, 0], ['yawn', 0.2, 0, 0]],
      rest: [['rest', 8, 40, 100], ['sit', 1, 14, 26], ['yawn', 0.3, 0, 0], ['idle', 0.3, 5, 9]],
      sit: [['sit', 6, 18, 45], ['yawn', 0.6, 0, 0], ['rest', 1, 30, 60], ['idle', 0.5, 5, 9]],
      swim: [['swim', 1, 20, 60]]
    }
  },
  sheep: {
    size: 1.35,
    half: 0.43,
    long: 0.74,
    turn: 1.8,
    roam: 'walk',
    shy: 0.7,
    nerve: 1.9,
    flight: 4.2,
    escape: 7,
    notice: 22,
    patience: 4,
    view: 240,
    spread: 1.25,
    ears: 0.9,
    wag: 0.4,
    habits: {
      stand: [['idle', 3, 5, 11], ['graze', 5, 8, 20], ['wander', 2.4, 0, 0], ['stamp', 0.2, 0, 0], ['shake', 0.25, 0, 0]],
      graze: [['graze', 8, 9, 24], ['idle', 1.6, 4, 9], ['wander', 2.8, 0, 0], ['shake', 0.2, 0, 0]],
      rest: [['rest', 9, 40, 110], ['idle', 0.6, 6, 12], ['graze', 0.5, 8, 16]]
    }
  },
  reindeer: {
    size: 1.12,
    half: 0.36,
    long: 0.95,
    turn: 1.3,
    roam: 'walk',
    shy: 0.9,
    nerve: 2.1,
    flight: 5.5,
    escape: 10,
    notice: 34,
    patience: 5,
    view: 290,
    spread: 1.7,
    ears: 1,
    wag: 0.2,
    habits: {
      stand: [['idle', 3.4, 6, 13], ['graze', 3, 8, 18], ['dig', 1.4, 0, 0], ['wander', 2.4, 0, 0], ['stamp', 0.9, 0, 0], ['shake', 0.7, 0, 0], ['rest', 0.6, 40, 90]],
      graze: [['graze', 6, 8, 20], ['dig', 2, 0, 0], ['idle', 1.6, 5, 10], ['wander', 2.4, 0, 0], ['shake', 0.4, 0, 0]],
      rest: [['rest', 9, 50, 120], ['idle', 0.6, 8, 14]]
    }
  },
  dog: {
    size: 1.25,
    half: 0.21,
    long: 0.62,
    turn: 3,
    roam: 'trot',
    shy: 0.45,
    nerve: 1.3,
    flight: 0,
    escape: 0,
    notice: 26,
    patience: 9,
    view: 170,
    spread: 0.9,
    ears: 1.1,
    wag: 1,
    habits: {
      stand: [['idle', 2.4, 3, 7], ['graze', 2.6, 4, 8], ['wander', 3.4, 0, 0], ['sit', 1.8, 8, 18], ['stretch', 0.4, 0, 0], ['shake', 0.4, 0, 0], ['bark', 0.3, 0, 0], ['scratch', 0.4, 0, 0], ['rest', 0.6, 20, 40]],
      sit: [['sit', 6, 10, 26], ['scratch', 0.8, 0, 0], ['idle', 0.7, 3, 6], ['rest', 0.8, 20, 40]],
      rest: [['rest', 8, 30, 70], ['sit', 0.8, 8, 16], ['stretch', 0.4, 0, 0]]
    }
  },
  cat: {
    size: 1.65,
    half: 0.16,
    long: 0.46,
    turn: 3,
    roam: 'walk',
    shy: 0.6,
    nerve: 1.5,
    flight: 1.7,
    escape: 4,
    notice: 24,
    patience: 14,
    view: 120,
    spread: 0.6,
    ears: 1.2,
    wag: 0,
    habits: {
      stand: [['idle', 2, 4, 9], ['wander', 2.4, 0, 0], ['sit', 4, 14, 32], ['groom', 1.2, 0, 0], ['stretch', 0.4, 0, 0], ['rest', 1, 30, 60]],
      sit: [['sit', 6, 14, 36], ['groom', 1.8, 0, 0], ['yawn', 0.3, 0, 0], ['wander', 0.7, 0, 0], ['rest', 0.8, 30, 70], ['scratch', 0.3, 0, 0]],
      rest: [['rest', 9, 40, 110], ['stretch', 0.4, 0, 0], ['groom', 0.5, 0, 0], ['yawn', 0.3, 0, 0]]
    }
  },
  fox: {
    size: 1.5,
    half: 0.2,
    long: 0.66,
    turn: 3.2,
    roam: 'trot',
    shy: 1.2,
    nerve: 2.4,
    flight: 15,
    escape: 18,
    notice: 44,
    patience: 5,
    view: 170,
    spread: 1.5,
    ears: 1.3,
    wag: 0,
    habits: {
      stand: [['wander', 4.6, 0, 0], ['graze', 1.8, 4, 8], ['pounce', 1.3, 0, 0], ['idle', 1.6, 3, 7], ['sit', 1.1, 8, 18], ['stretch', 0.2, 0, 0]],
      sit: [['sit', 5, 10, 25], ['idle', 1, 4, 8], ['stretch', 0.4, 0, 0], ['wander', 0.8, 0, 0]],
      rest: [['rest', 8, 40, 90], ['stretch', 0.5, 0, 0], ['idle', 0.5, 4, 8]]
    }
  },
  hare: {
    size: 1.9,
    half: 0.19,
    long: 0.45,
    turn: 4,
    roam: 'walk',
    shy: 1,
    nerve: 2.2,
    flight: 9,
    escape: 15,
    notice: 26,
    patience: 5,
    view: 105,
    spread: 0.8,
    ears: 1.6,
    wag: 0.3,
    habits: {
      stand: [['idle', 2.6, 3, 8], ['graze', 3.6, 6, 14], ['wander', 2.6, 0, 0], ['alert', 1.4, 4, 9], ['wash', 0.8, 0, 0], ['rest', 0.6, 20, 40]],
      graze: [['graze', 6, 6, 15], ['idle', 1.4, 3, 6], ['wander', 2.4, 0, 0], ['alert', 1, 3, 7]],
      rest: [['rest', 9, 30, 80], ['wash', 0.5, 0, 0], ['idle', 0.6, 3, 7]]
    }
  },
  goat: {
    size: 1.55,
    half: 0.46,
    long: 0.95,
    turn: 2.4,
    roam: 'walk',
    shy: 0.3,
    nerve: 0.95,
    flight: 0,
    escape: 4,
    notice: 48,
    patience: 9,
    view: 300,
    spread: 2.1,
    ears: 1.2,
    wag: 0.5,
    habits: {
      stand: [['idle', 3.4, 4, 9], ['graze', 4, 7, 16], ['wander', 2.6, 0, 0], ['stamp', 0.7, 0, 0], ['shake', 0.5, 0, 0], ['bleat', 1.1, 0, 0]],
      graze: [['graze', 7, 8, 20], ['idle', 2, 4, 8], ['wander', 2.6, 0, 0], ['shake', 0.3, 0, 0], ['bleat', 0.8, 0, 0]],
      rest: [['rest', 8, 30, 70], ['idle', 0.8, 5, 10], ['bleat', 0.5, 0, 0]]
    }
  },
  crab: {
    size: 2.1,
    half: 0.46,
    long: 0.32,
    turn: 3.4,
    roam: 'walk',
    shy: 0.6,
    nerve: 1.6,
    flight: 3.4,
    escape: 3.4,
    notice: 9,
    patience: 3,
    view: 75,
    spread: 0.5,
    ears: 0,
    wag: 0,
    habits: {
      stand: [['idle', 2.4, 1.5, 5], ['graze', 2.4, 4, 9], ['wander', 4, 0, 0], ['wave', 2, 3, 7]],
      rest: [['rest', 8, 20, 60], ['idle', 1, 3, 6], ['wave', 0.6, 3, 5]]
    }
  }
}
