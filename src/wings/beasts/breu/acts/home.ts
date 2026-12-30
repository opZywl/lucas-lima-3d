import TIPS from '../../../data/tips.json' with { type: 'json' }
import { clamp, ease, lerp, wrapAngle } from '../../../math.ts'
import { HEART } from '../../crown.ts'
import { CLOAK, LOW, M, RISEN, V, type Roost, type Script, type Self } from '../self.ts'
import { hold, wash } from './sky.ts'
import { answer, bellow, unfurl } from './strike.ts'

const RING = 80 + 18 * M
const EAST = -Math.PI / 2
const PACE = 8 + 13 * V
const TAIL = { x: HEART.x + 60.5, z: HEART.z + 35.2, ux: 0.7508, uz: -0.6605, from: 8, middle: 16.5, bearing: 0.32 }
const RIDGE = [13.8, 14.8, 14.9, 15.4, 16.2, 16.7, 16.5, 16.7, 17, 17, 16.6, 16.5, 16.4, 15.9, 15.2, 15, 14.6, 13]
const spot = [0, 0, 0]

const ridge = (x: number, z: number) => {
  const dx = x - TAIL.x
  const dz = z - TAIL.z
  const along = clamp(dx * TAIL.ux + dz * TAIL.uz - TAIL.from, 0, RIDGE.length - 1.001)
  const i = Math.floor(along)
  const off = Math.abs(dz * TAIL.ux - dx * TAIL.uz)
  return lerp(RIDGE[i], RIDGE[i + 1], along - i) - 0.07 * off * off - Math.max(0, off - 2.7) * 0.9
}

const bed = (way: 1 | -1): Roost => ({ x: TAIL.x + TAIL.ux * TAIL.middle, y: 17, z: TAIL.z + TAIL.uz * TAIL.middle, yaw: Math.atan2(-TAIL.ux * way, -TAIL.uz * way), floor: ridge })
const BEDS = [bed(1), bed(-1)]

const bedded = (me: Self) => {
  const { position } = me.car
  const px = position.x - HEART.x
  const pz = position.z - HEART.z
  const off = Math.hypot(px, pz)
  if (me.roost || !me.throne || off < 44 || off > 240 || Math.cos(Math.atan2(pz, px) - TAIL.bearing) < -0.1) return null
  return (position.x - BEDS[0].x) * TAIL.ux + (position.z - BEDS[0].z) * TAIL.uz > 0 ? BEDS[0] : BEDS[1]
}

type Fancy = { name: string; run: (me: Self) => Script; keen: (me: Self, off: number) => number }

const giantOf = (me: Self) => (me.realm.joined as any)?.sanctuary?.giant as { root(k: number): ArrayLike<number>; blades: ArrayLike<number> } | undefined

function tip(me: Self, k: number, out: number[]) {
  const [x, y, z] = TIPS[k]
  const giant = giantOf(me)
  if (!giant) {
    out[0] = HEART.x + x
    out[1] = y
    out[2] = HEART.z + z
    return out
  }
  const root = giant.root(k)
  const turn = giant.blades[k]
  const size = Math.hypot(root[0], root[2]) || 1
  const ax = -root[2] / size
  const az = root[0] / size
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const px = x - root[0]
  const py = y - root[1]
  const pz = z - root[2]
  const along = (ax * px + az * pz) * (1 - c)
  out[0] = HEART.x + root[0] + px * c - az * py * s + ax * along
  out[1] = root[1] + py * c + (az * px - ax * pz) * s
  out[2] = HEART.z + root[2] + pz * c + ax * py * s + az * along
  return out
}

const bearing = (me: Self) => Math.atan2(me.spot[2] - HEART.z, me.spot[0] - HEART.x)
const place = (me: Self) => Math.atan2(me.car.position.z - HEART.z, me.car.position.x - HEART.x)

export function* perched(me: Self, seconds: number, each: (k: number, t: number) => unknown): Script {
  return yield* hold(me, seconds, (k, t) => {
    const over = each(k, t)
    me.stand()
    return over
  })
}

