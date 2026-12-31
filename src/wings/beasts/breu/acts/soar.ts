import { clamp, damp, lerp, wrapAngle } from '../../../math.ts'
import { M, type Script, type Self } from '../self.ts'
import { hold, wash } from './sky.ts'

export const FLIGHTS = ['soar', 'glide'] as const
export type Flight = (typeof FLIGHTS)[number]

const STEP = 10
const COUNT = 40
const TAIL = 130
const HERE = TAIL / STEP
const SMOOTH = 3
const CLIMB = 0.6
const OVER = 3 + 11.6 * M
const LENS = 10 + 1.6 * M
const SLIM = 3 * M
const DEPTH = 3.6 * M
const SLOPE = 7
const ROOF = 148
const SEAT = 7.4
const EYE = 2.8
const CLOSE = 24
const EASY = 0.24
const STEEP = 0.42
const SIDE = 0.6
const TICK = 0.5
const OMEN = 0.9
const CALM = 1.6
const DRIFT = 16
const NEAR = 34
const PULL = 15
const LEANS = [0, 0.3, -0.3, 0.6, -0.6]
const WAYS = {
  soar: { meet: 2.3, last: 8.5, from: 2.8, until: 8.3, cry: 1.1 },
  glide: { meet: 4.5, last: 5.6, from: OMEN, until: 4.2, cry: -1.9 }
}

const px = new Float32Array(COUNT)
const pz = new Float32Array(COUNT)
const crest = new Float32Array(COUNT)
const knots = new Int16Array(COUNT)
const here = { x: 0, y: 0, z: 0, sx: 0, sz: 0 }

function on(s: number) {
  const at = (s + TAIL) / STEP
  const i = clamp(Math.floor(at), 0, COUNT - 2)
  const k = at - i
  const dx = px[i + 1] - px[i]
  const dz = pz[i + 1] - pz[i]
  const long = Math.hypot(dx, dz) || 1
  here.x = px[i] + dx * k
  here.y = lerp(crest[i], crest[i + 1], clamp(k, 0, 1))
  here.z = pz[i] + dz * k
  here.sx = dx / long
  here.sz = dz / long
  return here
}

function lay({ soon }: Self, meet: number, lean: number, pace: number) {
  const { x: x0, y: y0, z: z0, yaw, station } = soon.at(meet)
  const road = station >= 0 && pace > 4
  const face = road ? yaw : yaw + lean
  for (let i = 0; i < COUNT; i++) {
    const s = i * STEP - TAIL
    const bent = road && s > 0
    if (bent) soon.at(meet + s / pace)
    px[i] = bent ? soon.x : x0 - Math.sin(face) * s
    pz[i] = bent ? soon.z : z0 - Math.cos(face) * s
    crest[i] = (bent ? soon.y : y0) + OVER
  }
  if (!road) return
  for (let round = 0; round < SMOOTH; round++)
    for (const line of [px, pz]) {
      let old = line[HERE - 3]
      for (let i = HERE - 2; i < COUNT - 1; i++) {
        const own = line[i]
        line[i] = (old + 2 * own + line[i + 1]) / 4
        old = own
      }
    }
}

function look({ soon }: Self, along: (t: number) => number, from: number, until: number, lift = false) {
  let seen = 0
  for (let t = from; t < until; t += TICK) {
    const s = along(t)
    const { x, y, z } = on(s)
    soon.at(t)
    const ex = soon.x + Math.sin(soon.yaw) * SEAT
    const ez = soon.z + Math.cos(soon.yaw) * SEAT
    const ey = soon.y + EYE
    const far = Math.hypot(x - ex, z - ez)
    if (far < CLOSE || Math.abs(wrapAngle(Math.atan2(ex - x, ez - z) - soon.yaw)) > SIDE) continue
    let high = y
    while (lift && high - ey < far * STEEP && !soon.open(x, high, z, 8)) high += 5
    if (high - ey > far * STEEP || (!lift && !soon.open(x, high, z, 8))) continue
    seen += high - ey < far * EASY ? TICK : TICK / 2
    if (high === y) continue
    const i = clamp(Math.round((s + TAIL) / STEP), 0, COUNT - 1)
    crest[i] = Math.max(crest[i], high)
  }
  return seen
}

function supple(speed: number) {
  const bend = PULL / (2 * speed * speed)
  const taut = (i: number) => crest[i] - bend * (i * STEP) ** 2
  let many = 0
  for (let i = 0; i < COUNT; i++) {
    while (many > 1 && (taut(knots[many - 1]) - taut(knots[many - 2])) * (i - knots[many - 1]) <= (taut(i) - taut(knots[many - 1])) * (knots[many - 1] - knots[many - 2])) many--
    knots[many++] = i
  }
  for (let n = 1; n < many; n++) {
    const [a, b] = [knots[n - 1], knots[n]]
    const [from, to] = [taut(a), taut(b)]
    for (let i = a + 1; i < b; i++) crest[i] = Math.max(crest[i], lerp(from, to, (i - a) / (b - a)) + bend * (i * STEP) ** 2)
  }
}

