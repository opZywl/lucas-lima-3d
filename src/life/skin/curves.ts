export const TAU = Math.PI * 2

export const wave = (phase: number, cycles = 1, shift = 0) => Math.sin((phase * cycles + shift) * TAU)

export const bump = (phase: number, at: number, width: number) => {
  const d = Math.abs(((phase - at + 1.5) % 1) - 0.5) / width
  return d < 1 ? (1 - d * d) ** 2 : 0
}

export const ease = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

export const hold = (x: number, a: number, b: number, c: number, d: number) => ease(a, b, x) * (1 - ease(c, d, x))

export const track = (x: number, keys: readonly (readonly [number, number])[]) => {
  let i = 0
  while (i < keys.length - 2 && keys[i + 1][0] < x) i++
  const [from, a] = keys[i]
  const [to, b] = keys[i + 1]
  return a + (b - a) * ease(from, to, x)
}