export function* settle(me: Self): Script {
  const { throne, body } = me
  if (!throne) return false
  const low = bedded(me)
  const here = body.standing > 0.5 && body.fade < 0.5
  if (low) {
    if (here && me.floor === me.bough) return true
    me.bed = low
    yield* me.arrive(low.x, low.y + LOW, low.z, low.yaw, { floor: me.bough })
    me.enter('rest')
    return true
  }
  if (here && Math.hypot(me.spot[0] - throne.x, me.spot[2] - throne.z) < 3 + 2 * M) return true
  me.sit()
  yield* me.arrive(throne.x, throne.y + LOW, throne.z, throne.yaw, { floor: me.blade })
  me.sit()
  me.enter('rest')
  return true
}

function* outward(me: Self, high = 52): Script {
  const { body, car } = me
  const { flyer, wish } = body
  const low = me.floor === me.bough
  const throne = low ? me.bed : me.throne
  if (!throne) return false
  const top = low ? Math.min(high, 8) : high
  const lean = clamp(wrapAngle(Math.atan2(me.spot[0] - car.position.x, me.spot[2] - car.position.z) - EAST), -0.9, 0.7)
  me.out = wrapAngle(EAST + lean)
  yield* hold(me, 0.6, (k) => {
    me.turn(me.out, 1.4)
    Object.assign(wish, CLOAK, { crouch: 1.3 * k, spread: k })
    body.ahead(me.dt, 0, 0.1)
    me.stand()
  })
  body.spring(-9)
  me.flap(1, 1.1)
  flyer.release()
  const s = Math.sin(me.out)
  const c = Math.cos(me.out)
  yield* hold(me, 1.2, (_, t) => {
    const out = Math.min(9 + 9 * V, 5 + t * 11)
    const lift = (7.5 - t * 4) * V
    flyer.trusted = true
    flyer.join(me.spot[0] - s * out * 0.4, me.spot[1] + lift * 0.4, me.spot[2] - c * out * 0.4, -s * out, lift, -c * out, me.out, me.dt, 1.2)
    Object.assign(wish, { stand: 0, power: 1.1, glow: 1.4 })
    body.ahead(me.dt)
  })
  flyer.release()
  yield* hold(me, 9, () => {
    const out = Math.hypot(me.spot[0] - HEART.x, me.spot[2] - HEART.z)
    flyer.trusted = true
    flyer.steer(me.spot[0] - s * 40, lerp(throne.y + 3 * M, top + 22, ease(16, RING, out)), me.spot[2] - c * 40, 16 + 9 * V, me.dt)
    Object.assign(wish, { power: 0.25, glow: 1.2 })
    me.watch(4, 0.8)
    return out > RING - 7
  })
  flyer.trusted = false
  return true
}

const over = (me: Self, turn: number, way: number, r: number, y: number) => {
  const { field } = me.realm
  for (const ahead of [0, 0.2, 0.42]) y = Math.max(y, field.lowest(HEART.x + Math.cos(turn + way * ahead) * r, HEART.z + Math.sin(turn + way * ahead) * r, 8 * M, 4 * M))
  return y
}

const circle = (me: Self, turn: number, way: number, r: number, y: number, pace: number, keen = 0.85) => {
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  me.body.flyer.trusted = r < RING + 4
  me.body.flyer.join(HEART.x + c * r, y, HEART.z + s * r, -s * way * pace, 0, c * way * pace, me.body.flyer.yaw, me.dt, keen)
}

