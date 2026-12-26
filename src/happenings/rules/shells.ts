export type Shape3 = readonly (readonly [number, number, number])[]
export type ShellName = 'globe' | 'ring' | 'double' | 'star' | 'heart' | 'braces' | 'smile' | 'willow'

const TAU = Math.PI * 2

const globe = (count: number, size = 1): [number, number, number][] =>
  Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count
    const r = Math.sqrt(1 - y * y)
    const a = i * Math.PI * (3 - Math.sqrt(5))
    return [Math.cos(a) * r * size, y * size, Math.sin(a) * r * size]
  })

const ring = (count: number, size = 1): [number, number, number][] => Array.from({ length: count }, (_, i) => [Math.cos((i / count) * TAU) * size, Math.sin((i / count) * TAU) * size, 0])

const along = (corners: readonly (readonly [number, number])[], count: number, closed: boolean): [number, number, number][] => {
  const line = closed ? [...corners, corners[0]] : corners
  const marks = [0]
  for (let i = 1; i < line.length; i++) marks.push(marks[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))
  const long = marks[marks.length - 1]
  return Array.from({ length: count }, (_, i) => {
    const goal = (i / (closed ? count : Math.max(1, count - 1))) * long
    let n = 1
    while (n < marks.length - 1 && marks[n] < goal) n++
    const k = (goal - marks[n - 1]) / (marks[n] - marks[n - 1] || 1)
    return [line[n - 1][0] + (line[n][0] - line[n - 1][0]) * k, line[n - 1][1] + (line[n][1] - line[n - 1][1]) * k, 0]
  })
}

const star = (count: number) =>
  along(
    Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * TAU + Math.PI / 2
      const r = i % 2 ? 0.46 : 1
      return [Math.cos(a) * r, Math.sin(a) * r] as const
    }),
    count,
    true
  )

const heart = (count: number) =>
  along(
    Array.from({ length: 40 }, (_, i) => {
      const t = (i / 40) * TAU
      return [Math.sin(t) ** 3 * 0.95, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16.5 + 0.08] as const
    }),
    count,
    true
  )

const BRACE = [[-0.5, 0.95], [-0.78, 0.86], [-0.84, 0.6], [-0.84, 0.26], [-1.1, 0], [-0.84, -0.26], [-0.84, -0.6], [-0.78, -0.86], [-0.5, -0.95]] as const

const braces = (count: number): [number, number, number][] => {
  const each = Math.floor((count - 6) / 2)
  const left = along(BRACE, each, false)
  return [...left, ...left.map(([x, y, z]): [number, number, number] => [-x, y, z]), ...ring(count - each * 2, 0.13).map(([x, y, z]): [number, number, number] => [x, y - 0.42, z])]
}

const smile = (count: number): [number, number, number][] => {
  const face = Math.floor(count * 0.56)
  const mouth = Math.floor(count * 0.26)
  const eye = Math.floor((count - face - mouth) / 2)
  const eyes = (side: number, many: number) => ring(many, 0.13).map(([x, y, z]): [number, number, number] => [x + side * 0.36, y + 0.3, z])
  return [...ring(face), ...Array.from({ length: mouth }, (_, i): [number, number, number] => {
    const a = Math.PI * (1.15 + (0.7 * i) / Math.max(1, mouth - 1))
    return [Math.cos(a) * 0.58, Math.sin(a) * 0.58 + 0.02, 0]
  }), ...eyes(-1, eye), ...eyes(1, count - face - mouth - eye)]
}

const MAKE: Record<ShellName, (count: number) => [number, number, number][]> = {
  globe,
  ring: (count) => ring(count),
  double: (count) => [...ring(Math.ceil(count * 0.62)), ...ring(count - Math.ceil(count * 0.62), 0.52)],
  star,
  heart,
  braces,
  smile,
  willow: (count) => globe(count).map(([x, y, z]) => [x * 0.75, Math.abs(y) * 0.7 + 0.25, z * 0.75])
}

export const FACING: ReadonlySet<ShellName> = new Set<ShellName>(['ring', 'double', 'star', 'heart', 'braces', 'smile'])
export const SHELLS = Object.keys(MAKE) as ShellName[]

const made = new Map<string, Shape3>()

export function shell(name: ShellName, count: number): Shape3 {
  const key = `${name} ${count}`
  let shape = made.get(key)
  if (!shape) made.set(key, (shape = MAKE[name](count)))
  return shape
}

const SCORE: readonly (readonly ShellName[])[] = [['globe'], [], ['ring'], [], ['star'], [], ['willow'], ['globe'], ['heart'], [], ['double'], [], ['braces'], [], ['globe', 'willow'], []]

export class Score {
  #time = 0
  #index = -1
  readonly beat: number

  constructor(beat = 0.52) {
    this.beat = beat
  }

  step(dt: number): readonly ShellName[] | null {
    this.#time += dt
    const index = Math.floor(this.#time / this.beat)
    if (index === this.#index) return null
    this.#index = index
    return SCORE[index % SCORE.length]
  }
}

export const volley = (hit: number): ShellName[] => {
  const heads: ShellName[] = ['heart', 'star', 'braces', 'double', 'smile', 'heart']
  return [heads[(hit - 1) % heads.length], 'globe', hit % 2 ? 'willow' : 'ring']
}
