import TIPS from '../../../data/tips.json' with { type: 'json' }
import { TAU, clamp, damp, ease, lerp, wrapAngle } from '../../../math.ts'
import { DRAGON_BONES } from '../../../sky/dragon.ts'
import { Cub } from '../../cub.ts'
import { HEART } from '../../crown.ts'
import { LOW, type Roost, type Script, type Self } from '../self.ts'
import { shake } from './ground.ts'
import { hold } from './sky.ts'

const RING = 84
const HEAD = [-553.5, 9.6, -53] as const
const GAZE = [0.922, -0.387] as const
const DOCK = { x: -518, z: -34 }
const EAST = -Math.PI / 2
const HALL = 34
const TAIL = { x: HEART.x + 60.5, z: HEART.z + 35.2, ux: 0.7508, uz: -0.6605, from: 8, middle: 16.5, bearing: 0.32 }
const RIDGE = [13.8, 14.8, 14.9, 15.4, 16.2, 16.7, 16.5, 16.7, 17, 17, 16.6, 16.5, 16.4, 15.9, 15.2, 15, 14.6, 13]
const spot = [0, 0, 0]

const ridge = (x: number, z: number) => {
  const dx = x - TAIL.x
  const dz = z - TAIL.z
  const along = clamp(dx * TAIL.ux + dz * TAIL.uz - TAIL.from, 0, RIDGE.length - 1.001)
  const i = Math.floor(along)
  const off = Math.abs(dz * TAIL.ux - dx * TAIL.uz)
  return lerp(RIDGE[i], RIDGE[i + 1], along - i) - 0.07 * off * off - Math.max(0, off - 2.7) * 1.6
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

const greeted = new WeakMap<Self, number>()
const giantOf = (me: Self) => (me.realm.joined as any)?.sanctuary?.giant as { root(k: number): ArrayLike<number>; blades: ArrayLike<number>; act: string; poke(power: number): boolean } | undefined
const indoors = (me: Self) => ((me.realm.joined as any)?.sanctuary?.inside ?? 0) > 0.5

const closing = (me: Self) => {
  const { position, velocity } = me.car
  const dx = HEART.x - position.x
  const dz = HEART.z - position.z
  return (velocity.x * dx + velocity.z * dz) / Math.max(1, Math.hypot(dx, dz))
}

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

export function* perched(me: Self, seconds: number, each: (k: number, t: number) => unknown): Script {
  return yield* hold(me, seconds, (k, t) => {
    const over = each(k, t)
    me.stand()
    return over
  })
}

export function* settle(me: Self): Script {
  const throne = me.throne
  if (!throne) return false
  const { body } = me
  const low = bedded(me)
  const here = body.standing > 0.5 && body.fade < 0.5
  if (low) {
    if (here && me.floor === me.bough) return true
    me.bed = low
    yield* me.fold(low.x, low.y + LOW, low.z, low.yaw, { floor: me.bough })
    me.enter('rest')
    return true
  }
  if (here && Math.hypot(me.spot[0] - throne.x, me.spot[2] - throne.z) < 3) return true
  me.sit()
  yield* me.fold(throne.x, throne.y + LOW, throne.z, throne.yaw, { floor: me.blade })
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
  const top = low ? Math.min(high, 6) : high
  const lean = clamp(wrapAngle(Math.atan2(me.spot[0] - car.position.x, me.spot[2] - car.position.z) - EAST), -0.9, 0.7)
  me.out = wrapAngle(EAST + lean)
  yield* hold(me, 0.5, (k) => {
    me.turn(me.out, 1.8)
    Object.assign(wish, { stand: 1, crouch: 1.3 * k, perk: -0.3, droop: 0.4, wag: 0.4 })
    body.ahead(me.dt, 0, 0.1)
    me.stand()
  })
  body.spring(-9)
  me.sound('soft', 0.9, 0.36, 40)
  flyer.release()
  const s = Math.sin(me.out)
  const c = Math.cos(me.out)
  yield* hold(me, 1.2, (_, t) => {
    const out = Math.min(15, 5 + t * 11)
    const lift = 7.5 - t * 4
    flyer.trusted = true
    flyer.join(me.spot[0] - s * out * 0.4, me.spot[1] + lift * 0.4, me.spot[2] - c * out * 0.4, -s * out, lift, -c * out, me.out, me.dt, 1.2)
    Object.assign(wish, { stand: 0, power: 1.1, stars: 1 })
    body.ahead(me.dt)
  })
  flyer.release()
  yield* hold(me, 9, () => {
    const out = Math.hypot(me.spot[0] - HEART.x, me.spot[2] - HEART.z)
    flyer.trusted = true
    flyer.steer(me.spot[0] - s * 40, lerp(throne.y + 3, top + 22, ease(16, RING, out)), me.spot[2] - c * 40, 25, me.dt)
    Object.assign(wish, { power: 0.2, stars: 1, perk: -0.2, grin: 0.5 })
    me.watch(4, 0.8)
    return out > RING - 7
  })
  flyer.trusted = false
  return true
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
  const place = () => Math.atan2(car.position.z - HEART.z, car.position.x - HEART.x)
  const way = low ? Math.sign(wrapAngle(place() - bearing(me))) || 1 : me.random() < 0.5 ? 1 : -1
  me.enter('rounds')
  yield* outward(me)
  const pace = 17.5
  let turn = bearing(me)
  let high = me.spot[1]
  let skipped = false
  let rolled = false
  let called = false
  const long = me.dice(15, 24)
  yield* hold(me, long, (k) => {
    turn += ((way * pace) / RING) * me.dt
    const off = me.court
    const near = off > 90 && off < 190 ? 1 - ease(0.25, 0.75, Math.abs(wrapAngle(place() - turn))) : 0
    const wide = RING + near * clamp(off - 36 - RING, 0, 70)
    const want = lerp((low ? 25 : 49) + Math.sin(me.clock * 0.7) * (low ? 3 : 5), Math.max(car.position.y + 8, 9), near)
    high += clamp(want - high, -9 * me.dt, 8 * me.dt)
    circle(me, turn, way, wide, high, pace)
    Object.assign(wish, { power: 0.5 + near * 0.4 + 0.4 * Math.max(0, Math.sin(me.clock * 0.55)), stars: 1, grin: 0.5, pupil: 0.7, perk: near })
    if (near > 0.2 || me.gap < 120) me.watch(4)
    else body.ahead(me.dt, way * -0.15)
    if (near > 0.85 && !rolled) {
      rolled = true
      me.roll()
      me.sound('call', 0.9, 1.1, 44)
    }
    if (!called && k > 0.1) {
      called = true
      me.sound('call', 0.8, 0.92, 70)
    }
    if (k > 0.48 && !skipped) return true
  })
  skipped = true
  turn = low ? place() - way * 0.7 : bearing(me) + way * 1.05
  const wide = low ? clamp(me.court - 34, RING, 140) : RING
  high = low ? 15 : 50
  yield* me.fold(HEART.x + Math.cos(turn) * wide, high, HEART.z + Math.sin(turn) * wide, Math.atan2(Math.sin(turn) * way, -Math.cos(turn) * way), { standing: 0, speed: pace })
  yield* hold(me, long * 0.4, () => {
    turn += ((way * pace) / wide) * me.dt
    high += clamp((low ? 9.5 : 54) - high, -6 * me.dt, 6 * me.dt)
    circle(me, turn, way, wide, high, pace)
    Object.assign(wish, { power: 0.8, stars: 1, grin: 0.7 })
    if (me.gap < 140) me.watch(3.6)
    else body.ahead(me.dt)
  })
  yield* settle(me)
  me.tell('crown')
  return true
}

function* nap(me: Self): Script {
  const { body, volt } = me
  const { wish } = body
  me.enter('nap')
  let snore = 1.6
  let stirred = false
  const low = me.floor === me.bough
  yield* perched(me, me.dice(13, 22), (_, t) => {
    const deep = ease(1.2, 3, t)
    Object.assign(wish, { stand: 1, lie: 1, curl: 0.85 * deep, lids: t > 0.8 ? 1 : 0.4, droop: 0.6, perk: -0.3, wag: 0.08, grin: 0.4, pupil: 0.7, stars: 1.1, night: deep * (0.68 + 0.3 * Math.sin(t * 1.85)), glow: deep * (0.35 + 0.3 * Math.sin(t * 1.85)) })
    if (low) me.turn(me.bed!.yaw, 0.8)
    body.ahead(me.dt, 0.4 * deep, -0.35, 1.4)
    snore -= me.dt
    if (snore < 0 && t > 2.4) {
      snore = 3.4
      me.sound('snore', 0.8, me.dice(0.94, 1.04), 46)
      const { nose } = me
      for (let i = 0; i < 3; i++) volt.spark(nose[0], nose[1] + 0.3, nose[2], me.dice(-0.7, 0.7), me.dice(1.6, 2.8), me.dice(-0.7, 0.7), 0.13, 1.1, -0.4)
      volt.glint(nose[0], nose[1] + 0.6, nose[2], 0.35)
    }
    stirred = t > 3 && (me.horn > 0.9 || (me.gap < (low ? 40 : 128) && t > 6) || me.flinched)
    return stirred
  })
  if (stirred) yield* perched(me, 1.5, (k) => {
    body.face.wink[1] = k < 0.55 ? 1 : 0
    Object.assign(wish, { stand: 1, lie: 1, curl: 0.5, lids: k < 0.12 ? 1 : 0, droop: 0.1, perk: k, pupil: 0.8, squint: 0.3 * (1 - k) })
    me.watch(5)
  })
  body.face.wink.fill(0)
  me.sound('purr', 0.8, 0.75, 50)
  yield* perched(me, 2.2, (k) => {
    const long = Math.sin(Math.min(1, k * 1.15) * Math.PI)
    Object.assign(wish, { stand: 1, bow: long, jaw: long * 0.9, lids: long, perk: -0.2 + k, spread: long * 0.6, stars: 1, wag: 0.3, arch: -0.5 * long })
    body.ahead(me.dt, 0, 0.3)
  })
  yield* shake(me, 'sand')
  me.tell('nap')
  return true
}

function* gaze(me: Self): Script {
  const { body, car } = me
  const { wish } = body
  me.enter('rest')
  let lean = 0.3
  let next = 2
  const seen = me.gap < 420
  yield* perched(me, me.dice(5, 9), (_, t) => {
    if (t > next) {
      next = t + me.dice(1.8, 3.4)
      lean = -lean
      if (me.gap < 130) me.hail()
    }
    const answer = me.horn > 0.3
    if (me.horn > 0.96) {
      me.horn = 0.9
      body.flicker(1.2)
      body.spring(3)
      me.sound('call', 1, me.dice(0.9, 1.1), 90)
      me.tell('answer')
    }
    me.turn(me.towards(car.position.x, car.position.z), 0.5)
    Object.assign(wish, { stand: 1, sit: 1, tilt: lean, perk: 0.8, pupil: 0.8, wag: 0.35, stars: 0.4, spread: answer ? 0.4 : 0, jaw: answer ? Math.abs(Math.sin(me.horn * 9)) * 0.5 : 0 })
    if (seen) me.watch(3)
    else body.ahead(me.dt, Math.sin(me.clock * 0.5) * 0.6, 0.1)
    return me.flinched
  })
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
    if (!low) me.turn(me.throne!.yaw, 1)
    else {
      tip(me, 0, spot)
      me.turn(me.towards(spot[0], spot[2]), 1.4)
    }
    Object.assign(wish, { stand: 1, crouch: 0.5, spread: 0.8, stars: 1.2, slant: 0.4 })
    blade(count - 1, spot)
    body.look(spot[0], spot[1], spot[2], me.dt, 5, 0.8)
    me.stand()
  }
  yield* me.zap((out) => blade(count - 1, out), pose, { time: 0.9, wide: 0.7, forks: 3 })
  const step = 0.036
  let k = count - 1
  const end = [0, 0, 0]
  let due = 0
  yield* perched(me, k * step + 0.4, () => {
    Object.assign(wish, { stand: 1, sit: 1, spread: 0.7, stars: 1.3, perk: 0.9, pupil: 1, grin: 1, glow: 0.8 })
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
      }, { wide: 0.5, forks: k % 5 ? 0 : 2, life: 0.34 })
      if (k % 4 === 0) volt.shower(b[0], b[1], b[2], 5, 6, 0.2)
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
  }, { wide: 0.6, forks: 4, land: () => me.impact(sea[0], 0, sea[2], { wet: true, power: 0 }) })
  me.crack(1, foot[0], foot[1], foot[2])
  me.tell('crowning')
  me.sound('roar', 0.9, 1.05, 110)
  yield* perched(me, 1.6, (t) => {
    const loud = Math.sin(t * Math.PI)
    Object.assign(wish, { stand: 1, spread: 1, stars: 1.3, rear: loud * 0.5, jaw: loud, perk: -0.2, snarl: 0.4 * loud })
    body.ahead(me.dt, 0, 0.5)
  })
  return true
}