function* rounds(me: Self): Script {
  const { body, car } = me
  const { wish } = body
  const low = me.floor === me.bough
  const way = low ? Math.sign(wrapAngle(place(me) - bearing(me))) || 1 : me.random() < 0.5 ? 1 : -1
  me.enter('rounds')
  yield* outward(me, 56)
  let turn = bearing(me)
  let high = me.spot[1]
  let skipped = false
  let called = false
  let beat = 0
  let washed = false
  const long = me.dice(16, 24)
  const wing = () => {
    beat -= me.dt
    if (beat > 0) return
    beat = 1.4
    me.flap(0.8)
  }
  yield* hold(me, long, (k) => {
    turn += ((way * PACE) / RING) * me.dt
    const off = me.court
    const near = off > 100 && off < 230 ? 1 - ease(0.25, 0.75, Math.abs(wrapAngle(place(me) - turn))) : 0
    const wide = RING + near * clamp(off - (20 * M + 14) - RING, 0, 90)
    const want = over(me, turn, way, wide, lerp((low ? 27 : 56) + Math.sin(me.clock * 0.6) * (low ? 3 : 5), Math.max(car.position.y + 9 * M + 5, 9), near))
    high += clamp(want - high, -10 * me.dt, 14 * me.dt)
    circle(me, turn, way, wide, high, PACE)
    wing()
    Object.assign(wish, { power: 0.4 + near * 0.4 + 0.4 * Math.max(0, Math.sin(me.clock * 0.55)), glow: 1 + near, snarl: near, jaw: called && k < 0.35 ? Math.sin((k / 0.35) * Math.PI) : 0 })
    if (near > 0.2 || me.gap < 130) me.watch(4)
    else body.ahead(me.dt, way * -0.15)
    if (!washed && near > 0.9 && me.gap < 30 * M + 22) {
      washed = true
      me.side = way
      wash(me)
    }
    if (!called && k > 0.08) {
      called = true
      me.roar(1)
    }
    if (k > 0.48 && !skipped) return true
  })
  skipped = true
  turn = low ? place(me) - way * 0.8 : bearing(me) + way * 1.05
  const wide = low ? clamp(me.court - (18 * M + 14), RING, 160) : RING
  high = over(me, turn, way, wide, low ? 12 + 9 * M : 58)
  yield* me.arrive(HEART.x + Math.cos(turn) * wide, high, HEART.z + Math.sin(turn) * wide, Math.atan2(Math.sin(turn) * way, -Math.cos(turn) * way), { standing: 0, speed: PACE })
  yield* hold(me, long * 0.42, () => {
    turn += ((way * PACE) / wide) * me.dt
    high += clamp(over(me, turn, way, wide, low ? 8 + 5 * M : 62) - high, -6 * me.dt, 14 * me.dt)
    circle(me, turn, way, wide, high, PACE)
    wing()
    Object.assign(wish, { power: 0.8, glow: 1.4, snarl: 0.6 })
    if (me.gap < 160) me.watch(3.6)
    else body.ahead(me.dt)
  })
  yield* settle(me)
  me.tell('crown')
  return true
}

function* guard(me: Self): Script {
  const { body, volt, realm } = me
  const { wish } = body
  me.enter('guard')
  let breath = 2
  let woken = false
  const low = me.floor === me.bough
  const close = low ? 30 + 14 * M : 128
  yield* perched(me, me.dice(14, 22), (_, t) => {
    const deep = ease(1.2, 3.4, t)
    const near = 1 - ease(close, close + 26, me.gap)
    const eye = ease(0.1, 0.5, near)
    body.face.wink[1] = 0
    body.face.wink[0] = eye > 0.2 ? 0 : 1
    Object.assign(wish, { stand: 1, lie: 1, curl: 0.85 * deep, spread: 0, cloak: 0, lids: deep * (1 - eye * 0.7), slant: 1, squint: 0.5, pupil: 0, perk: -0.3, snarl: 0.4 * eye, glow: 0.3 + 1.4 * eye, night: 0 })
    if (low) me.turn(me.bed!.yaw, 0.7)
    if (eye > 0.5) me.watch(1.6)
    else body.ahead(me.dt, 0.4 * deep, -0.35, 1.4)
    breath -= me.dt
    if (breath < 0 && t > 2) {
      breath = 3.6
      if (eye > 0.4) me.growl(1, 0.82, 120)
      else me.sound('snore', 0.9, me.stray(0.6, 0.68), 70)
      const { nose } = me
      for (let i = 0; i < 5; i++) realm.mist.soot(nose[0], nose[1] + 0.2 * M, nose[2], me.stray(-0.8, 0.8), me.stray(0.8, 1.6), me.stray(-0.8, 0.8), me.stray(0.8, 1.5) * M + 0.2, me.stray(1.4, 2.4), i * 0.09)
      volt.spark(nose[0], nose[1], nose[2], me.stray(-1, 1), me.stray(1, 2), me.stray(-1, 1), 0.06 + 0.06 * M, 0.7, -0.4)
    }
    woken = t > 2.4 && (me.horn > 0.9 || me.flinched || (me.gap < close * 0.62 && t > 5))
    return woken
  })
  body.face.wink.fill(0)
  if (!woken) return true
  me.growl(1, 0.9, 140)
  yield* perched(me, 0.8, (k) => {
    Object.assign(wish, CLOAK, { crouch: 1 - 0.8 * k, spread: 0, lie: 1 - k, glow: 1.4 + 0.6 * k, jaw: 0.3 * k, snarl: 0.6 + 0.4 * k })
    me.watch(6)
  })
  yield* unfurl(me, 0.6)
  yield* bellow(me, 1.5, { bolts: 2 })
  me.tell('guard')
  return true
}

