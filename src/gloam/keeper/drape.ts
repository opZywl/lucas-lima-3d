import { TAU, clamp, lerp } from '../../wings/math.ts'
import type { Bones } from '../skin/bones.ts'
import type { Person } from './person.ts'

export const COLS = 17
export const ROWS = 8
export const NECK = 0.77
export const LONG = 1
export const FAN = (100 / 180) * Math.PI
const COUNT = COLS * ROWS
const TURNS = 4
const HELD = 3
const BODIES = 9
const STEP = 1 / 60

const at3 = (u: number, v: number) => (v * COLS + u) * 3

interface Links {
  a: Uint16Array
  b: Uint16Array
  long: Float32Array
  slack: Float32Array
}

function weave(): Links {
  const rows: [number, number, number, number][] = []
  const spot = (u: number, v: number) => {
    const r = NECK + (LONG * v) / (ROWS - 1)
    const a = (u / (COLS - 1) - 0.5) * FAN
    return [Math.sin(a) * r, Math.cos(a) * r]
  }
  const tie = (u: number, v: number, p: number, q: number, slack: number) => {
    if (p < 0 || q < 0 || p >= COLS || q >= ROWS) return
    const [ax, ay] = spot(u, v)
    const [bx, by] = spot(p, q)
    rows.push([v * COLS + u, q * COLS + p, Math.hypot(ax - bx, ay - by), slack])
  }
  for (let v = 0; v < ROWS; v++)
    for (let u = 0; u < COLS; u++) {
      tie(u, v, u + 1, v, 0.12)
      tie(u, v, u, v + 1, 0.35)
      tie(u, v, u + 1, v + 1, 0.04)
      tie(u, v, u - 1, v + 1, 0.04)
      tie(u, v, u, v + 2, 0.12)
      tie(u, v, u + 2, v, 0.03)
    }
  return { a: Uint16Array.from(rows.map((r) => r[0])), b: Uint16Array.from(rows.map((r) => r[1])), long: Float32Array.from(rows.map((r) => r[2])), slack: Float32Array.from(rows.map((r) => r[3])) }
}

const LINKS = weave()

export class Drape {
  readonly at = new Float32Array(COUNT * 3)
  readonly mid = { x: 0, y: 0, z: 0 }
  readonly #old = new Float32Array(COUNT * 3)
  readonly #goal = new Float32Array(COUNT * 3)
  readonly #solid = new Float32Array(BODIES * 8)
  readonly #v = new Float32Array(3)
  readonly #hand = new Float32Array(6)
  shut = 1
  spread = 0
  loose = 0
  whirl = 0
  flare = 0
  lift = 0
  free = false
  #fresh = true
  #time = 0
  #x = 0
  #z = 0
  #count = 0
  readonly #hips: number
  readonly #limbs: readonly (readonly [from: number, to: number])[]

  constructor(bones: Bones) {
    this.#hips = bones.at('hips')
    this.#limbs = ['R', 'L'].map((tag) => [bones.at(`thigh${tag}`), bones.at(`shin${tag}`)] as const)
  }

  lay() {
    this.#fresh = true
    this.free = false
  }

  toss(person: Person, x: number, y: number, z: number) {
    this.step(STEP, person)
    const { at } = this
    const old = this.#old
    for (let row = 0; row < ROWS; row++)
      for (let u = 0; u < COLS; u++) {
        const o = at3(u, row)
        const share = 1 - (0.4 * row) / (ROWS - 1)
        const side = (u / (COLS - 1) - 0.5) * 1.6
        old[o] = at[o] - (x * share + side) * STEP
        old[o + 1] = at[o + 1] - y * share * STEP
        old[o + 2] = at[o + 2] - (z * share + side * 0.5) * STEP
      }
    this.free = true
    this.#middle()
  }

