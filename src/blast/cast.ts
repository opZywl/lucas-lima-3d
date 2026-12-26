import type { DynamicPart } from '../physics/world'
import type { ImpactKind } from '../types'
import type { Kind } from './rules'

export interface Role {
  mass: number
  impact: ImpactKind
  parts: DynamicPart[]
  radius: number
  power: number
  size: number
  debris: string[]
  friction: number
  damping: number
}

export const ROLES: Record<Kind, Role> = {
  bomb: { mass: 26, impact: 'metal', parts: [{ shape: 'ball', radius: 0.63 }], radius: 7.5, power: 9.5, size: 1.05, debris: ['#4b3f86', '#ffc13d', '#ff5a38', '#4b3f86'], friction: 0.7, damping: 0.5 },
  keg: { mass: 30, impact: 'wood', parts: [{ shape: 'cylinder', radius: 0.58, height: 1.32 }], radius: 8.5, power: 10.5, size: 1.2, debris: ['#f7413c', '#fff3dc', '#df9450', '#54478f'], friction: 0.7, damping: 0.4 },
  crate: { mass: 18, impact: 'wood', parts: [{ shape: 'box', half: [0.585, 0.585, 0.585] }], radius: 7, power: 9, size: 1, debris: ['#ffb14a', '#d06d2c', '#ffbd60', '#fff3dc'], friction: 0.7, damping: 0.4 },
  bauble: { mass: 14, impact: 'glass', parts: [{ shape: 'ball', radius: 0.6 }], radius: 6.5, power: 8.5, size: 0.95, debris: ['#f5344a', '#ffc93f', '#fff6e6', '#f5344a'], friction: 0.6, damping: 0.5 },
  snowman: { mass: 28, impact: 'snow', parts: [{ shape: 'ball', radius: 0.55, at: [0, -0.33, 0] }, { shape: 'ball', radius: 0.42, at: [0, 0.4, 0] }], radius: 7, power: 9, size: 1.05, debris: ['#fbfdff', '#fbfdff', '#ff3f4d', '#ff8a2b'], friction: 0.7, damping: 0.6 },
  melon: { mass: 20, impact: 'soft', parts: [{ shape: 'ball', radius: 0.58 }], radius: 6.5, power: 8.5, size: 0.95, debris: ['#17884a', '#a4e455', '#ff4a55', '#ff4a55'], friction: 0.7, damping: 0.5 }
}
