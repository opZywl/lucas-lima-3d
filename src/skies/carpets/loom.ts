import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three/webgpu'
import { tone } from '../../people/draw/tone.ts'

export type Weave = 'stars' | 'moons' | 'zigzag' | 'braces' | 'comets' | 'paws' | 'taxi'

type Thread = readonly [hex: string, glow?: number]

interface Cloth {
  across: number
  along: number
  wide: number
  long: number
  thick: number
  threads: Record<string, Thread>
  draw(board: Board): void
}

const ART = {
  star: ['.....#.....', '....###....', '.#..###..#.', '..#######..', '..#######..', '###########', '..#######..', '..#######..', '.#..###..#.', '....###....', '.....#.....'],
  spark: ['..#..', '..#..', '#####', '..#..', '..#..'],
  moon: ['...####..', '.####....', '.###.....', '####.....', '###......', '###......', '###......', '####.....', '.###.....', '.####....', '...####..'],
  open: ['....###', '...###.', '...##..', '...##..', '...##..', '..###..', '###....', '..###..', '...##..', '...##..', '...##..', '...###.', '....###'],
  dot: ['##', '##'],
  paw: ['..#...#..', '.###.###.', '.###.###.', '#.......#', '##.###.##', '##.###.##', '..#####..', '..#####..', '...###...'],
  comet: ['.....###.', '....#####', '...######', '.#.######', '...#####.', '#.#..##..', '.#..#....', '...#.....', '#........'],
  chevron: ['.......#.......', '......###......', '.....#####.....', '....###.###....', '...###...###...', '..###.....###..', '.###.......###.'],
  brace: ['....####', '...#####', '...###..', '...###..', '...###..', '...###..', '..####..', '####....', '###.....', '####....', '..####..', '...###..', '...###..', '...###..', '...###..', '...#####', '....####'],
  point: ['.##.', '####', '####', '.##.']
}
type Art = keyof typeof ART

class Board {
  readonly across: number
  readonly along: number
  readonly knots: string[]

  constructor(across: number, along: number, base: string) {
    this.across = across
    this.along = along
    this.knots = new Array(across * along).fill(base)
  }

  put(i: number, j: number, thread: string) {
    if (i >= 0 && j >= 0 && i < this.across && j < this.along) this.knots[j * this.across + i] = thread
  }

  each(paint: (i: number, j: number, edge: number, side: number) => string | null) {
    for (let j = 0; j < this.along; j++) for (let i = 0; i < this.across; i++) {
      const side = Math.min(i, this.across - 1 - i)
      const thread = paint(i, j, Math.min(side, j, this.along - 1 - j), side)
      if (thread) this.put(i, j, thread)
    }
  }

  stamp(art: Art, x: number, y: number, thread: string, flipX = false, flipY = false) {
    const rows = ART[art]
    const wide = rows[0].length
    const left = Math.round(x - wide / 2)
    const top = Math.round(y - rows.length / 2)
    rows.forEach((row, j) => [...row].forEach((mark, i) => {
      if (mark === '#') this.put(left + (flipX ? wide - 1 - i : i), top + (flipY ? rows.length - 1 - j : j), thread)
    }))
  }

  twice(art: Art, x: number, y: number, thread: string) {
    this.stamp(art, x, y, thread)
    this.stamp(art, this.across - x, y, thread, true)
  }

  four(art: Art, x: number, y: number, thread: string) {
    this.twice(art, x, y, thread)
    this.stamp(art, x, this.along - y, thread, false, true)
    this.stamp(art, this.across - x, this.along - y, thread, true, true)
  }
}

const SMALL = { across: 26, along: 40, wide: 2.6, long: 4, thick: 0.045 }
const teeth = (n: number, size: number) => Math.abs((n % (size * 2)) - size)

