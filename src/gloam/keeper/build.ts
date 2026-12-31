import type { Build } from '../skin/quad.ts'

export const KEEPER: Build = {
  legs: [
    ['thighR', 'shinR', 'footR'],
    ['thighL', 'shinL', 'footL']
  ],
  soles: [{ x: 0.1, z: -0.02 }, { x: -0.1, z: -0.02 }, { x: 0.47, z: -0.24 }],
  poles: [-1, -1],
  toe: -0.13,
  heel: 0.07,
  front: 0,
  back: 0,
  bob: [0, 0, 0],
  rock: 0,
  arch: 0,
  paces: [
    { speed: 0, period: 0.95, duty: 0.68, shift: [0, 0.5, 0.52], lift: 0.05, sink: 0 },
    { speed: 1.05, period: 0.8, duty: 0.6, shift: [0, 0.5, 0.52], lift: 0.08, sink: 0 },
    { speed: 2.1, period: 0.54, duty: 0.5, shift: [0, 0.5, 0.52], lift: 0.1, sink: 0 }
  ]
}
