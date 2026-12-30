const RISE = 0.24
const FALL = 0.44

const swell = (u: number) => u * u * u - (u * u * u * u) / 2

export const airtime = (length: number) => Math.min(9.4, Math.max(7, 4.5 + length / 74))

export const travelled = (share: number, rise = RISE, fall = FALL) => {
  const t = Math.min(1, Math.max(0, share))
  const whole = 1 - (rise + fall) / 2
  if (t < rise) return (rise * swell(t / rise)) / whole
  if (t < 1 - fall) return (rise / 2 + t - rise) / whole
  return 1 - (fall * swell((1 - t) / fall)) / whole
}
