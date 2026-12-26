import type { DynamicPart, DynamicSpec } from '../../physics/shapes.ts'
import type { Anchor } from './moorings.ts'

export type ToyName = 'sign' | 'marker' | 'pin' | 'ball' | 'tumbler' | 'roller' | 'donut' | 'beast'

export interface Toy {
  sits: number
  body: Omit<DynamicSpec, 'id' | 'at'>
  crown?: DynamicPart[]
  anchor: Anchor
}

const SIDE = [0, 0, Math.SQRT1_2, Math.SQRT1_2]

export const TOYS: Record<ToyName, Toy> = {
  sign: {
    sits: 0,
    body: { shape: 'cylinder', radius: 1.42, height: 1.1, mass: 46, impact: 'plastic', friction: 0.25, restitution: 0.55, sinkRatio: 0.45, damping: 0.3 },
    crown: [{ shape: 'cylinder', radius: 0.3, height: 2.4, at: [0, 1.5, 0] }],
    anchor: { pull: 1.7, calm: 0.5, reach: 12, upright: 4.2, sway: 0.13 }
  },
  marker: {
    sits: 0,
    body: { shape: 'cylinder', radius: 2.75, height: 1.5, mass: 110, impact: 'plastic', friction: 0.25, restitution: 0.6, sinkRatio: 0.45, damping: 0.3 },
    crown: [{ shape: 'cylinder', radius: 1.3, height: 3.6, at: [0, 2.6, 0] }],
    anchor: { pull: 3.4, calm: 0.8, reach: 8, upright: 3.2, sway: 0.13, turn: 2 }
  },
  pin: {
    sits: 0,
    body: { shape: 'cylinder', radius: 0.84, height: 0.9, mass: 24, impact: 'plastic', friction: 0.2, restitution: 0.6, sinkRatio: 0.42, damping: 0.3 },
    crown: [{ shape: 'cylinder', radius: 0.42, height: 2, at: [0, 1.6, 0] }],
    anchor: { pull: 2.4, calm: 0.9, reach: 7, upright: 5, sway: 0.1 }
  },
  ball: {
    sits: 0.72,
    body: { shape: 'ball', radius: 1.5, mass: 9, impact: 'ball', friction: 0.4, restitution: 0.86, sinkRatio: 0.2, damping: 0.5 },
    anchor: { slack: 9, pull: 0.7, calm: 0.05, reach: 8, upright: 0 }
  },
  tumbler: {
    sits: 0,
    body: { shape: 'cylinder', radius: 1.28, height: 1.3, mass: 30, impact: 'soft', friction: 0.3, restitution: 0.82, sinkRatio: 0.45, damping: 0.2 },
    crown: [
      { shape: 'ball', radius: 1.2, at: [0, 0.45, 0] },
      { shape: 'ball', radius: 0.96, at: [0, 2.05, 0] }
    ],
    anchor: { slack: 1.2, pull: 1.2, calm: 0.3, reach: 9, upright: 4.4, sway: 0.07 }
  },
  roller: {
    sits: 0.33,
    body: { parts: [{ shape: 'cylinder', radius: 0.94, height: 4.9, at: [0, 0, 0], quat: SIDE }], mass: 24, impact: 'soft', friction: 0.4, restitution: 0.8, sinkRatio: 0.3, damping: 0.4 },
    anchor: { slack: 5, pull: 0.9, calm: 0.1, reach: 8, upright: 0 }
  },
  donut: {
    sits: 0.24,
    body: { shape: 'cylinder', radius: 2.1, height: 1.3, mass: 22, impact: 'soft', friction: 0.3, restitution: 0.84, sinkRatio: 0.34, damping: 0.3 },
    anchor: { slack: 4, pull: 0.9, calm: 0.1, reach: 8, upright: 2.4, sway: 0.2 }
  },
  beast: {
    sits: 0,
    body: {
      parts: [
        { shape: 'cylinder', radius: 1.5, height: 1.6, at: [0, 0, -2.6] },
        { shape: 'cylinder', radius: 1.95, height: 1.6, at: [0, 0, -0.2] },
        { shape: 'cylinder', radius: 1.4, height: 1.6, at: [0, 0, 2.1] }
      ],
      mass: 300, impact: 'soft', friction: 0.2, restitution: 0.8, sinkRatio: 0.45, damping: 0.4
    },
    crown: [
      { shape: 'ball', radius: 1.45, at: [0, 0.15, -2.5] },
      { shape: 'ball', radius: 1.8, at: [0, 0.18, -0.2] }
    ],
    anchor: { slack: 0.6, pull: 0.9, calm: 0.5, reach: 12, upright: 3, sway: 0.18, turn: 0.55 }
  }
}

export const toy = (name: ToyName, id: string, x: number, z: number, yaw = 0, level = 0): DynamicSpec => ({ ...TOYS[name].body, id, at: [x, level + TOYS[name].sits, z], yaw })
