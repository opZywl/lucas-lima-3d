import { clamp } from './springs.ts'

export interface Numbers {
  radius: number
  base: number
  track: number
}

export interface Fit {
  radius: number
  size: number
  lift: number
  gear: number
  wide: number
  long: number
}

export const HOME = { radius: 0.54, base: 2.6, track: 1.64 }
export const BUMP = 0.1

export const fitTo = ({ radius, base, track }: Numbers): Fit => {
  const shown = clamp(radius, HOME.radius, 0.58)
  return { radius: shown, size: shown / HOME.radius, lift: shown - radius, gear: radius / shown, wide: clamp(track / HOME.track, 0.8, 1.3), long: clamp(base / HOME.base, 0.8, 1.35) }
}

export const seat = (rise: number, fit: Fit, out: { y: number; press: number }) => {
  const over = rise - fit.radius
  if (over <= 0) {
    out.y = rise
    out.press = 0
    return out
  }
  const kept = BUMP * (1 - Math.exp(-over / BUMP))
  out.y = fit.radius + kept
  out.press = clamp((over - kept) / fit.radius, 0, 0.3)
  return out
}
