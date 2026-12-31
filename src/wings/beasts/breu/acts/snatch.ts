import { FLOOR, inward, outward } from '../../../../lair/plan.ts'
import type { Goat } from '../../../../life/prey/goat.ts'
import type { Prey } from '../../../../life/prey/prey.ts'
import { attitude, bend, clamp, damp, ease, rotate, wrapAngle } from '../../../math.ts'
import { twine } from '../../limb.ts'
import { SIZE } from '../body.ts'
import { M, type Script, type Self } from '../self.ts'
import { PROWL, bed, descend, gaze, stride, visits } from './lair.ts'
import { hold, wash } from './sky.ts'

const HEART = [186, -317] as const
const ROOM = 24
const IDEAL = 95
const RUNS = { from: 2.3, to: 3.25, step: 0.1 }
const STOOP = { tip: 4, glide: 15, drop: 18, pull: 42, level: 8, near: 2.2, flat: 15, rush: 27, lift: 2 }
const LEAD = { long: 58, short: 19 }
const SWAY = 9
const QUICK = 25
const ROOF = 148
const LAG = 0.11
const TICK = 0.05
const HARD = 95
const TIGHT = 60
const WIDE = 5.6 * M
const DEEP = 3 * M
const TIPS = 14 * M
const LOOP = [[-2, 77, 112, 10.5, 8, 18], [28, 95, 162, 20, 6, 1], [30, 110, 104, -17, 2, -8]] as const
const PALM = [0, -1.95 / SIZE, -1.2 / SIZE] as const
const WITHERS = 0.3
const SAG = 0.6
const STRIKE = [2.5, -4.2] as const
const LOW = 0.98 - STRIKE[1]
const CLUTCH = 0.58
const FIST = 1.05
const OPEN = 64
const SWUNG = -1.4
const FLING = { slow: 19, fast: 25, up: 2.5 }
const HELD = 2.2
const DARK = 24
const REACH = 10.5
const PASS = { pace: 18, near: 34, far: 165, turn: 1.95, climb: 9, dip: 2.5, run: [48, 34, 0], wide: [92, 72], on: [16, 40, 64], up: [102, 118, 134], call: 50 }
const GLIDE = 21.5
const BEFORE = 90
const OVER = [13.5, 16, 20, 26] as const
const VEER = [-0.36, -0.18, 0, 0.18, 0.36] as const
const WORTH = 0.3
const SPREAD = 10
const MARGIN = 2
const HANG = 9
const BANK = 17
const HOOVES = 2.8
const BELLY = 5
const SOONER = [0.12, 0.28, 0.5, 0.8] as const
const STAGE = { near: 18, far: 150, most: 20, wide: 0.7, high: 0.43, eye: 2.8, back: 7.4, west: 150 }
const DIVE = [[4.4, 214, 114, -357], [5.3, 204, 80, -346], [6.1, 192, 64, -330]] as const
const BURST = [4, 178, 66, -303] as const
const LEG = ['hips', 'hind1R', 'hind2R', 'hind3R'] as const

const chain = new Float32Array(4)
const link = new Float32Array(4)
const seat = [0, 0, 0]
const palm = [0, 0, 0]
let leg: readonly number[] | null = null

const flock = (me: Self) => ((me.realm.joined as any)?.life?.prey ?? null) as Prey | null

export function talon(me: Self) {
  const { stage } = me.realm
  const { body, spot } = me
  const { puppet } = stage.casts.get('breu')!
  const [hips, ...rest] = (leg ??= Object.values(stage.bones('breu', LEG)))
  for (let k = 0; k < 4; k++) chain[k] = puppet.q[hips * 4 + k]
  for (const bone of rest) {
    twine(chain, 0, puppet.q, bone * 4, link, 0)
    chain.set(link)
  }
  puppet.spot(rest[2], palm)
  rotate(chain, 0, PALM[0], PALM[1], PALM[2], seat, 0)
  attitude(body.flyer.yaw + body.twirl, body.pitch, body.roll, link)
  rotate(link, 0, (palm[0] + seat[0]) * SIZE, (palm[1] + seat[1]) * SIZE, (palm[2] + seat[2]) * SIZE, palm, 0)
  palm[0] += spot[0]
  palm[1] += spot[1] + body.heave + WITHERS - SAG
  palm[2] += spot[2]
  return palm
}

