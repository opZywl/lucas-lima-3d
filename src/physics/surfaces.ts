import type { ImpactKind, Surface } from '../types.ts'

export interface SurfaceFeel {
  grip: number
  roll: number
  bump: number
  wave: number
  slip: number
  angle: number
  tail: number
  friction: number
  impact: ImpactKind
}

export const SURFACES: Record<Surface, SurfaceFeel> = {
  asphalt: { grip: 1.16, roll: 0.013, bump: 0.0015, wave: 2.4, slip: 0.11, angle: 0.15, tail: 0.84, friction: 0.8, impact: 'stone' },
  stone: { grip: 1.08, roll: 0.016, bump: 0.0035, wave: 1.1, slip: 0.12, angle: 0.155, tail: 0.85, friction: 0.75, impact: 'stone' },
  wood: { grip: 0.95, roll: 0.016, bump: 0.003, wave: 0.9, slip: 0.12, angle: 0.16, tail: 0.86, friction: 0.6, impact: 'wood' },
  metal: { grip: 0.82, roll: 0.013, bump: 0.001, wave: 1.5, slip: 0.12, angle: 0.155, tail: 0.82, friction: 0.45, impact: 'metal' },
  grass: { grip: 0.8, roll: 0.045, bump: 0.012, wave: 2.6, slip: 0.18, angle: 0.21, tail: 0.9, friction: 0.7, impact: 'soft' },
  dirt: { grip: 0.92, roll: 0.03, bump: 0.011, wave: 2.3, slip: 0.18, angle: 0.21, tail: 0.92, friction: 0.75, impact: 'soft' },
  mud: { grip: 0.6, roll: 0.105, bump: 0.014, wave: 2.2, slip: 0.28, angle: 0.29, tail: 0.95, friction: 0.55, impact: 'soft' },
  sand: { grip: 0.74, roll: 0.085, bump: 0.012, wave: 3, slip: 0.27, angle: 0.28, tail: 0.97, friction: 0.65, impact: 'sand' },
  wetsand: { grip: 0.87, roll: 0.04, bump: 0.006, wave: 3.2, slip: 0.19, angle: 0.22, tail: 0.93, friction: 0.65, impact: 'sand' },
  snow: { grip: 0.57, roll: 0.045, bump: 0.008, wave: 2.8, slip: 0.21, angle: 0.24, tail: 0.92, friction: 0.35, impact: 'snow' },
  ice: { grip: 0.24, roll: 0.011, bump: 0.001, wave: 3, slip: 0.13, angle: 0.16, tail: 0.84, friction: 0.04, impact: 'snow' },
  water: { grip: 0.55, roll: 0.07, bump: 0.006, wave: 3, slip: 0.22, angle: 0.25, tail: 0.93, friction: 0.5, impact: 'soft' }
}

const TAU = Math.PI * 2

export const ripple = (x: number, z: number, wave: number) => {
  const k = TAU / wave
  return (Math.sin(x * k + Math.sin(z * k * 0.37) * 1.7) + Math.sin(z * k * 1.13 + 1.9 + Math.sin(x * k * 0.41) * 1.5) + Math.sin((x + z) * k * 0.61 + 4.2)) / 3
}
