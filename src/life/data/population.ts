import type { AnimalPose, SpeciesId } from '../types.ts'

export interface Band {
  id: SpeciesId
  x: number
  z: number
  spread: number
  roam: number
  poses: readonly AnimalPose[]
  crown?: boolean
  young?: number
  yaw?: number
}

const G: AnimalPose = 'graze'
const S: AnimalPose = 'stand'
const R: AnimalPose = 'rest'
const T: AnimalPose = 'sit'
const W: AnimalPose = 'swim'

export const POPULATION: readonly Band[] = [
  { id: 'capybara', x: 5.3, z: 54, spread: 2.2, roam: 2, poses: [R, T, S], crown: true, yaw: 2.5 },
  { id: 'cat', x: -27.8, z: 56, spread: 0.4, roam: 3.5, poses: [T], yaw: 2.6 },
  { id: 'dog', x: -13, z: 35, spread: 0.6, roam: 9, poses: [S] },

  { id: 'capybara', x: -199, z: 20, spread: 4.5, roam: 6, poses: [G, R, S, T, R, G, S], young: 2 },
  { id: 'capybara', x: -224.5, z: 17, spread: 4, roam: 3.5, poses: [W, W, W] },
  { id: 'capybara', x: -214, z: 207, spread: 3, roam: 3, poses: [W, W] },

  { id: 'sheep', x: -143, z: 26, spread: 7, roam: 7, poses: [G, G, R, S, G, G, S], young: 2 },
  { id: 'sheep', x: -147, z: -39, spread: 6, roam: 6, poses: [G, S, G, R] },
  { id: 'sheep', x: 224, z: -15, spread: 7, roam: 7, poses: [G, G, S, G, R], young: 1 },
  { id: 'sheep', x: 230, z: 309, spread: 5, roam: 5, poses: [G, S, G, R] },

  { id: 'reindeer', x: 48, z: -306, spread: 8, roam: 7, poses: [S, G, R, G] },
  { id: 'reindeer', x: -46, z: -316, spread: 8, roam: 7, poses: [G, S, G] },
  { id: 'reindeer', x: 103, z: -282, spread: 4, roam: 5, poses: [G, S] },

  { id: 'crab', x: 150, z: 338, spread: 4, roam: 3.5, poses: [S, S, S] },
  { id: 'crab', x: -118, z: 342, spread: 5, roam: 3.5, poses: [S, S, S, S] },
  { id: 'dog', x: 34, z: 338, spread: 1, roam: 9, poses: [S] },

  { id: 'fox', x: 22, z: -206, spread: 2, roam: 26, poses: [S] },
  { id: 'fox', x: -300, z: 104, spread: 2, roam: 28, poses: [S] },
  { id: 'fox', x: 352, z: 118, spread: 2, roam: 30, poses: [S] },

  { id: 'hare', x: 19, z: 184, spread: 4, roam: 6, poses: [G, S, G] },
  { id: 'hare', x: 266, z: 34, spread: 4, roam: 6, poses: [G, S] },
  { id: 'hare', x: -183, z: 200, spread: 4, roam: 6, poses: [S, G] },
  { id: 'hare', x: 22, z: -236, spread: 3, roam: 5, poses: [S, G] }
]