const back = ({ x, y, z, scale }: Goat, out: number[]) => {
  out[0] = x
  out[1] = y + 0.98 * scale
  out[2] = z
  return out
}

class Cargo {
  readonly goat: Goat
  readonly prey: Prey
  held = false
  loose = false
  eaten = false
  lift = 0
  x = 0
  y = 0
  z = 0
  #gap = [0, 0, 0]
  #last: number[] | null = null
  #pace = [0, 0, 0]
  #tick = 0
  #turn = 0
  #vu = 0
  #vv = 0
  #vy = 0
  #size = 1
  #floor: readonly number[] | null = null

  constructor(prey: Prey, goat: Goat) {
    this.prey = prey
    this.goat = goat
  }

  seize(me: Self) {
    if (!this.prey.take(this.goat)) return false
    const at = talon(me)
    back(this.goat, this.#gap)
    for (let i = 0; i < 3; i++) this.#gap[i] -= at[i]
    this.#turn = wrapAngle(this.goat.yaw - me.body.flyer.yaw)
    return (this.held = true)
  }

  bear(me: Self) {
    if (!this.held || this.eaten) return
    const { dt, body } = me
    if (!this.loose) {
      const soft = Math.exp(-13 * dt)
      for (let i = 0; i < 3; i++) this.#gap[i] *= soft
      this.#turn += wrapAngle(HELD - this.#turn) * damp(9, dt)
      body.grip[2] = FIST
      const now = [this.x, this.y, this.z]
      const last = this.#last
      if (last && this.#tick > 0) for (let i = 0; i < 3; i++) this.#pace[i] += ((now[i] - last[i]) / this.#tick - this.#pace[i]) * damp(26, dt)
      this.#last = now
      this.#tick = dt
      return this.cling(me)
    }
    if (this.#size === 1) {
      const [u, v] = inward(this.x, this.z)
      const low = FLOOR + 0.98 * this.goat.scale
      this.#vy -= 19 * dt
      const slide = v > DARK - 12 ? 1 : Math.exp(-6 * dt)
      const drag = this.y > low ? 0 : 6 * dt
      this.#vv = Math.min(0, this.#vv + drag) * slide
      this.#vu += (clamp((3 - u) * 0.8, -3, 3) - this.#vu) * damp(3, dt)
      const [x, z] = outward(u + this.#vu * dt, v + this.#vv * dt)
      this.x = x
      this.z = z
      this.y = Math.max(low, this.y + this.#vy * dt)
      if (this.y === low) this.#vy = this.#vy < -4 ? -this.#vy * 0.3 : 0
      this.#turn += this.#vv * 0.12 * dt
    }
    this.prey.carry(this.goat, this.x, this.y, this.z, this.#turn, this.#size)
  }

  cling(me: Self) {
    if (!this.held || this.loose || this.eaten) return
    const at = talon(me)
    this.x = at[0] + this.#gap[0]
    this.y = at[1] + this.#gap[1]
    this.z = at[2] + this.#gap[2]
    this.prey.carry(this.goat, this.x, this.y, this.z, me.body.flyer.yaw + this.#turn)
  }

  swung({ spot, body: { flyer: { yaw } } }: Self) {
    return (spot[0] - this.x) * Math.sin(yaw) + (spot[2] - this.z) * Math.cos(yaw) > SWUNG
  }

  toss(me: Self) {
    const [px, py, pz] = this.#pace
    const [u, v] = inward(this.x, this.z)
    const [bu, bv] = inward(this.x + px, this.z + pz)
    this.#vu = bu - u + 1
    this.#vv = clamp(bv - v, -FLING.fast, -FLING.slow)
    this.#vy = Math.max(py, 0) + FLING.up
    this.#turn = me.body.flyer.yaw + this.#turn
    this.loose = true
  }

  gulp(me: Self, k: number) {
    const [x, y, z] = (this.#floor ??= [this.x, this.y, this.z])
    const [ax, ay, az] = me.nose
    this.#size = 1 - ease(0.35, 1, k)
    this.x = x + (ax - x) * k
    this.y = y + (ay - y) * k
    this.z = z + (az - z) * k
  }

  finish() {
    if (this.eaten) return
    this.eaten = true
    if (this.held) this.prey.done(this.goat)
  }
}

let load: Cargo | null = null

export const cling = (me: Self) => load?.cling(me)

function* along(inner: Script, each: () => void): Script {
  for (;;) {
    const { done, value } = inner.next()
    each()
    if (done) return value
    yield
  }
}

type Aim = readonly [x: number, y: number, z: number, vx: number, vy: number, vz: number]

const SOON = 0.33

const span = (spot: ArrayLike<number>, velocity: ArrayLike<number>, [x, , z, vx, , vz]: Aim, pace: number) => {
  const half = Math.abs(wrapAngle(Math.atan2(vx, vz) - Math.atan2(velocity[0], velocity[2]))) / 2
  return (Math.hypot(x - spot[0], z - spot[2]) / pace) * (half > 0.05 ? half / Math.sin(half) : 1)
}

const free = ({ field }: Self, from: ArrayLike<number>, pace: ArrayLike<number>, [x, y, z, vx, vy, vz]: Aim, time: number, hang = HANG) => {
  let ox = from[0]
  let oz = from[2]
  for (let k = 0.08; k < 1; k += 0.08) {
    const px = bend(k, from[0], x, pace[0] * time, vx * time)
    const py = bend(k, from[1], y, pace[1] * time, vy * time)
    const pz = bend(k, from[2], z, pace[2] * time, vz * time)
    if (field.hits(px, py, pz, WIDE, DEEP) || (k > 0.2 && py - field.floor(px, pz) < hang)) return false
    if (hang === BANK && k > 0.2) {
      const wing = TIPS / Math.hypot(px - ox, pz - oz)
      const [ex, ez] = [(px - ox) * wing, (pz - oz) * wing]
      if (Math.max(field.floor(px - ez, pz + ex), field.floor(px + ez, pz - ex)) > py - BELLY) return false
    }
    ox = px
    oz = pz
  }
  return true
}

function* reach(me: Self, time: number, aim: (left: number) => Aim, pose: (k: number, left: number) => unknown, rest = 0): Script {
  const { flyer } = me.body
  for (let left = time; left > rest; left -= me.dt) {
    const late = Math.max(0, SOON - left)
    const [x, y, z, vx, vy, vz] = aim(left)
    flyer.trusted = true
    flyer.swoop(x + vx * late, y + vy * late, z + vz * late, vx, vy, vz, Math.max(left, SOON), me.dt, TIGHT)
    if (pose(1 - left / time, left)) return true
    gaze(me)
    yield
  }
  return false
}

type Knot = readonly [t: number, s: number, y: number, vs: number, vy: number]

const force = (gap: number, haste: number, push: number) => push + 7 * haste + 12 * gap

function follow({ body: { flyer }, dt }: Self, x: number, y: number, z: number, vx: number, vy: number, vz: number, ax: number, ay: number, az: number) {
  const { spot, velocity } = flyer
  const lead = (at: number, i: number, v: number, a: number) => spot[i] + (force(at - spot[i], v - velocity[i], a) + 4 * velocity[i] + 2 * v) / 6
  flyer.trusted = true
  flyer.swoop(lead(x, 0, vx, ax), lead(y, 1, vy, ay), lead(z, 2, vz, az), vx, vy, vz, 1, dt, HARD)
}

interface Run {
  readonly from: readonly number[]
  readonly lead: number
  readonly yaw: number
  readonly crest: number
  readonly knots: readonly Knot[]
}

function fall(crest: number, low: number): Knot[] {
  const { tip, glide, drop, pull, level, near, flat } = STOOP
  const deep = crest - low - near
  const most = Math.sqrt((deep + tip ** 2 / (2 * drop) + level ** 2 / (2 * pull)) / (1 / (2 * drop) + 1 / (2 * pull)))
  const down = (most - tip) / drop
  const up = (most - level) / pull
  const last = (2 * flat) / (QUICK + STOOP.rush)
  const middle = -flat - ((glide + STOOP.rush) / 2) * up
  return [
    [0, middle - glide * down, crest, glide, -tip],
    [down, middle, crest - ((tip + most) / 2) * down, glide, -most],
    [down + up, -flat, low + near, STOOP.rush, -level],
    [down + up + last, 0, low, QUICK, STOOP.lift]
  ]
}

function ride(knots: readonly Knot[], t: number, out: number[], to = 0) {
  let i = 0
  while (i < knots.length - 2 && t > knots[i + 1][0]) i++
  const [t0, s0, y0, vs0, vy0] = knots[i]
  const [t1, s1, y1, vs1, vy1] = knots[i + 1]
  const h = t1 - t0
  const k = (t - t0) / h
  out[to] = k > 1 ? s1 + vs1 * (t - t1) : bend(k, s0, s1, vs0 * h, vs1 * h)
  out[to + 1] = k > 1 ? y1 + vy1 * (t - t1) : bend(k, y0, y1, vy0 * h, vy1 * h)
  return out
}

const rail = [0, 0, 0, 0, 0, 0]

function slope(knots: readonly Knot[], t: number, out: number[]) {
  for (const i of [0, 1, 2]) ride(knots, t + (i - 1) * TICK, rail, i * 2)
  for (const i of [0, 1]) {
    out[i] = rail[2 + i]
    out[2 + i] = (rail[4 + i] - rail[i]) / (2 * TICK)
    out[4 + i] = (rail[4 + i] - 2 * rail[2 + i] + rail[i]) / TICK ** 2
  }
  return out
}

function plot(me: Self, { x, y, z }: Goat, lead: number): Run | null {
  const { field, car, realm } = me
  const low = y + LOW
  const towards = Math.atan2(x - car.position.x, z - car.position.z)
  let best: Run | null = null
  let least: number = ROOF
  for (let yaw = RUNS.from; yaw <= RUNS.to; yaw += RUNS.step) {
    const [ex, ez] = [-Math.sin(yaw), -Math.cos(yaw)]
    const [cx, cz] = [x + ez * STRIKE[0], z - ex * STRIKE[0]]
    const shut = (s: number, high: number) => field.hits(cx + ex * s, high, cz + ez * s, WIDE, DEEP)
    if (field.hits(cx - ez * TIPS, low + 3.5, cz + ex * TIPS, 2.4, 1.6) || field.hits(cx + ez * TIPS, low + 3.5, cz - ex * TIPS, 2.4, 1.6)) continue
    let free = true
    for (let s = -6; s <= 42 && free; s += 6) free = !shut(s, low + 0.6 + Math.max(0, s) * 0.5)
    if (!free) continue
    let crest = low + 30
    let knots = fall(crest, low)
    for (let round = 0; round < 3 && crest < ROOF; round++) {
      const ledge = knots[0][1]
      const old = crest
      for (let s = ledge + 5; s >= ledge - lead && crest < ROOF; s -= 5) crest = field.lowest(cx + ex * s, cz + ez * s, 7 * M, DEEP + 1, crest)
      if (crest === old) break
      knots = fall(crest, low)
    }
    const cost = crest + SWAY * Math.abs(wrapAngle(yaw - towards))
    if (crest >= ROOF || (best && cost > least)) continue
    for (let t = knots[3][0] - 0.2; t > 0 && free; t -= 0.14) {
      const [s, high] = ride(knots, t, rail)
      free = !shut(s, high + 0.4)
    }
    if (!free) continue
    const start = knots[0][1] - lead
    const from = [cx + ex * start, crest + 4, cz + ez * start]
    if (!realm.hidden(from[0], from[1], from[2], 19 * M) && me.sightly(from[0], from[1] + 3, from[2])) continue
    least = cost
    best = { from, lead, yaw, crest, knots }
  }
  return best
}

function pick(me: Self, prey: Prey, lead: number) {
  const { soon } = me
  const herd: { goat: Goat; rank: number }[] = []
  soon.look()
  soon.at(lead / 19 + 5.5)
  const { x, z } = soon
  soon.at(lead / 19 + 2.8)
  for (const goat of prey.goats) {
    const far = Math.hypot(goat.x - HEART[0], goat.z - HEART[1])
    if (goat.held || goat.gone || goat.young || goat.cliff || goat.state === 'fall' || far > ROOM) continue
    herd.push({ goat, rank: Math.abs(Math.hypot(goat.x - x, goat.z - z) - IDEAL) + (soon.open(goat.x, goat.y + 1.4, goat.z, 2) ? 0 : ROOM) + (goat.ruddy ? 0 : ROOM) })
  }
  let spare: { run: Run; goat: Goat } | null = null
  for (const { goat } of herd.sort((a, b) => a.rank - b.rank).slice(0, 5)) {
    const run = plot(me, goat, lead)
    if (!run) continue
    const found = { run, goat }
    const [time, , , pace, lift] = run.knots[3]
    const [ex, ez] = [-Math.sin(run.yaw), -Math.cos(run.yaw)]
    if (over(me, [goat.x + ez * STRIKE[0], goat.y + LOW, goat.z - ex * STRIKE[0]], [ex * pace, lift, ez * pace], lead / 19 + time)) return found
    spare ??= found
  }
  return spare
}

function heave({ spot, field, body, dt }: Self, cargo: Cargo) {
  const { velocity: [vx, vy, vz] } = body.flyer
  const { x, y, z, held } = cargo
  let most = 0
  for (const t of SOONER) {
    const own = field.floor(spot[0] + vx * t, spot[2] + vz * t) + BELLY - spot[1]
    const load = held ? field.floor(x + vx * t, z + vz * t) + HOOVES - y : own
    most = Math.max(most, (2 * (Math.max(own, load) - vy * t)) / (t * t + 0.08))
  }
  cargo.lift += (Math.min(most, TIGHT) - cargo.lift) * damp(12, dt)
  body.flyer.velocity[1] += cargo.lift * dt
}

function level({ spot, field, body }: Self) {
  const { flyer } = body
  const lift = [1, -1].map((side) => {
    let least = -1
    for (const out of [6, 10, 15]) least = Math.max(least, (field.floor(spot[0] + Math.cos(flyer.yaw) * out * side, spot[2] - Math.sin(flyer.yaw) * out * side) + MARGIN - spot[1]) / out)
    return least
  })
  const [right, left] = lift
  const lean = Math.sin(flyer.roll)
  const safe = right > -left ? (right - left) / 2 : clamp(lean, right, -left)
  if (safe !== lean) flyer.roll = Math.asin(clamp(safe, -0.85, 0.85))
}

function shake(me: Self) {
  const { spot, field, realm } = me
  if (me.scatter() > me.dt * (realm.calm ? 12 : 45)) return
  const { yaw } = me.body.flyer
  for (const side of [SPREAD, -SPREAD]) {
    const x = spot[0] + Math.cos(yaw) * side
    const z = spot[2] - Math.sin(yaw) * side
    if (!field.hits(x, spot[1] + 2, z, 2, 1.5)) continue
    realm.mist.puff(x + me.stray(-1.5, 1.5), spot[1] + me.stray(0, 3), z + me.stray(-1.5, 1.5), me.stray(-3, 3), me.stray(-3, 1), me.stray(-3, 3), me.stray(0.9, 1.8), me.stray(0.8, 1.4))
  }
}

function around(me: Self, [x, y, z, ...pull]: Aim) {
  const ux = pull[0] / PASS.pace
  const uz = pull[2] / PASS.pace
  const [gx, gz] = outward(-4, 96)
  const [hx, hz] = outward(-4, 95)
  const door: Aim = [gx, 113, gz, (hx - gx) * 19, -9, (hz - gz) * 19]
  let turn: Aim | null = null
  let least: number = PASS.turn
  for (const wide of PASS.wide) for (const own of [1, -1]) for (const on of PASS.on) for (const up of PASS.up) {
    const next: Aim = [x + ux * on - uz * own * wide, up, z + uz * on + ux * own * wide, -ux * 21, 3, -uz * 21]
    const veer = Math.abs(wrapAngle(Math.atan2(gx - next[0], gz - next[2]) - Math.atan2(-ux, -uz))) + on * 0.005 + (PASS.wide[0] - wide) * 0.005
    if (veer >= least || !free(me, [x, y, z], pull, next, (Math.hypot(on, wide) * Math.PI) / 2 / GLIDE, BANK) || !free(me, next, next.slice(3), door, Math.hypot(gx - next[0], gz - next[2]) / 21, BANK)) continue
    least = veer
    turn = next
  }
  return turn
}

function over(me: Self, spot: ArrayLike<number> = me.spot, velocity: ArrayLike<number> = me.body.flyer.velocity, wait = 0) {
  const { soon } = me
  soon.look()
  let time = 3
  for (let i = 0; i < 4; i++) {
    soon.at(wait + time)
    time = Math.hypot(soon.x - spot[0], soon.z - spot[2]) / PASS.pace
  }
  const far = time * PASS.pace
  const line = Math.atan2(soon.x - spot[0], soon.z - spot[2])
  if (far < PASS.near || far > PASS.far || Math.abs(wrapAngle(line - Math.atan2(velocity[0], velocity[2]))) > PASS.turn) return null
  const lanes = [line, ...(Math.abs(wrapAngle(line - soon.yaw)) < 0.95 ? VEER.map((by) => soon.yaw + by) : [])]
  const way = (high: number, lane: number, run: number): Aim => {
    const x = Math.sin(lane)
    const z = Math.cos(lane)
    return [soon.x - x * run, soon.y + high - (run ? PASS.dip : 0), soon.z - z * run, x * PASS.pace, run ? 0 : PASS.climb, z * PASS.pace]
  }
  const plans: { high: number; lane: number; run: number; long: number; cost: number }[] = []
  for (const run of PASS.run) {
    if (run > far * 0.62) continue
    for (const high of OVER) for (const lane of lanes) {
      const first = way(high, lane, run)
      const long = span(spot, velocity, first, PASS.pace + (run ? 3 : 0))
      if (!free(me, spot, velocity, first, long) || (run && !free(me, first, first.slice(3), way(high, lane, 0), run / PASS.pace))) continue
      plans.push({ high, lane, run, long, cost: high - run * WORTH + Math.abs(wrapAngle(lane - soon.yaw)) * 3 })
    }
  }
  for (const { high, lane, run, long } of plans.sort((a, b) => a.cost - b.cost).slice(0, 5)) {
    const turn = around(me, way(high, lane, 0))
    if (!turn) continue
    const live = (left: number, before: number) => {
      soon.look()
      soon.at(left + before / PASS.pace)
      return way(high, lane, before)
    }
    return { long, run, turn, live }
  }
  return null
}

export function* snatch(me: Self): Script {
  const { body, realm, car } = me
  const { flyer, wish } = body
  const { spot } = flyer
  const prey = flock(me)
  if (!prey?.ready || visits(me)) return false
  const { long, short } = LEAD
  const found = meadow(me) === long ? (pick(me, prey, long) ?? pick(me, prey, short)) : (pick(me, prey, short) ?? pick(me, prey, long))
  if (!found || Math.hypot(found.goat.x - car.position.x, found.goat.z - car.position.z) < 9) return false
  const { goat } = found
  const { from, lead, yaw, crest, knots } = found.run
  const [ex, ez] = [-Math.sin(yaw), -Math.cos(yaw)]
  const time = knots[3][0]
  const ledge = knots[0][1]
  const side = [goat.x + ez * STRIKE[0], goat.z - ex * STRIKE[0]]
  prey.nearest(goat.x, goat.z, 0.1)
  me.enter('stalk')
  me.grand = true
  flyer.trusted = true
  me.begin(from[0], from[1], from[2], yaw, 0, 24)
  body.fade = 0
  body.extra.force = true
  const cargo = (load = new Cargo(prey, goat))
  const at = [0, 0, 0]
  const stare = (quick = 6) => body.look(goat.x, goat.y + 0.7, goat.z, me.dt, quick)
  let beat = 0
  const wing = (every: number, volume = 1) => {
    beat -= me.dt
    if (beat > 0) return
    beat = every
    me.flap(volume)
  }
  me.alert(HEART[0], HEART[1], crest - 40, 3)
  yield* reach(me, lead / 19, () => [side[0] + ex * ledge, crest, side[1] + ez * ledge, ex * STOOP.glide, -STOOP.tip, ez * STOOP.glide], (k) => {
    Object.assign(wish, { stand: 0, power: 0.12, flare: 0.3 * ease(0.5, 1, k), hunt: 1, glow: 1.7, snarl: 0.3, slant: 1 })
    stare()
  })
  me.enter('stoop')
  me.sound('fold', 1, 0.6, 120)
  let open = false
  let near = 9
  const goal = [...back(goat, at)]
  const now = [0, 0, 0, 0, 0, 0]
  const next = [0, 0, 0, 0, 0, 0]
  const tall = goal[1]
  let caught = false
  for (let t = 0; t < time + 0.35 && !caught; t += me.dt) {
    const left = time - t
    const wide = ease(1.35, 0.8, left)
    if (!open && left < 1.3) {
      open = true
      me.sound('unfold', 1, 0.62, 150)
      me.gust(1.3)
    }
    Object.assign(wish, { stand: 0, tuck: 1 - wide, power: 0, flare: ease(1.15, 0.65, left) * (1 - 0.36 * ease(0.5, 0.16, left)), hunt: 1, glow: 2, snarl: 1, jaw: 0.75 * ease(0.9, 0.3, left), slant: 1 })
    stare(9)
    const hand = talon(me)
    back(goat, at)
    const live = ease(0.45, 0.2, left)
    const soft = damp(left > 0.6 ? 2.5 : 6, me.dt)
    for (let i = 0; i < 3; i++) goal[i] += (at[i] - goal[i]) * soft
    const [s, high, vs, vy] = slope(knots, t + me.dt, now)
    const [, , , , push, lift] = slope(knots, t + LAG, next)
    const px = goal[0] + ez * STRIKE[0]
    const py = goal[1] - tall + live * (tall + spot[1] - hand[1] - knots[3][2])
    const pz = goal[2] - ex * STRIKE[0]
    follow(me, px + ex * s, py + high, pz + ez * s, ex * vs, vy, ez * vs, ex * push, lift, ez * push)
    gaze(me)
    const palmed = talon(me)
    const gap = Math.hypot(at[0] - palmed[0], at[1] - palmed[1], at[2] - palmed[2])
    const past = (palmed[0] - at[0]) * ex + (palmed[2] - at[2]) * ez
    near = Math.min(near, gap)
    caught = left < 0.4 && past > -0.12
    if (!caught) yield
  }
  const got = caught && near < 2.2 && cargo.seize(me)
  me.enter('snatch')
  const { mist, calm, joined } = realm
  for (let i = 0; i < (calm ? 6 : 20); i++) {
    const turn = i * 2.4
    const pace = me.stray(3, 9)
    mist.puff(goat.x, goat.y + 0.3, goat.z, Math.cos(turn) * pace + ex * 7, me.stray(0.5, 3), Math.sin(turn) * pace + ez * 7, me.stray(0.7, 1.6), me.stray(0.7, 1.3), i * 0.008)
  }
  me.sound('thump', 1, 0.62, 90)
  if (!calm && me.gap < 60) joined?.rig.kick(0.5 * (1 - me.gap / 70))
  if (got) me.tell('prey')
  const bear = () => cargo.bear(me)
  const pass = got ? over(me) : null
  const [aside, ahead] = pass ? inward(pass.turn[0], pass.turn[2]) : [-1, 0]
  const loop = LOOP.map(([u, high, v, du, up, dv]) => {
    const side = Math.sign(aside)
    const [x, z] = outward(u * side, v)
    const [ax, az] = outward((u + du) * side, v + dv)
    return [x, high, z, ax - x, up, az - z] as Aim
  })
  const legs = pass ? [pass.turn, ...(ahead < BEFORE ? [loop[2]] : [])] : loop
  let loud = -1
  const roar = () => {
    if (loud >= 0) return
    loud = 0
    me.roar(1, 0.97)
  }
  const fly = (power: number, eager = false) => {
    if (loud >= 0) loud += me.dt / 1.7
    const jaw = loud >= 0 && loud < 1 ? Math.max(0.08, Math.sin(loud * Math.PI)) : 0.08
    Object.assign(wish, { stand: 0, power, flare: got ? CLUTCH : 0, hunt: 0.6, glow: 1.6, snarl: 0.5, jaw, slant: 1 })
    if (eager || jaw > 0.1) me.watch(4, 0.85)
    else body.ahead(me.dt)
    heave(me, cargo)
    level(me)
  }
  if (pass) {
    let gone = false
    const near = (left: number) => {
      const far = left * PASS.pace > PASS.call
      fly(far ? 1.25 : 0.4, true)
      shake(me)
      if (far) wing(0.8)
      else roar()
      if (gone || left > 0.5) return
      gone = true
      wash(me)
    }
    const last = pass.run / PASS.pace
    yield* along(reach(me, pass.long, (left) => pass.live(left, pass.run), (_, left) => near(left + last), SOON), bear)
    if (last) yield* along(reach(me, last + SOON, (left) => pass.live(left, 0), (_, left) => near(left), SOON), bear)
  }
  for (const [i, aim] of legs.entries()) {
    const level = aim === loop[2]
    yield* along(reach(me, span(spot, flyer.velocity, aim, i || pass ? GLIDE : 22), () => aim, (k) => {
      if (i === 1 && k > 0.1) roar()
      fly(level ? 0.7 : 1.25)
      wing(level ? 1.2 : 0.8)
    }, SOON), bear)
  }
  flyer.trusted = false
  if (!got) return yield* me.away(2.4)
  yield* along(descend(me, -0.2), () => {
    const [u, v] = inward(me.spot[0], me.spot[2])
    if (!cargo.loose && v < OPEN && Math.abs(u) < 10 && cargo.swung(me)) cargo.toss(me)
    bear()
  })
  if (!cargo.loose) cargo.toss(me)
  me.enter('feast')
  yield* along(stride(me, inward(cargo.x, cargo.z)[1] + REACH, 6.4, { ...PROWL, bow: 0.6, snarl: 0.5, glow: 1.4 }, () => stare(5)), bear)
  me.inside = true
  let shut = false
  yield* along(hold(me, 1.7, (k) => {
    const dip = ease(0, 0.3, k)
    const bite = ease(0.34, 0.46, k)
    if (k > 0.34) cargo.gulp(me, bite)
    if (!shut && bite >= 1) {
      shut = true
      cargo.finish()
      me.sound('thump', 1, 0.42, 160)
    }
    const up = ease(0.46, 0.7, k) * (1 - ease(0.88, 1, k))
    Object.assign(wish, PROWL, { bow: 1.05 * dip * (1 - ease(0.44, 0.62, k)), jaw: 0.95 * dip * (1 - bite), rear: 0.35 * up, arch: up, glow: 1.4 + 0.6 * up, snarl: 0.4 })
    if (shut) body.ahead(me.dt, 0, 0.5 * up)
    else stare(9)
    me.stand()
  }), bear)
  cargo.finish()
  me.sound('snort', 1, 0.8, 160)
  me.tell('gulp')
  body.extra.force = false
  yield* bed(me)
  return true
}

function shown({ soon }: Self, [t, x, y, z]: readonly [number, number, number, number]) {
  soon.at(t)
  const dx = x - soon.x - Math.sin(soon.yaw) * STAGE.back
  const dz = z - soon.z - Math.cos(soon.yaw) * STAGE.back
  const far = Math.hypot(dx, dz)
  const rise = (y - soon.y - STAGE.eye) / far - soon.slope
  return far < STAGE.far && rise < STAGE.high && Math.abs(wrapAngle(Math.atan2(-dx, -dz) - soon.yaw)) < STAGE.wide && soon.open(x, y, z, 7)
}

export function meadow(me: Self) {
  const { soon, car } = me
  const [x, z] = HEART
  if (car.afloat || visits(me) || Math.hypot(x - car.position.x, z - car.position.z) > STAGE.far * 1.6 || !flock(me)?.ready) return 0
  if (soon.look() > STAGE.most || soon.nearest(x, z, BURST[0]) < STAGE.near) return 0
  if (DIVE.filter((one) => shown(me, one)).length > 1) return LEAD.long
  return shown(me, BURST) && soon.x < STAGE.west ? LEAD.short : 0
}
