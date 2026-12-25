export const mash = (a: number, b = 0) => {
  const value = Math.sin(a * 127.1 + b * 311.7 + 0.37) * 43758.5453
  return value - Math.floor(value)
}

export const mashText = (text: string) => {
  let code = 2166136261
  for (let i = 0; i < text.length; i++) code = Math.imul(code ^ text.charCodeAt(i), 16777619)
  return (code >>> 0) / 4294967296
}

export const wander = (t: number, seed: number) =>
  (Math.sin(t + seed * 40.1) + Math.sin(t * 1.618 + seed * 91.7) * 0.62 + Math.sin(t * 2.414 + seed * 17.3) * 0.38) / 2

export const ramp = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

export const clamp = (value: number, low: number, high: number) => (value < low ? low : value > high ? high : value)

export const num = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback)

export const words = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback)