function clear(me: Self, first: number, speed: number) {
  const { field } = me
  const start = first / STEP + HERE
  const { x, z, sx, sz } = on(first)
  for (let again = true, tries = 0; again && tries < 5; tries++) {
    again = false
    crest[start] = me.aloft(x, crest[start], z, sx * speed, sz * speed)
    for (let s = -TAIL; s <= (COUNT - 1) * STEP - TAIL; s += STEP / 2) {
      const { x, y, z } = on(s)
      const hill = Math.max(field.floor(x + SLOPE, z), field.floor(x - SLOPE, z), field.floor(x, z + SLOPE), field.floor(x, z - SLOPE)) + DEPTH
      const free = field.lowest(x, z, SLIM, DEPTH, Math.max(y, hill))
      if (free > ROOF) return false
      if (free < y + 0.01) continue
      again = true
      const i = Math.floor((s + TAIL) / STEP)
      crest[i] = Math.max(crest[i], free)
      if (s % STEP) crest[i + 1] = Math.max(crest[i + 1], free)
    }
    for (let i = 1; i < COUNT; i++) crest[i] = Math.max(crest[i], crest[i - 1] - STEP * CLIMB)
    for (let i = COUNT - 2; i >= 0; i--) crest[i] = Math.max(crest[i], crest[i + 1] - STEP * CLIMB)
  }
  supple(speed)
  return true
}

export function* soar(me: Self, flight: Flight = 'soar', round = 0, least = 0): Script {
  const { soon, field, body, car, realm } = me
  const { flyer, wish } = body
  const { spot, velocity } = flyer
  const { position: eye } = realm.ctx.camera
  const { meet, last, from, until, cry } = WAYS[flight]
  const pace = soon.look()
  const speed = flight === 'soar' ? clamp(pace + 24, 35, TAIL / meet) : -20
  const cruise = Math.max(20, pace + 10)
  const along = (t: number) => {
    const past = t - meet
    return past < 0 || speed < 0 ? speed * past : cruise * past + ((speed - cruise) * (1 - Math.exp(-CALM * past))) / CALM
  }
  lay(me, meet, LEANS[round % LEANS.length], pace)
  if (look(me, along, from, until, true) < least) return false
  const first = Math.round(along(OMEN) / STEP) * STEP
  if (!clear(me, first, speed) || look(me, along, from, until) < least) return false

  me.enter(flight)
  me.grand = me.parting = true
  me.side = me.random() < 0.5 ? 1 : -1
  body.extra.force = true
  const heading = ({ sx, sz }: typeof here) => Math.atan2(-sx * speed, -sz * speed)
  const { x: x0, z: z0, sx: tx, sz: tz } = on(0)
  const born = me.age
  const fall = (t: number) => (on(along(t + 0.1)).y - on(along(t)).y) / 0.1
  const sink = fall(0)
  const { x, y, z } = on(along(0))
  const quick = Math.abs(speed)
  if (realm.hidden(x, y, z, 19 * M)) {
    me.begin(x, y, z, heading(here), 0, quick, sink)
    body.fade = 0
  } else {
    const climb = fall(OMEN)
    const { x, y, z } = on(first)
    yield* me.arrive(x, y, z, heading(here), { standing: 0, speed: quick, climb })
  }
  const late = me.age - born
  let slip = 0
  let slew = 0
  let beat = 0
  let washed = false
  let called = false
  me.alert(car.position.x + me.ux * 12, car.position.z + me.uz * 12, 14, 3)
  yield* hold(me, last - late, (_, own) => {
    const t = late + own
    const left = meet - t
    if (left > 0.2) {
      soon.look()
      soon.at(left)
      const dx = soon.x - x0
      const dz = soon.z - z0
      const keen = damp(2.4, me.dt)
      const most = DRIFT * me.dt
      slip += clamp((dx * tx + dz * tz - slip) * keen, -most, most)
      slew += clamp((clamp(dz * tx - dx * tz, -6, 6) - slew) * keen, -most, most)
    } else slew -= slew * damp(1.8, me.dt)
    const s = along(t) + slip
    const pull = (along(t + 0.05) - along(t - 0.05)) / 0.1
    const rise = (on(s + pull * 0.35).y - on(s - pull * 0.05).y) / 0.4
    const { x, y, z, sx, sz } = on(s)
    let high = Math.abs(s - slip) < NEAR ? Math.max(y, eye.y + LENS, car.position.y + OVER) : y
    if (field.lowest(spot[0] + velocity[0] * 0.35, spot[2] + velocity[2] * 0.35, SLIM, DEPTH, Math.min(high, spot[1])) > spot[1]) high = Math.max(high, spot[1] + 6)
    flyer.haste = 1.7
    flyer.trusted = true
    flyer.join(x - sz * slew, high, z + sx * slew, sx * pull, rise, sz * pull, heading(here), me.dt, 1.5)
    if (!washed && left < 0.08) {
      washed = true
      if (me.gap < NEAR) wash(me)
    }
    if (!called && left < -cry) {
      called = true
      me.roar(1, 0.94)
    }
    beat -= me.dt
    if (beat < 0 && (left > 0 || left < -2)) {
      beat = 0.8
      me.flap(1, 0.95)
      if (Math.abs(left) < 1.6) me.gust(0.9)
    }
    const loud = called ? Math.sin(clamp((-cry - left) / 1.5, 0, 1) * Math.PI) : 0
    Object.assign(wish, { stand: 0, power: Math.abs(left) < 0.9 ? 0.2 : 0.95, hunt: 0.8, perk: -0.6, glow: 1.5 + 0.5 * loud, snarl: 0.4 + 0.6 * loud, jaw: loud })
    if (speed < 0 ? left > 0.3 : left < -0.7) me.watch(5, 0.9)
    else body.ahead(me.dt)
    me.brush()
  })
  flyer.haste = 1
  flyer.trusted = false
  body.extra.force = false
  return yield* me.vanish()
}