function* banter(me: Self): Script {
  const giant = giantOf(me)
  if (!giant || (giant.act !== 'sleep' && giant.act !== 'peek' && giant.act !== 'glare')) return false
  const { body, car, realm, volt } = me
  const { wish } = body
  const x = HEAD[0] + GAZE[0] * 25
  const z = HEAD[2] + GAZE[1] * 25
  if (Math.hypot(car.position.x - x, car.position.z - z) < 15) return false
  me.enter('banter')
  const face = Math.atan2(x - HEAD[0], z - HEAD[2])
  yield* me.fold(x, 13, z, face, { standing: 0, speed: 0 })
  let back = 0
  const poise = (t: number) => {
    body.flyer.trusted = true
    me.hover(x + GAZE[0] * back, 13 + Math.sin(t * 2.2) * 0.6, z + GAZE[1] * back, 0, 0, face, 0.9)
    Object.assign(wish, { power: 0.95, flare: 0.6, stars: 1 })
  }
  yield* hold(me, 1.5, (_, t) => {
    poise(t)
    Object.assign(wish, { tilt: Math.sin(t * 3) * 0.35, perk: 1, pupil: 1, grin: 0.7 })
    if (t < 0.7) me.watch(6)
    else body.look(HEAD[0], HEAD[1] + 3, HEAD[2], me.dt, 6)
  })
  yield* hold(me, 0.5, (k, t) => {
    poise(t + 1.5)
    Object.assign(wish, { rear: 0.7 * k, crouch: 0.6, perk: 0.4, slant: 0.5, lids: k })
    body.look(HEAD[0], HEAD[1] + 8, HEAD[2], me.dt, 7)
  })
  me.sound('roar', 1, 1.06, 90)
  body.spring(-4)
  yield* hold(me, 1.3, (k, t) => {
    poise(t + 2)
    const loud = ease(0, 0.12, k) * (1 - ease(0.75, 1, k))
    Object.assign(wish, { rear: 0.5 - loud * 0.7, jaw: loud, snarl: loud * 0.7, perk: -0.6, slant: 0.7, fork: loud * 0.7, flare: 0.9 })
    body.look(HEAD[0], HEAD[1] + 3, HEAD[2], me.dt, 9)
  })
  giant.poke(1)
  for (let i = 0; i < 3; i++) realm.mist.ring(HEAD[0] + 6, 0, HEAD[2] - 3, 3, 20 + i * 9, 2.2, i * 0.3)
  me.tell('banter')
  body.spring(8)
  yield* hold(me, 2.3, (k, t) => {
    back += (9 - back) * damp(5, me.dt)
    poise(t * 1.6)
    Object.assign(wish, { perk: -1, pupil: 0.95, brow: 1, crouch: 0.9, lids: k > 0.7 && k < 0.8 ? 1 : 0, tilt: 0.1, power: 1.15 })
    body.look(HEAD[0], HEAD[1] + 2, HEAD[2], me.dt, 9)
  })
  for (let i = 0; i < 6; i++) volt.spark(me.nose[0], me.nose[1], me.nose[2], -GAZE[0] * me.dice(3, 7), me.dice(0.5, 3), -GAZE[1] * me.dice(3, 7), 0.1, 0.5)
  me.sound('snort', 0.9, 1.1, 40)
  yield* hold(me, 1.1, (k, t) => {
    poise(t)
    Object.assign(wish, { perk: 1, grin: 1, squint: 0.4 * k, tilt: -0.3, pupil: 0.8 })
    me.watch(7)
  })
  body.flyer.release()
  me.roll()
  me.out = Math.atan2(-GAZE[0], -GAZE[1])
  yield* hold(me, 1.6, () => {
    body.flyer.trusted = true
    me.climb(20)
    Object.assign(wish, { power: 1.1, stars: 1, grin: 1 })
    body.ahead(me.dt)
  })
  yield* settle(me)
  return true
}