function* reign(me: Self): Script {
  const { body, car } = me
  const { wish } = body
  me.enter('rest')
  const seen = me.gap < 460
  let shown = 0
  yield* perched(me, me.dice(5, 8), (_, t) => {
    const loud = answer(me)
    const open = ease(2, 2.6, t) * (1 - ease(4.2, 5, t))
    me.turn(me.towards(car.position.x, car.position.z), 0.4)
    Object.assign(wish, CLOAK, { crouch: 0.2, spread: Math.max(0.2, open, loud), cloak: 1 - open, jaw: loud, rear: 0.3 * loud, glow: 1.6 })
    if (open > 0.5 && !shown) {
      shown = 1
      me.flap(1)
    }
    if (seen) me.watch(2.4)
    else body.ahead(me.dt, Math.sin(me.clock * 0.5) * 0.6, 0.1)
    return me.flinched
  })
  if (me.flinched || me.random() < 0.4) yield* bellow(me, 1.5, { bolts: 0 })
  me.flinched = false
  return true
}

function* crowning(me: Self): Script {
  const { body, volt } = me
  const { wish } = body
  me.enter('crowning')
  const low = me.floor === me.bough
  const count = TIPS.length - 2
  const blade = (k: number, out: number[]) => tip(me, low ? count - 1 - k : k, out)
  const from = [0, 0, 0]
  const pose = () => {
    if (!low) me.turn(me.throne!.yaw, 0.8)
    else {
      tip(me, 0, spot)
      me.turn(me.towards(spot[0], spot[2]), 1.1)
    }
    Object.assign(wish, CLOAK, { crouch: 0.4, spread: 0.9, cloak: 0 })
    blade(count - 1, spot)
    body.look(spot[0], spot[1], spot[2], me.dt, 5, 0.8)
    me.stand()
  }
  yield* me.zap((out) => blade(count - 1, out), pose, { time: 0.9, wide: 0.5 + 0.5 * M, forks: 4 })
  const step = 0.036
  let k = count - 1
  const end = [0, 0, 0]
  let due = 0
  yield* perched(me, k * step + 0.4, () => {
    Object.assign(wish, RISEN, { jaw: 0.2 })
    blade(Math.max(0, k), end)
    body.look(end[0], end[1], end[2], me.dt, 5, 0.9)
    due -= me.dt
    while (due <= 0 && k > 0) {
      due += step
      blade(k, from)
      blade(k - 1, end)
      const a = [...from]
      const b = [...end]
      volt.bolt((out) => {
        for (let i = 0; i < 3; i++) out[i] = a[i]
      }, (out) => {
        for (let i = 0; i < 3; i++) out[i] = b[i]
      }, { wide: 0.7, forks: k % 5 ? 0 : 2, life: 0.34 })
      if (k % 4 === 0) volt.shower(b[0], b[1], b[2], 5, 6, 0.24)
      if (k % 9 === 0) me.crack(0.55, b[0], b[1], b[2])
      k--
    }
  })
  blade(0, end)
  const foot = [...end]
  const sea = low ? [HEART.x + 96, 0, HEART.z + 58] : [HEART.x + 34, 0, HEART.z + 80]
  if (Math.hypot(sea[0] - me.car.position.x, sea[2] - me.car.position.z) < 16) sea[2] += 30
  volt.bolt((out) => {
    for (let i = 0; i < 3; i++) out[i] = foot[i]
  }, (out) => {
    for (let i = 0; i < 3; i++) out[i] = sea[i]
  }, { wide: 0.9, forks: 4, land: () => me.impact(sea[0], 0, sea[2], { wet: true, power: 0 }) })
  me.crack(1, foot[0], foot[1], foot[2])
  me.tell('crowning')
  yield* bellow(me, 1.7, { bolts: 0 })
  return true
}

