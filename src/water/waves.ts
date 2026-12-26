export interface Swell {
  x: number
  z: number
  length: number
  height: number
  sharp: number
  phase: number
}

const swell = (heading: number, length: number, height: number, sharp: number, phase: number): Swell => ({ x: Math.sin(heading), z: -Math.cos(heading), length, height, sharp, phase })

export const SWELLS: Swell[] = [
  swell(0.22, 58, 0.62, 0.8, 0),
  swell(-0.38, 37, 0.36, 0.85, 1.7),
  swell(0.74, 23, 0.21, 0.9, 4.1),
  swell(-0.92, 14.5, 0.115, 0.95, 2.6),
  swell(0.12, 9.2, 0.062, 1, 5.3)
]

export const GRAVITY = 9.81
export const SURF_LENGTH = 25
export const SURF_PERIOD = 7.4
export const SURF_RISE = 0.82
export const SWASH = 0.085

export function waveHeight(x: number, z: number, time: number, calm: number) {
  let sum = 0
  for (const wave of SWELLS) {
    const k = (Math.PI * 2) / wave.length
    sum += wave.height * Math.sin(k * (wave.x * x + wave.z * z) - Math.sqrt(GRAVITY * k) * time + wave.phase)
  }
  return sum * calm
}

export const calmness = (depth: number) => {
  const t = Math.min(1, Math.max(0, (depth - 0.4) / 8.6))
  return 0.08 + 0.92 * t * t * (3 - 2 * t)
}
