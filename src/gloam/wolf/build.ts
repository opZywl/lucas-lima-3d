import type { Build } from '../skin/quad.ts'

export const WOLF: Build = {
  legs: [
    ['armR', 'foreR', 'handR'],
    ['armL', 'foreL', 'handL'],
    ['thighR', 'shinR', 'footR'],
    ['thighL', 'shinL', 'footL']
  ],
  soles: [{ x: 0.42, z: -1.2 }, { x: -0.42, z: -1.2 }, { x: 0.43, z: 1.34 }, { x: -0.43, z: 1.34 }],
  poles: [1, 1, -1, -1],
  toe: -0.3,
  heel: 0.24,
  front: 1.15,
  back: 1.35,
  bob: [0.03, 0.09, 0.3],
  rock: 0.17,
  arch: 0.36,
  paces: [
    { speed: 0, period: 1.6, duty: 0.72, shift: [0.25, 0.75, 0, 0.5], lift: 0.34, sink: 0 },
    { speed: 1.7, period: 1.24, duty: 0.66, shift: [0.25, 0.75, 0, 0.5], lift: 0.36, sink: 0.05 },
    { speed: 4.6, period: 0.68, duty: 0.46, shift: [0.5, 0, 0, 0.5], lift: 0.46, sink: 0.12 },
    { speed: 8, period: 0.6, duty: 0.3, shift: [0.56, 0.7, 0, 0.13], lift: 0.62, sink: 0.24 },
    { speed: 16, period: 0.5, duty: 0.22, shift: [0.54, 0.66, 0, 0.1], lift: 0.78, sink: 0.34 }
  ]
}