function* warn(me: Self): Script {
  const { body, car, field } = me
  const { flyer, wish } = body
  const off = me.court
  if (!car.afloat || off < 126 || off > 330) return false
  const { position, velocity } = car
  if (field.hits(position.x, 9 * M + 5, position.z, 9 * M, 4 * M)) return false
  me.enter('warn')
  yield* outward(me, 40)
  me.growl(1, 0.86, 160)
  const dx = position.x - me.spot[0]
  const dz = position.z - me.spot[2]
  const far = Math.hypot(dx, dz) || 1
  const hx = dx / far
  const hz = dz / far
  me.side = me.random() < 0.5 ? 1 : -1
  const rush = 20 + 8 * V
  const [vx, , vz] = me.body.flyer.velocity
  const time = clamp(far / (rush * 0.8) + Math.max(0, 14 - vx * hx - vz * hz) / 26, 2, 7)
  if (!me.clear(position.x + velocity.x * time, position.y + 3 + 11.6 * M, position.z + velocity.z * time, hx * rush, 1, hz * rush, time, 8 * M, 1, 4 * M)) {
    yield* me.away(1.2)
    return yield* settle(me)
  }
  let washed = false
  let loud = false
  let beat = 0
  flyer.trusted = false
  for (let left = time; left > 0; left -= me.dt) {
    flyer.swoop(position.x + velocity.x * left - hz * me.side * 3 * M, position.y + 3 + 11.6 * M, position.z + velocity.z * left + hx * me.side * 3 * M, hx * rush, 1, hz * rush, left, me.dt, 60)
    beat -= me.dt
    if (beat < 0 && left > 0.5) {
      beat = 0.8
      me.flap(1)
    }
    if (!loud && left < 1.7) {
      loud = true
      me.roar(1)
    }
    Object.assign(wish, { power: left > 0.7 ? 1 : 0.15, hunt: 0.8, glow: 1.8, snarl: 1, jaw: loud ? Math.sin(clamp((1.7 - left) / 1.5, 0, 1) * Math.PI) : 0.1 })
    me.watch(5, ease(0, 0.5, left))
    if (left < 0.16 && !washed) {
      washed = true
      wash(me)
    }
    yield
  }
  me.tell('warn')
  flyer.release()
  yield* me.away(1.2)
  yield* settle(me)
  return true
}

const FANCIES: Fancy[] = [
  { name: 'warn', run: warn, keen: (me, off) => (me.car.afloat && off < 330 && off > 126 ? 5 : 0) },
  { name: 'guard', run: guard, keen: (me, off) => (me.floor === me.bough ? 3.4 : off < 120 ? 0.5 : 0.8) },
  { name: 'rounds', run: rounds, keen: (_, off) => (off < 122 ? 0.6 : 2.4) },
  { name: 'crowning', run: crowning, keen: (me, off) => (me.realm.storm > 0.4 ? 3 : off > 70 ? 1.6 : 0.5) }
]

const lately = new WeakMap<Self, Map<string, number>>()

export function* home(me: Self): Script {
  const { wanted, throne } = me
  me.wanted = ''
  if (!throne) return false
  const { body, realm } = me
  let seen = lately.get(me)
  if (!seen) lately.set(me, (seen = new Map()))
  throne.update?.()
  me.enter('rest')
  const { position } = realm.ctx.camera
  const low = bedded(me)
  const seat = low ?? throne
  const far = Math.hypot(seat.x - position.x, seat.z - position.z)
  if (body.fade >= 1 && (far > 320 || realm.hidden(seat.x, seat.y + 4 * M, seat.z, 20 * M))) {
    me.bed = low
    me.floor = low ? me.bough : me.blade
    me.begin(seat.x, seat.y + LOW, seat.z, seat.yaw, 1)
    if (!low) me.sit()
    body.fade = 0
  } else yield* settle(me)
  if (!wanted) yield* reign(me)
  let last = ''
  const until = me.age + me.dice(70, 130)
  while (me.court < 460) {
    const off = me.court
    let best: Fancy | null = null
    let most = 0
    for (const one of FANCIES) {
      const keen = one.keen(me, off)
      if (wanted ? one.name !== wanted : !keen || one.name === last) continue
      const rested = clamp((me.age - (seen.get(one.name) ?? -1e4)) / 120, 0.04, 1)
      const score = wanted ? 1 : keen * rested * (0.45 + me.random())
      if (score <= most) continue
      most = score
      best = one
    }
    if (!best) {
      yield* reign(me)
      continue
    }
    seen.set(best.name, me.age)
    last = best.name
    if (!(yield* best.run(me))) {
      yield
      if (wanted) return false
      continue
    }
    me.drop()
    if (wanted || (me.age > until && me.court > 100)) break
    yield* reign(me)
  }
  yield* perched(me, 0.3, () => {
    Object.assign(body.wish, CLOAK)
    body.ahead(me.dt)
  })
  if (me.gap < 420) yield* me.vanish()
  return true
}