function* tag(me: Self): Script {
  const { body, realm, volt, car, field } = me
  const { flyer, wish } = body
  const off = me.court
  const close = !!car.afloat && me.pace < 17 && off > 128 && off < 290
  const cub = new Cub(realm.field, realm.stage.bones('dragon', DRAGON_BONES), 5, 4)
  cub.size = 1.9
  let way = me.random() < 0.5 ? 1 : -1
  let sx = me.ux
  let sz = me.uz
  const place = (front: number, side: number, high: number, out: number[], later = 0) => {
    const { position, velocity } = car
    const x = position.x + velocity.x * later + sx * front - sz * side - HEART.x
    const z = position.z + velocity.z * later + sz * front + sx * side - HEART.z
    const wide = Math.max(1, 89 / Math.hypot(x, z))
    out[0] = HEART.x + x * wide
    out[2] = HEART.z + z * wide
    out[1] = field.lowest(out[0], out[2], 4.6, 2.4, high)
    return out
  }
  const play = (t: number, out: number[], later = 0) => place(33 + Math.sin(t * 1.48 + 1.4) * 8, Math.sin(t * 0.74 + 0.4) * 23 * way, 8.5 + Math.sin(t * 1.9) * 3, out, later)
  const a = [0, 0, 0]
  const b = [0, 0, 0]
  const open = () => {
    let shut = 0
    for (let t = -1; t < 10; t += 0.5) if (play(t, a, t + 1)[1] > 14) shut++
    return shut < 3
  }
  let near = close && open()
  if (close && !near) {
    way = -way
    near = open()
  }
  if (close && !near) return false
  me.enter('tag')
  if (near) {
    play(-1.1, a)
    play(-1, b)
    yield* me.fold(a[0], a[1], a[2], Math.atan2(a[0] - b[0], a[2] - b[2]), { standing: 0, speed: Math.max(12, me.pace) })
  } else yield* outward(me, 46)
  const from = bearing(me)
  const ring = (t: number, out: number[]) => {
    const turn = from + way * (0.16 + (t * 17.5) / 88)
    const r = 88 + Math.sin(t * 1.25) * 8
    out[0] = HEART.x + Math.cos(turn) * r
    out[1] = 48 + Math.sin(t * 1.7 + 0.6) * 9 + Math.max(0, 4 - t) * 5
    out[2] = HEART.z + Math.sin(turn) * r
    return out
  }
  const line = near ? play : ring
  const chase = (one: Pick<typeof cub.flyer, 'yaw' | 'join'>, t: number, drop: number, keen: number) => {
    line(t, a)
    line(t + 0.05, b)
    const vx = near ? car.velocity.x : 0
    const vz = near ? car.velocity.z : 0
    one.join(a[0], a[1] - drop, a[2], (b[0] - a[0]) * 20 + vx, (b[1] - a[1]) * 20, (b[2] - a[2]) * 20 + vz, one.yaw, me.dt, keen)
  }
  const glide = (up: number, pace: number, keen: number) => {
    if (!near) return flyer.join(me.spot[0] + hx * 6, me.spot[1] + up, me.spot[2] + hz * 6, hx * pace, up * 0.5, hz * pace, flyer.yaw, me.dt, keen)
    const { velocity } = car
    place(31, 0, 9 + up * 2, a)
    flyer.join(a[0], a[1], a[2], velocity.x, 0, velocity.z, Math.atan2(-sx, -sz), me.dt, keen)
  }
  let hx = 0
  let hz = -1
  const follow = () => {
    sx += (me.ux - sx) * damp(1.4, me.dt)
    sz += (me.uz - sz) * damp(1.4, me.dt)
    const size = Math.hypot(sx, sz) || 1
    sx /= size
    sz /= size
  }
  line(0, a)
  cub.flyer.place(a[0], a[1], a[2], flyer.yaw)
  cub.settle(0)
  me.guest = cub
  me.sound('purr', 0.6, 1.5, 60)
  let lag = 1.15
  yield* hold(me, 9.5, (k, t) => {
    follow()
    cub.easy()
    chase(cub.flyer, t, 0, 1.4)
    Object.assign(cub.wish, { power: 1, ears: 0.6, fan: 0.8 })
    if (Math.sin(t * 1.9) > 0.2) cub.gaze(me.spot[0], me.spot[1], me.spot[2], 0.9)
    lag = lerp(1.15, 0.52, ease(0.1, 0.9, k))
    flyer.trusted = !near
    chase(flyer, t - lag, 0.6, 1.1)
    const reach = ease(0.6, 0.95, k)
    Object.assign(wish, { power: 1, stars: 1, grin: 1, pupil: 1, perk: 0.4, jaw: reach * 0.4 * (0.5 + 0.5 * Math.sin(t * 9)) })
    const { spot: at } = cub.flyer
    body.look(at[0], at[1], at[2], me.dt, 8)
    return near && (me.pace > 24 || me.court < 112)
  })
  cub.flyer.release()
  cub.flyer.perform('loop')
  cub.chirp = 1
  me.sound('purr', 0.7, 1.7, 60)
  hx = -Math.sin(flyer.yaw)
  hz = -Math.cos(flyer.yaw)
  yield* hold(me, 2.1, (_, t) => {
    follow()
    cub.easy()
    if (t < 1.5 && cub.flyer.busy) cub.flyer.steer(0, 0, 0, 14, me.dt)
    else {
      const { yaw } = flyer
      cub.flyer.swoop(me.spot[0] + Math.sin(yaw) * 9, me.spot[1] + 2.4, me.spot[2] + Math.cos(yaw) * 9, flyer.velocity[0], 0, flyer.velocity[2], Math.max(0.25, 2.1 - t), me.dt, 60)
    }
    glide(0.4, 13, 0.7)
    Object.assign(wish, { power: 0.7, stars: 1, perk: 1, pupil: 1, brow: 1 })
    body.ahead(me.dt, Math.sin(t * 5.4) * 1, 0.1, 8)
  })
  me.sound('spark', 0.8, 1.2, 50)
  volt.shower(me.spot[0] + Math.sin(flyer.yaw) * 7, me.spot[1] + 0.5, me.spot[2] + Math.cos(flyer.yaw) * 7, 14, 6, 0.2)
  body.spring(9)
  me.roll()
  yield* hold(me, 2.4, (k, t) => {
    follow()
    cub.easy()
    Object.assign(cub.wish, { power: 1, ears: 1, fan: 1 })
    cub.flyer.join(me.spot[0] + Math.cos(t * 5) * 7, me.spot[1] + 3 + Math.sin(t * 5) * 3, me.spot[2] + Math.sin(t * 5) * 7, flyer.velocity[0], 0, flyer.velocity[2], flyer.yaw, me.dt, 1.3)
    cub.gaze(me.spot[0], me.spot[1], me.spot[2], 1)
    glide(k < 0.4 ? -1.4 : 0.6, 11, 0.7)
    Object.assign(wish, { power: 0.9, stars: 1, grin: 1, jaw: 0.3 + 0.2 * Math.sin(t * 14), lids: 0.4, perk: 0.2 })
    const { spot: at } = cub.flyer
    body.look(at[0], at[1], at[2], me.dt, 5)
  })
  me.tell('tag')
  cub.chirp = 1
  const size = cub.size
  const ox = near ? sx : hx
  const oz = near ? sz : hz
  yield* hold(me, 1.8, (k) => {
    follow()
    cub.easy()
    cub.wish.power = 1.1
    cub.size = size * (1 - ease(0.55, 1, k))
    cub.flyer.join(cub.flyer.spot[0] + ox * 8, cub.flyer.spot[1] + 6, cub.flyer.spot[2] + oz * 8, ox * 18, 13, oz * 18, cub.flyer.yaw, me.dt, 1)
    glide(1, 11, 0.7)
    Object.assign(wish, { power: 0.9, stars: 1, grin: 1, lids: 0.2 })
    const { spot: at } = cub.flyer
    body.look(at[0], at[1], at[2], me.dt, 5)
  })
  me.guest = null
  yield* settle(me)
  return true
}

