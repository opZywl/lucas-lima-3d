export type SignId = 'float' | 'clone' | 'hue' | 'jump' | 'feather' | 'turbo' | 'storm'
export type FigureId = 'circle' | 'eight' | 'braces'
export type Stroke = [number, number][]

export const STEPS = 112

const TAU = Math.PI * 2

const arc = (x: number, y: number, rx: number, ry: number, from: number, to: number, count = 30): Stroke =>
  Array.from({ length: count + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / count
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]
  })

const swirl = (x: number, y: number, r0: number, r1: number, from: number, to: number, count = 40): Stroke =>
  Array.from({ length: count + 1 }, (_, i) => {
    const k = i / count
    const a = from + (to - from) * k
    const r = r0 + (r1 - r0) * k
    return [x + Math.cos(a) * r, y + Math.sin(a) * r]
  })

const bend = (points: Stroke, per = 10): Stroke => {
  const out: Stroke = []
  const at = (i: number) => points[Math.min(Math.max(i, 0), points.length - 1)]
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    for (let n = 0; n < per; n++) {
      const t = n / per
      const mix = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)
      out.push([mix(0), mix(1)])
    }
  }
  out.push(at(points.length - 1))
  return out
}

const STROKES: Record<SignId, Stroke> = {
  float: [...swirl(0, -0.62, 0.34, 0.12, -Math.PI * 0.9, Math.PI * 0.5), [0, 0.95], [-0.46, 0.44], [0, 0.95], [0.46, 0.44]],
  clone: [...arc(-0.38, 0, 0.56, 0.62, 0, TAU, 40), ...arc(0.38, 0, 0.56, 0.62, Math.PI, Math.PI * 3, 40)],
  hue: arc(0, 0, 0.86, 0.86, Math.PI * 0.5, -Math.PI * 1.62, 70),
  jump: [...arc(-0.8, -0.62, 0.2, 0.42, Math.PI, 0, 20), ...arc(-0.32, -0.62, 0.28, 0.9, Math.PI, 0, 24), ...arc(0.38, -0.62, 0.42, 1.52, Math.PI, 0, 34)],
  feather: bend([[-0.72, -0.9], [-0.42, -0.42], [-0.62, 0.16], [-0.12, 0.72], [0.74, 0.92], [0.7, 0.2], [0.26, -0.3], [-0.3, -0.3], [0.1, 0.24], [0.58, 0.72]]),
  turbo: [[-0.86, 0.66], [-0.14, 0], [-0.86, -0.66], [-0.08, -0.66], [0.72, 0], [-0.08, 0.66]],
  storm: [...swirl(0, 0, 0.94, 0.28, Math.PI * 0.5, Math.PI * 3.1, 60), [0.22, 0.46], [-0.16, 0.02], [0.14, 0.02], [-0.2, -0.6]]
}

const brace = (side: 1 | -1): Stroke => bend([[-0.36, -1], [-0.7, -0.92], [-0.8, -0.62], [-0.82, -0.26], [-1.1, 0], [-0.82, 0.26], [-0.8, 0.62], [-0.7, 0.92], [-0.36, 1]]).map(([x, y]) => [x * side, y * side])

export const FIGURES: Record<FigureId, readonly Stroke[]> = {
  circle: [arc(0, 0, 1, 1, -Math.PI / 2, Math.PI * 1.5, 60)],
  eight: [[...arc(0, -0.7, 0.7, 0.7, -Math.PI / 2, Math.PI / 2, 30), ...arc(0, 0.7, 0.7, 0.7, -Math.PI / 2, -Math.PI * 2.5, 60), ...arc(0, -0.7, 0.7, 0.7, Math.PI / 2, Math.PI * 1.5, 30)]],
  braces: [brace(1), brace(-1), arc(0, 0, 0.15, 0.15, -Math.PI / 2, Math.PI * 1.5, 12)]
}

export const lengthOf = (points: Stroke) => points.reduce((sum, [x, y], i) => (i ? sum + Math.hypot(x - points[i - 1][0], y - points[i - 1][1]) : 0), 0)

export const even = (points: Stroke, count: number): Stroke => {
  const long = [0]
  for (let i = 1; i < points.length; i++) long.push(long[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
  const total = long[long.length - 1]
  let k = 1
  return Array.from({ length: count }, (_, n) => {
    const s = (total * n) / (count - 1)
    while (k < points.length - 1 && long[k] < s) k++
    const t = (s - long[k - 1]) / (long[k] - long[k - 1] || 1)
    return [points[k - 1][0] + (points[k][0] - points[k - 1][0]) * t, points[k - 1][1] + (points[k][1] - points[k - 1][1]) * t]
  })
}

export const SIGNS = Object.keys(STROKES) as SignId[]

export const signOf = (id: SignId) => even(STROKES[id], STEPS)

export const atlas = () => {
  const data = new Float32Array(SIGNS.length * STEPS * 4)
  SIGNS.forEach((id, row) => {
    const points = signOf(id)
    points.forEach(([x, y], i) => {
      const [ax, ay] = points[Math.max(0, i - 1)]
      const [bx, by] = points[Math.min(STEPS - 1, i + 1)]
      const long = Math.hypot(bx - ax, by - ay) || 1
      data.set([x, y, (bx - ax) / long, (by - ay) / long], (row * STEPS + i) * 4)
    })
  })
  return data
}
