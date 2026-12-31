import type { Build } from '../skin/quad.ts'

export const DOG: Build = {
  legs: [
    ['armR', 'foreR', 'handR'],
    ['armL', 'foreL', 'handL'],
    ['thighR', 'shinR', 'footR'],
    ['thighL', 'shinL', 'footL']
  ],
  soles: [{ x: 1.38, z: -1.86 }, { x: -1.38, z: -1.86 }, { x: 1.34, z: 1.5 }, { x: -1.34, z: 1.5 }],
  poles: [1, 1, -1, -1],
  toe: -0.72,
  heel: 0.55,
  front: 1.6,
  back: 1.7,
  bob: [0.05, 0.12, 0.34],
  rock: 0.13,
  arch: 0.2,
  paces: [
    { speed: 0, period: 1.5, duty: 0.74, shift: [0.25, 0.75, 0, 0.5], lift: 0.42, sink: 0.02 },
    { speed: 2.4, period: 1.25, duty: 0.66, shift: [0.25, 0.75, 0, 0.5], lift: 0.55, sink: 0.14 },
    { speed: 5.6, period: 0.82, duty: 0.5, shift: [0.5, 0, 0, 0.5], lift: 0.7, sink: 0.3 },
    { speed: 11, period: 0.66, duty: 0.32, shift: [0.5, 0.62, 0, 0.12], lift: 0.95, sink: 0.42 },
    { speed: 16, period: 0.56, duty: 0.27, shift: [0.5, 0.6, 0, 0.1], lift: 1.05, sink: 0.5 }
  ]
}