function* greet(me: Self): Script {
  const { body, car, field } = me
  const { wish } = body
  const off = me.court
  if (!car.afloat || off < 118 || off > 330 || closing(me) < 1.5 || me.age - (greeted.get(me) ?? -1e4) < 260) return false
  const at = [0, 0, 0]
  const lead = (long: number) => {
    const { position } = car
    const dx = DOCK.x - position.x
    const dz = DOCK.z - position.z
    const far = Math.hypot(dx, dz) || 1
    const px = position.x - HEART.x
    const pz = position.z - HEART.z
    const r = Math.hypot(px, pz)
    const along = clamp(-(px * dx + pz * dz) / (far * far), 0, 1)
    const pass = Math.hypot(px + dx * along, pz + dz * along)
    if (pass > 84 || Math.abs(wrapAngle(Math.atan2(pz, px))) < 0.42) {
      at[0] = position.x + (dx / far) * long
      at[2] = position.z + (dz / far) * long
    } else {
      const turn = Math.atan2(pz, px)
      const next = turn - Math.sign(wrapAngle(turn - 0.07)) * Math.min(long / r, Math.abs(wrapAngle(turn - 0.07)))
      const wide = Math.max(104, r - long * 0.5)
      at[0] = HEART.x + Math.cos(next) * wide
      at[2] = HEART.z + Math.sin(next) * wide
    }
    return far
  }
  const away = () => Math.atan2(car.position.x - at[0], car.position.z - at[2])
  const open = (long: number) => {
    lead(long + 11)
    if (field.hits(at[0], 6.8, at[2], 6, 3)) return false
    lead(long)
    return !field.hits(at[0], 6.8, at[2], 6.5, 3)
  }
  if (![24, 30, 19, 36].some((long) => open(long + me.pace))) return false
  greeted.set(me, me.age)
  me.enter('greet')
  const start = 8
  yield* me.fold(at[0], start, at[2], away(), { standing: 0, speed: Math.max(7, me.pace) })
  me.sound('call', 1, 1.12, 44)
  me.tell('greet')
  let lost = 0
  let beck = 3
  let high = start
  let probe = 0
  let through = false
  let bias = 0
  const swing = () => {
    const { position } = car
    const dx = at[0] - position.x
    const dz = at[2] - position.z
    const size = Math.hypot(dx, dz)
    const off = Math.atan2(dx * -me.uz + dz * me.ux, dx * me.ux + dz * me.uz)
    const want = me.pace > 3 ? clamp(off, -0.32, 0.32) - off : 0
    bias += (want - bias) * damp(1.2, me.dt)
    const s = Math.sin(bias)
    const c = Math.cos(bias)
    const x = position.x + dx * c - dz * s
    const z = position.z + dx * s + dz * c
    if (size < 12 || field.hits(x, 6.8, z, 6, 3)) return
    at[0] = x
    at[2] = z
  }
  const guide = (_: number, t: number) => {
    if (++probe % 10 === 0 && me.pace > 3 && !open(27) && [40, 48, 56, 64].some((long) => long < lead(0) - 12 && open(long))) return (through = true)
    const far = lead(23)
    swing()
    const ux = at[0] - car.position.x
    const uz = at[2] - car.position.z
    const size = Math.hypot(ux, uz) || 1
    const pace = Math.max(5, me.pace)
    const vx = (ux / size) * pace
    const vz = (uz / size) * pace
    high += (6.5 + Math.sin(t * 1.1) * 0.8 - high) * damp(1.6, me.dt)
    body.flyer.join(at[0] - (uz / size) * Math.sin(t * 0.6) * 3, high, at[2] + (ux / size) * Math.sin(t * 0.6) * 3, vx, 0, vz, Math.atan2(-vx, -vz), me.dt, 0.75)
    const back = t % 5 > 2.8
    Object.assign(wish, { power: 0.75, stars: 1, perk: back ? 1 : 0.2, grin: 0.8, pupil: back ? 1 : 0.6, tilt: back ? 0.3 : 0 })
    if (back) me.watch(5, 1)
    else body.ahead(me.dt)
    beck -= me.dt
    if (beck < 0 && back) {
      beck = me.dice(5, 8)
      me.sound('purr', 0.95, 1.25, 34)
    }
    lost = me.pace < 1.5 || me.gap > 80 ? lost + me.dt : 0
    if (lost > 9 || !car.afloat) return true
    return far < 27
  }
  let came = yield* hold(me, 55, guide)
  for (let i = 0; i < 4 && through; i++) {
    through = false
    yield* me.fold(at[0], 7.5, at[2], away(), { standing: 0, speed: Math.max(6, me.pace) })
    high = 7.5
    came = yield* hold(me, 40, guide)
  }
  if (came && lost < 9) {
    const { volt } = me
    const hx = DOCK.x - 4
    const hz = DOCK.z - 14
    yield* hold(me, 2.4, (k, t) => {
      me.hover(hx, 8 + Math.sin(t * 2.4) * 0.5, hz, 0, 0, me.towards(car.position.x, car.position.z), 0.7)
      Object.assign(wish, { power: 1, flare: 0.7, stars: 1.2, bow: Math.sin(k * Math.PI), grin: 1, pupil: 1, perk: 1, lids: k > 0.45 && k < 0.62 ? 1 : 0 })
      me.watch(6)
    })
    volt.drops(hx, 9, hz, 12, 4, 0.4)
    me.sound('call', 0.95, 1.3, 40)
    me.tell('welcome')
  }
  yield* settle(me)
  return true
}