  #aim(person: Person) {
    const { bones, bow } = person
    const goal = this.#goal
    const v = this.#v
    const { shut, spread } = this
    const chest = person.torso
    const c = Math.cos(person.yaw)
    const s = Math.sin(person.yaw)
    const hips = this.#hips * 3
    const ox = bones.p[hips]
    const oz = bones.p[hips + 2]
    const down = bones.p[hips + 1] - 0.66
    for (let row = 0; row < ROWS; row++) {
      const t = row / (ROWS - 1)
      const gap = lerp(lerp(0.95 - 0.15 * t, 1.2, spread), -0.16 - 0.06 * t, shut)
      const first = row ? gap : lerp(gap, 0.2, shut)
      const rx = lerp(0.258, lerp(0.42, 0.37, shut), t ** 0.75)
      const rz = lerp(0.206, lerp(0.36, 0.35, shut), t ** 0.75)
      const fold = lerp(0.085, 0.06, shut) * Math.min(1, t * 1.6)
      for (let u = 0; u < COLS; u++) {
        const a = first + ((TAU - 2 * first) * u) / (COLS - 1)
        const ridge = (u % 2 ? -1 : 1) * fold + (u < 2 ? 0.024 : u > COLS - 3 ? -0.012 : 0) * shut * Math.min(1, row)
        const px = Math.sin(a) * (rx + ridge)
        const pz = -Math.cos(a) * (rz + ridge) + 0.016
        const o = at3(u, row)
        let x = px + ox
        let y = lerp(1.078, 0.1, t) + down * 0.6
        let z = pz + oz
        if (!row) {
          bones.carry(chest, px, 1.078, pz, v)
          x = v[0]
          y = v[1]
          z = v[2]
        } else if (bow > 0.02 && t < 0.5) z -= bow * 0.3 * (1 - t * 2)
        goal[o] = person.x + x * c + z * s
        goal[o + 1] = person.y + y
        goal[o + 2] = person.z - x * s + z * c
      }
    }
  }

  #put(person: Person, ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number) {
    const solid = this.#solid
    const c = Math.cos(person.yaw)
    const s = Math.sin(person.yaw)
    const o = this.#count++ * 8
    solid[o] = person.x + ax * c + az * s
    solid[o + 1] = person.y + ay
    solid[o + 2] = person.z - ax * s + az * c
    solid[o + 3] = person.x + bx * c + bz * s
    solid[o + 4] = person.y + by
    solid[o + 5] = person.z - bx * s + bz * c
    solid[o + 6] = r
  }

  #bone(person: Person, a: number, b: number, r: number) {
    const { p } = person.bones
    this.#put(person, p[a * 3], p[a * 3 + 1], p[a * 3 + 2], p[b * 3], p[b * 3 + 1], p[b * 3 + 2], r)
  }

  #bodies(person: Person) {
    const { p } = person.bones
    const { arms } = person
    const limbs = this.#limbs
    const hips = this.#hips * 3
    const chest = person.torso * 3
    this.#count = 0
    for (let side = -1; side < 2; side += 2) this.#put(person, p[hips] + side * 0.05, p[hips + 1], p[hips + 2], p[chest] + side * 0.06, p[chest + 1] + 0.06, p[chest + 2], 0.165)
    for (let i = 0; i < 2; i++) {
      this.#bone(person, arms[i].a, arms[i].b, 0.085)
      this.#bone(person, arms[i].b, arms[i].c, 0.075)
      this.#bone(person, limbs[i][0], limbs[i][1], 0.12)
    }
    this.#put(person, p[hips], 0.16, p[hips + 2], p[hips], 0.5, p[hips + 2], 0.17)
    return this.#count
  }

  #wrists(person: Person) {
    const hands = this.#hand
    const { p } = person.bones
    const { arms } = person
    const c = Math.cos(person.yaw)
    const s = Math.sin(person.yaw)
    for (let i = 0; i < 2; i++) {
      const wrist = arms[i].c * 3
      const x = p[wrist] + arms[i].side * 0.05
      const z = p[wrist + 2] + 0.05
      hands[i * 3] = person.x + x * c + z * s
      hands[i * 3 + 1] = person.y + p[wrist + 1] + 0.05
      hands[i * 3 + 2] = person.z - x * s + z * c
    }
  }

  step(dt: number, person: Person) {
    if (dt <= 0) return
    if (this.free) return this.#fly(dt, person)
    this.#aim(person)
    const { at } = this
    const old = this.#old
    const goal = this.#goal
    if (this.#fresh || Math.hypot(person.x - this.#x, person.z - this.#z) > 1.2) {
      at.set(goal)
      old.set(goal)
      this.#x = person.x
      this.#z = person.z
      this.#fresh = false
    }
    const mx = person.x - this.#x
    const mz = person.z - this.#z
    this.#x = person.x
    this.#z = person.z
    const count = this.#bodies(person)
    this.#wrists(person)
    const turns = dt > 0.024 ? 2 : 1
    const h = Math.min(dt, 0.05) / turns
    for (let k = 0; k < turns; k++) this.#turn(h, person, count, (mx / turns) * 0.35, (mz / turns) * 0.35)
  }

  #fly(dt: number, person: Person) {
    const { at } = this
    const old = this.#old
    const { floor } = person
    const turns = dt > 0.024 ? 2 : 1
    const h = Math.min(dt, 0.05) / turns
    for (let k = 0; k < turns; k++) {
      this.#time += h
      const keep = 0.975 ** (h / STEP)
      const fall = 6.2 * h * h
      for (let i = 0; i < COUNT; i++) {
        const o = i * 3
        const wave = Math.sin(this.#time * 7 + i * 0.7) * 2.2 * h * h
        const x = at[o]
        const y = at[o + 1]
        const z = at[o + 2]
        at[o] = x + (x - old[o]) * keep + wave
        at[o + 1] = y + (y - old[o + 1]) * keep - fall
        at[o + 2] = z + (z - old[o + 2]) * keep - wave
        old[o] = x
        old[o + 1] = y
        old[o + 2] = z
      }
      for (let n = 0; n < TURNS; n++) this.#tie()
      for (let i = 0; i < COUNT; i++) {
        const o = i * 3
        const low = floor(at[o], at[o + 2]) + 0.05
        if (at[o + 1] >= low) continue
        at[o + 1] = low
        old[o] = at[o]
        old[o + 2] = at[o + 2]
      }
    }
    this.#middle()
  }

  #middle() {
    const { at, mid } = this
    mid.x = mid.y = mid.z = 0
    for (let o = 0; o < COUNT * 3; o += 3) {
      mid.x += at[o] / COUNT
      mid.y += at[o + 1] / COUNT
      mid.z += at[o + 2] / COUNT
    }
  }

  #turn(h: number, person: Person, count: number, mx: number, mz: number) {
    const { at, shut, spread, loose, whirl, flare, lift } = this
    const old = this.#old
    const goal = this.#goal
    const hands = this.#hand
    const pace = h / STEP
    this.#time += h
    const time = this.#time
    const keep = 0.965 ** pace
    const fall = 6.5 * h * h
    const spin = whirl * h
    const c = Math.cos(spin)
    const s = Math.sin(spin)
    for (let row = 1; row < ROWS; row++) {
      const t = row / (ROWS - 1)
      const hold = (1 - loose) * lerp(lerp(0.3, 0.12, shut), lerp(0.035, 0.05, shut), t)
      for (let u = 0; u < COLS; u++) {
        const o = at3(u, row)
        const edge = Math.min(u, COLS - 1 - u)
        const free = 1 - spread * clamp(1.25 - edge / 5, 0, 1)
        const pull = 1 - (1 - hold * free) ** pace
        const x = at[o]
        const y = at[o + 1]
        const z = at[o + 2]
        let vx = clamp((x - old[o]) * keep, -0.3, 0.3)
        let vy = clamp((y - old[o + 1]) * keep, -0.3, 0.3)
        let vz = clamp((z - old[o + 2]) * keep, -0.3, 0.3)
        old[o] = x
        old[o + 1] = y
        old[o + 2] = z
        const dx = x - person.x
        const dz = z - person.z
        if (spin) {
          vx += (dx * c + dz * s - dx) * 0.16 * t
          vz += (dz * c - dx * s - dz) * 0.16 * t
        }
        if (flare) {
          const far = Math.hypot(dx, dz) || 1
          vx += (dx / far) * flare * t * h * h
          vz += (dz / far) * flare * t * h * h
          vy += flare * 0.55 * t * h * h
        }
        const wind = Math.sin(time * 1.7 + u * 0.8 + row * 0.4) * Math.sin(time * 0.63 + u * 0.31) * 1.1 * t * h * h
        vx += wind + mx * t
        vz += wind * 0.6 + mz * t
        vy += lift * t * h * h - fall
        at[o] = x + vx + (goal[o] - x) * pull
        at[o + 1] = y + vy + (goal[o + 1] - y) * pull
        at[o + 2] = z + vz + (goal[o + 2] - z) * pull
      }
    }
    for (let k = 0; k < TURNS; k++) {
      this.#pin(hands, spread)
      this.#tie()
    }
    this.#pin(hands, spread)
    this.#clash(count, person)
  }

  #pin(hands: Float32Array, spread: number) {
    const { at } = this
    const goal = this.#goal
    for (let o = 0; o < COLS * 3; o++) at[o] = goal[o]
    if (spread < 0.02) return
    for (let i = 0; i < 2; i++) {
      const o = at3(i ? COLS - 1 : 0, HELD)
      for (let k = 0; k < 3; k++) at[o + k] = lerp(at[o + k], hands[i * 3 + k], spread)
    }
  }

  #tie() {
    const { at, free } = this
    const { a, b, long, slack } = LINKS
    for (let i = 0; i < a.length; i++) {
      const p = a[i] * 3
      const q = b[i] * 3
      const dx = at[q] - at[p]
      const dy = at[q + 1] - at[p + 1]
      const dz = at[q + 2] - at[p + 2]
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6
      const lack = (d - long[i]) / d
      const give = lack * (lack > 0 ? 0.48 : slack[i] * 0.5)
      const own = free ? 1 : a[i] < COLS ? 0 : b[i] < COLS ? 2 : 1
      const other = free ? 1 : b[i] < COLS ? 0 : a[i] < COLS ? 2 : 1
      at[p] += dx * give * own
      at[p + 1] += dy * give * own
      at[p + 2] += dz * give * own
      at[q] -= dx * give * other
      at[q + 1] -= dy * give * other
      at[q + 2] -= dz * give * other
    }
  }

  #clash(count: number, person: Person) {
    const { at } = this
    const solid = this.#solid
    const { floor } = person
    for (let i = COLS; i < COUNT; i++) {
      const o = i * 3
      for (let n = 0; n < count; n++) {
        const b = n * 8
        const ax = solid[b]
        const ay = solid[b + 1]
        const az = solid[b + 2]
        const ex = solid[b + 3] - ax
        const ey = solid[b + 4] - ay
        const ez = solid[b + 5] - az
        const r = solid[b + 6]
        const dx = at[o] - ax
        const dy = at[o + 1] - ay
        const dz = at[o + 2] - az
        const t = clamp((dx * ex + dy * ey + dz * ez) / (ex * ex + ey * ey + ez * ez || 1), 0, 1)
        const gx = dx - ex * t
        const gy = dy - ey * t
        const gz = dz - ez * t
        const d = Math.sqrt(gx * gx + gy * gy + gz * gz)
        if (d >= r || d < 1e-5) continue
        const out = ((r - d) / d) * 0.8
        at[o] += gx * out
        at[o + 1] += gy * out
        at[o + 2] += gz * out
      }
      if (i < COUNT - COLS * 2 && at[o + 1] > person.y + 0.35) continue
      const low = floor(at[o], at[o + 2]) + 0.05
      if (at[o + 1] < low) at[o + 1] = low
    }
  }

  write(out: Float32Array, x: number, y: number, z: number) {
    const { at } = this
    const wide = COLS + 2
    for (let j = 0; j < ROWS + 2; j++) {
      const v = clamp(j - 1, 0, ROWS - 1)
      const over = j === 0 ? 1 : j === ROWS + 1 ? ROWS - 2 : v
      for (let i = 0; i < wide; i++) {
        const u = clamp(i - 1, 0, COLS - 1)
        const past = i === 0 ? 1 : i === COLS + 1 ? COLS - 2 : u
        const own = at3(u, v)
        const next = at3(past, over)
        const twice = next === own ? 1 : 2
        const o = (j * wide + i) * 4
        for (let k = 0; k < 3; k++) out[o + k] = twice * at[own + k] - (twice - 1) * at[next + k]
        out[o] -= x
        out[o + 1] -= y
        out[o + 2] -= z
        out[o + 3] = 1
      }
    }
  }
}