const CLOTHS: Record<Weave, Cloth> = {
  stars: {
    ...SMALL,
    threads: { a: ['#33409c'], b: ['#ffcf5a', 0.5], c: ['#7f6af0'], d: ['#fff0c8', 0.2], e: ['#ff7fa8'], u: ['#26306f'] },
    draw(board) {
      board.each((i, j, edge) => (edge < 1 ? 'b' : edge < 3 ? ((i + j) % 4 < 2 ? 'e' : 'c') : edge < 4 ? 'b' : 'a'))
      board.stamp('star', 13, 20, 'b')
      board.stamp('point', 13, 20, 'e')
      board.stamp('star', 13, 8.5, 'd')
      board.stamp('star', 13, 31.5, 'd')
      board.four('spark', 7, 14, 'b')
      board.four('dot', 6, 6, 'c')
    }
  },
  moons: {
    ...SMALL,
    threads: { a: ['#7a3f9c'], b: ['#ffd98a', 0.4], c: ['#4f2f86'], d: ['#ffe9c8', 0.25], e: ['#3fb0a8'], u: ['#4a2670'] },
    draw(board) {
      board.each((_, j, edge, side) => (edge < 1 ? 'e' : edge < 4 ? (teeth(j + side, 3) < 2 ? 'd' : 'c') : edge < 5 ? 'b' : 'a'))
      board.stamp('moon', 13, 12, 'b')
      board.stamp('moon', 13, 28, 'b', true)
      board.four('dot', 8, 20, 'e')
      board.stamp('spark', 16.5, 12, 'd')
      board.stamp('spark', 9.5, 28, 'd')
    }
  },
  zigzag: {
    ...SMALL,
    threads: { a: ['#1f8a94'], b: ['#ffb63e', 0.3], c: ['#ff6d5a'], d: ['#fff0c8', 0.15], e: ['#14606e'], u: ['#14505e'] },
    draw(board) {
      const bands = ['a', 'b', 'c', 'd', 'a', 'e', 'b', 'c']
      board.each((i, j, edge, side) => (edge < 1 ? 'd' : side < 3 ? (j % 4 < 2 ? 'b' : 'e') : side < 4 ? 'd' : bands[Math.floor((j + teeth(i, 4)) / 3) % bands.length]))
    }
  },
  braces: {
    ...SMALL,
    threads: { a: ['#5a3fc8'], b: ['#9dffe0', 0.6], c: ['#3a2a92'], d: ['#fff6ea', 0.3], e: ['#ff9ad0'], u: ['#2f2478'] },
    draw(board) {
      board.each((i, j, edge) => (edge < 1 ? 'b' : edge < 3 ? 'c' : edge < 4 ? ((i + j) % 3 ? 'e' : 'd') : 'a'))
      board.stamp('open', 7.5, 20, 'd')
      board.stamp('open', 18.5, 20, 'd', true)
      board.stamp('point', 13, 20, 'b')
      board.twice('spark', 8.5, 9.5, 'e')
      board.twice('spark', 8.5, 30.5, 'e')
      board.stamp('dot', 13, 9, 'b')
      board.stamp('dot', 13, 31, 'b')
      board.twice('dot', 6, 6, 'c')
      board.twice('dot', 6, 34, 'c')
    }
  },
  comets: {
    ...SMALL,
    threads: { a: ['#ff7a6e'], b: ['#fff0c8', 0.35], c: ['#ffb84e'], d: ['#7a3f8c'], e: ['#ffd9a8'], u: ['#b04a5e'] },
    draw(board) {
      board.each((i, j, edge) => (edge < 2 ? ((i >> 1) + (j >> 1)) % 2 ? 'd' : 'b' : edge < 3 ? 'c' : 'a'))
      board.stamp('comet', 15.5, 10, 'b')
      board.stamp('comet', 10.5, 20.5, 'c', true)
      board.stamp('comet', 15.5, 31, 'b')
      board.stamp('spark', 7, 9, 'd')
      board.stamp('spark', 19, 21, 'd')
      board.stamp('spark', 7, 31, 'd')
    }
  },
  paws: {
    ...SMALL,
    threads: { a: ['#f2953e'], b: ['#fff0c8', 0.25], c: ['#d9603e'], d: ['#4f7fe0'], e: ['#ffce6a', 0.2], u: ['#a84e34'] },
    draw(board) {
      board.each((i, j, edge) => (edge < 1 ? 'd' : edge < 3 ? ((i + j) % 6 < 3 ? 'c' : 'e') : edge < 4 ? 'd' : 'a'))
      board.stamp('paw', 9.5, 10, 'b')
      board.stamp('paw', 16.5, 20, 'b')
      board.stamp('paw', 9.5, 30, 'b')
      board.stamp('point', 17.5, 10, 'c')
      board.stamp('point', 8.5, 20, 'c')
      board.stamp('point', 17.5, 30, 'c')
    }
  },
  taxi: {
    across: 40,
    along: 52,
    wide: 6.4,
    long: 8.4,
    thick: 0.075,
    threads: { a: ['#c2327e'], b: ['#ffc24a', 0.55], c: ['#3a2a86'], d: ['#fff3d6', 0.4], e: ['#1f9aa0'], f: ['#8a2468'], u: ['#5a1f5c'] },
    draw(board) {
      board.each((i, j, edge) => (edge < 1 ? 'b' : edge < 5 ? (((i - 1) >> 1) + ((j - 1) >> 1)) % 2 ? 'b' : 'c' : edge < 6 ? 'd' : edge < 7 ? 'c' : 'a'))
      const [x, y] = [20, 26]
      board.each((i, j, edge) => {
        const far = Math.hypot(i + 0.5 - x, j + 0.5 - y)
        return edge < 7 ? null : far < 11.6 ? 'e' : far < 12.6 ? 'b' : null
      })
      board.stamp('brace', 14, y, 'd')
      board.stamp('brace', 26, y, 'd', true)
      board.stamp('point', x, y, 'b')
      board.stamp('chevron', x, 10.5, 'd')
      board.stamp('chevron', x, 41.5, 'f')
      board.four('spark', 11, 11, 'b')
    }
  }
}