function* hall(me: Self): Script {
  const { body, car } = me
  const { flyer, wish } = body
  if (!indoors(me)) return false
  me.enter('hall')
  yield* me.fold(HEART.x, 43, HEART.z, me.dice(0, TAU), { standing: 0, speed: 6, climb: -2 })
  me.sound('call', 0.9, 1.05, 30)
  const way = me.random() < 0.5 ? 1 : -1
  let turn = Math.atan2(me.spot[2] - HEART.z, me.spot[0] - HEART.x)
  let r = 2
  const pace = 10.5
  yield* hold(me, 15, (k, t) => {
    r += (13 - r) * damp(1.1, me.dt)
    turn += ((way * pace) / Math.max(6, r)) * me.dt
    const low = clamp(car.position.y + 12, 20, 30)
    const y = lerp(42, low, ease(0, 0.35, k)) + (42 - low) * ease(0.8, 1, k)
    circle(me, turn, way, r * (1 - ease(0.85, 1, k) * 0.7), y, pace)
    Object.assign(wish, { power: 0.45 + 0.35 * Math.max(0, Math.sin(t * 0.9)), stars: 1.4, grin: 1, pupil: 1, perk: 0.8 })
    me.watch(4.5)
    return !indoors(me) && t > 4
  })
  me.tell('hall')
  yield* settle(me)
  return true
}

