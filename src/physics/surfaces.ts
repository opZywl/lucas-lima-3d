import type { ImpactKind, Surface } from '../types.ts'

export interface SurfaceFeel {
  grip: number
  pace: number
  friction: number
  impact: ImpactKind
}

export const FLOOR = 0.3
export const BOUNCE = 0.15

export const SURFACES: Record<Surface, SurfaceFeel> = {
  asphalt: { grip: 1, pace: 1, friction: 0.32, impact: 'stone' },
  stone: { grip: 1, pace: 1, friction: 0.3, impact: 'stone' },
  wood: { grip: 0.97, pace: 1, friction: 0.3, impact: 'wood' },
  metal: { grip: 0.92, pace: 1, friction: 0.24, impact: 'metal' },
  grass: { grip: 0.92, pace: 0.96, friction: 0.34, impact: 'soft' },
  dirt: { grip: 0.94, pace: 0.98, friction: 0.34, impact: 'soft' },
  mud: { grip: 0.78, pace: 0.86, friction: 0.4, impact: 'soft' },
  sand: { grip: 0.84, pace: 0.9, friction: 0.4, impact: 'sand' },
  wetsand: { grip: 0.92, pace: 0.96, friction: 0.36, impact: 'sand' },
  snow: { grip: 0.76, pace: 0.95, friction: 0.18, impact: 'snow' },
  ice: { grip: 0.34, pace: 1, friction: 0.04, impact: 'snow' },
  water: { grip: 0.82, pace: 0.9, friction: 0.3, impact: 'soft' }
}