class Skein {
  readonly place: number[] = []
  readonly turn: number[] = []
  readonly dye: number[] = []
  readonly tie: number[] = []
  readonly index: number[] = []

  dot(p: readonly number[], n: readonly number[], thread: readonly number[], tie: readonly number[] = [0, 0, 0, 0]) {
    this.place.push(...p)
    this.turn.push(...n)
    this.dye.push(...thread)
    this.tie.push(...tie)
    return this.place.length / 3 - 1
  }

  face(...ids: number[]) {
    for (let i = 2; i < ids.length; i++) this.index.push(ids[0], ids[i - 1], ids[i])
  }

  geometry(reach: number) {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.place), 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.turn), 3))
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.dye), 4))
    geometry.setAttribute('tie', new BufferAttribute(new Float32Array(this.tie), 4))
    geometry.setIndex(this.index)
    geometry.boundingSphere = new Sphere(new Vector3(), reach)
    return geometry
  }
}

const UP = [0, 1, 0]
const DOWN = [0, -1, 0]

export function weave(name: Weave, coarse: boolean) {
  const cloth = CLOTHS[name]
  const { across, along, wide, long, thick } = cloth
  const board = new Board(across, along, 'a')
  cloth.draw(board)
  const dyes = new Map(Object.entries(cloth.threads).map(([key, [hex, glow = 0]]) => [key, [...tone(hex), glow]]))
  const skein = new Skein()
  const step = coarse ? 2 : 1
  const x = (i: number) => (i / across - 0.5) * wide
  const z = (j: number) => (j / along - 0.5) * long
  for (let j = 0; j < along; j += step) for (let i = 0; i < across; i += step) {
    const dye = dyes.get(board.knots[j * across + i])!
    skein.face(...[[i, j], [i, j + step], [i + step, j + step], [i + step, j]].map(([a, b]) => skein.dot([x(a), thick, z(b)], UP, dye)))
  }
  const under = dyes.get('u')!
  const shine = dyes.get(name === 'braces' ? 'e' : name === 'paws' ? 'd' : 'b')!
  const lace = under.map((value, i) => (i < 3 ? value + (shine[i] - value) * (coarse ? 0.3 : 0.55) : 0))
  const cols = coarse ? 6 : 12
  const rows = coarse ? 9 : 18
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const edge = Math.min(i, j, cols - 1 - i, rows - 1 - j)
    const heart = Math.abs(i + 0.5 - cols / 2) / (cols / 2) + Math.abs(j + 0.5 - rows / 2) / (rows / 2)
    const dye = edge === (coarse ? 0 : 1) || (heart > 0.18 && heart < 0.5) ? lace : under
    skein.face(...[[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => skein.dot([(a / cols - 0.5) * wide, -thick, (b / rows - 0.5) * long], DOWN, dye)))
  }
  const gold = shine
  const rim: number[][] = []
  const sides = [cols, rows, cols, rows]
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
  for (let s = 0; s < 4; s++) {
    const [a, b] = [corners[s], corners[(s + 1) % 4]]
    for (let k = 0; k < sides[s]; k++) {
      const t = k / sides[s]
      const out = k ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : [a[0] * 0.7, a[1] * 0.7]
      rim.push([(a[0] + (b[0] - a[0]) * t) * wide * 0.5, (a[1] + (b[1] - a[1]) * t) * long * 0.5, out[0], out[1]])
    }
  }
  const girth = coarse ? 4 : 5
  const fat = thick * 1.55
  const loops = rim.map(([px, pz, ox, oz]) => Array.from({ length: girth }, (_, k) => {
    const a = (k / girth) * Math.PI * 2
    return skein.dot([px + ox * Math.cos(a) * fat, Math.sin(a) * fat, pz + oz * Math.cos(a) * fat], [ox * Math.cos(a), Math.sin(a), oz * Math.cos(a)], gold)
  }))
  loops.forEach((loop, i) => {
    const next = loops[(i + 1) % loops.length]
    for (let k = 0; k < girth; k++) skein.face(loop[k], loop[(k + 1) % girth], next[(k + 1) % girth], next[k])
  })
  const scale = name === 'taxi' ? 2.05 : 1
  const tuft = dyes.get(name === 'taxi' ? 'd' : name === 'zigzag' ? 'c' : name === 'comets' ? 'd' : 'e')!
  const shape: readonly (readonly [number, number, readonly number[]])[] = [[0, 0.03, gold], [0.05, 0.075, gold], [0.11, 0.085, gold], [0.165, 0.05, gold], [0.185, 0.075, tuft], [0.32, 0.105, tuft], [0.47, 0.12, tuft], [0.5, 0.06, tuft], [0.5, 0, tuft]]
  const some = coarse ? shape.filter((_, i) => i === 0 || i === 2 || i === 3 || i === 6 || i === 8) : shape
  const n = coarse ? 5 : 8
  for (const [cx, cz] of corners) {
    const flag = cz < 0 ? 1 : 2
    const rings = some.map(([far, r, dye]) => Array.from({ length: n }, (_, k) => {
      const a = (k / n) * Math.PI * 2
      const ruffle = far > 0.2 && k % 2 ? 0.86 : 1
      return skein.dot([cx * wide * 0.5, 0, cz * long * 0.5], [Math.cos(a), far > 0.48 ? 0.8 : -0.1, Math.sin(a)], dye, [Math.cos(a) * r * scale * ruffle, far * scale, Math.sin(a) * r * scale * ruffle, flag])
    }))
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < n; k++) skein.face(rings[i - 1][k], rings[i][k], rings[i][(k + 1) % n], rings[i - 1][(k + 1) % n])
  }
  return skein.geometry(Math.hypot(wide, long) * 0.62)
}

export const sizeOf = (name: Weave) => ({ wide: CLOTHS[name].wide, long: CLOTHS[name].long, thick: CLOTHS[name].thick })