function* bathe(me: Self): Script {
  const { body, realm, car } = me
  const { flyer, wish } = body
  const { mist } = realm
  const off = me.court
  if (off < 92 || off > 260) return false
  let way = 1
  let r = 92
  let own = 0
  const open = () => {
    own = Math.atan2(car.position.z - HEART.z, car.position.x - HEART.x)
    way = Math.sign(wrapAngle(own - bearing(me))) || 1
    for (const closer of [24, 36, 50, 64]) {
      r = clamp(me.court - closer, 92, 220)
      for (let side = 0; side < 2; side++, way = -way) {
        let shut = false
        for (let along = -64; along <= 66 && !shut; along += 6) shut = me.field.hits(HEART.x + Math.cos(own + (way * along) / r) * r, along < -30 ? 9 : 5, HEART.z + Math.sin(own + (way * along) / r) * r, 4.6, 2.6)
        if (!shut) return true
      }
    }
    return false
  }
  if (!open()) return false
  me.enter('bathe')
  yield* outward(me, 34)
  if (!open()) {
    yield* settle(me)
    return true
  }
  let turn = own - way * (62 / r)
  let high = 13
  yield* me.fold(HEART.x + Math.cos(turn) * r, high, HEART.z + Math.sin(turn) * r, Math.atan2(Math.sin(turn) * way, -Math.cos(turn) * way), { standing: 0, speed: 18, climb: -1 })
  high = me.spot[1]
  const inner = () => {
    const room = me.court - 17
    if (r > room) r += (Math.max(88, room) - r) * damp(2, me.dt)
  }
  yield* hold(me, 4, () => {
    inner()
    turn += ((way * 18) / r) * me.dt
    high += clamp(5.5 - high, -7 * me.dt, 5 * me.dt)
    circle(me, turn, way, r, high, 18)
    Object.assign(wish, { power: 0.35, stars: 1, grin: 0.8, perk: 0.3 })
    me.watch(3.6, 0.8)
    return high < 6.5 && Math.abs(wrapAngle(own - turn)) * r < 34
  })
  let drip = 0
  const wing = [0, 0, 0]
  let deep = 0
  yield* hold(me, 3.4, (k) => {
    inner()
    turn += ((way * 16) / r) * me.dt
    deep = Math.sin(k * Math.PI) * ease(9, 15, me.gap)
    circle(me, turn, way, r, 4.2 - deep * 3.1 + 7 * (1 - ease(8, 14, me.gap)), 16, 1.1)
    Object.assign(wish, { power: 0.12, stars: 1.2, lids: 0.5, grin: 1, perk: -0.3, arch: -0.3 * deep })
    body.ahead(me.dt)
    drip -= me.dt
    if (drip > 0) return
    drip = 0.05
    const { velocity } = flyer
    for (const side of [1, -1]) {
      body.tip(side, wing)
      mist.ring(wing[0], 0, wing[2], 0.3, 2.6, 1.2)
      mist.drop(wing[0], 0.2, wing[2], velocity[0] * 0.4 + me.dice(-1, 1), me.dice(3, 6), velocity[2] * 0.4 + me.dice(-1, 1), 0.32, 1)
    }
    if (deep > 0.55) {
      mist.puff(me.spot[0], 0.3, me.spot[2], velocity[0] * 0.3 + me.dice(-3, 3), 2.4, velocity[2] * 0.3 + me.dice(-3, 3), 0.9, 0.8)
      mist.drop(me.spot[0], 0.4, me.spot[2], velocity[0] * 0.5 + me.dice(-3, 3), me.dice(4, 7), velocity[2] * 0.5 + me.dice(-3, 3), 0.4, 1.1)
    }
  })
  mist.burst(me.spot[0], 0, me.spot[2], 2, flyer.velocity[0] * 0.3, flyer.velocity[2] * 0.3)
  me.sound('splash', 1, 0.75, 50)
  me.tell('bathe')
  yield* settle(me)
  yield* shake(me, 'water')
  return true
}

const FANCIES: Fancy[] = [
  { name: 'greet', run: greet, keen: (me, off) => (me.car.afloat && off < 330 && off > 118 ? 9 : 0) },
  { name: 'hall', run: hall, keen: (me) => (indoors(me) ? 7 : 0) },
  { name: 'nap', run: nap, keen: (me, off) => (me.floor === me.bough ? 2 : off < 120 ? 0.7 : 1.1) },
  { name: 'rounds', run: rounds, keen: (_, off) => (off < 122 ? 0.25 : 2) },
  { name: 'tag', run: tag, keen: (_, off) => (off < HALL ? 0.2 : 1.5) },
  { name: 'crowning', run: crowning, keen: (me, off) => (me.realm.storm > 0.4 ? 3 : off > 70 ? 1.5 : 0.4) },
  { name: 'banter', run: banter, keen: (_, off) => (off > 66 && off < 190 ? 2.4 : 0) },
  { name: 'bathe', run: bathe, keen: (_, off) => (off > 92 && off < 260 ? 1.4 : 0) }
]

const lately = new WeakMap<Self, Map<string, number>>()

export function* home(me: Self): Script {
  const { wanted } = me
  me.wanted = ''
  const throne = me.throne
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
  if (body.fade >= 1 && (far > 250 || realm.hidden(seat.x, seat.y + 2, seat.z, 9))) {
    me.bed = low
    me.floor = low ? me.bough : me.blade
    me.begin(seat.x, seat.y + LOW, seat.z, seat.yaw, 1)
    if (!low) me.sit()
    body.fade = 0
  } else yield* settle(me)
  if (!wanted) yield* gaze(me)
  let last = ''
  const until = me.age + me.dice(70, 130)
  for (let round = 0; me.court < 460; round++) {
    const off = me.court
    let best: Fancy | null = null
    let most = 0
    for (const one of FANCIES) {
      const keen = one.keen(me, off)
      if (wanted ? one.name !== wanted : !keen || one.name === last) continue
      const rested = clamp((me.age - (seen.get(one.name) ?? -1e4)) / 150, 0.04, 1)
      const score = wanted ? 1 : keen * rested * (0.45 + me.random())
      if (score <= most) continue
      most = score
      best = one
    }
    if (!best) {
      yield* gaze(me)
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
    yield* gaze(me)
  }
  yield* perched(me, 0.3, () => {
    Object.assign(body.wish, { stand: 1, sit: 1 })
    body.ahead(me.dt)
  })
  if (me.gap < 420) yield* me.vanish()
  return true
}
