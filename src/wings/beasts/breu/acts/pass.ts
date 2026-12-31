import type { Quarry } from '../../../../hunt/pact.ts'
import { TAU, clamp, ease, lerp, wrapAngle } from '../../../math.ts'
import { M, NEVER, type Script, type Self } from '../self.ts'
import { hold, wash } from './sky.ts'

const BEHIND = 68
const PAST = 20
const CALL = 74
const OVER = 24
const LENS = 13
const MOST = 50
const GENTLE = 14
const SHORT = 84
const COUNT = 56
const SPLIT = 20
const FAST = 40
const BRAKE = 52
const CLIMB = 0.55
const SLIM = 5 * M
const DEPTH = 3.6 * M
const ASIDE = 0.35
const EDGE = 0.72
const TRIES = 4
const BEND = 0.42
const LOW = 0.34
const DIM = 0.35
const LONGEST = 11

export interface Ring {
  turn: number
  way: number
}

const px = new Float32Array(COUNT)
const pz = new Float32Array(COUNT)
const run = new Float32Array(COUNT)
const crest = new Float32Array(COUNT)

function lay(ax: number, az: number, dx: number, dz: number, straight: number, gx: number, gz: number, ex: number, ez: number) {
  const bx = ax + dx * straight
  const bz = az + dz * straight
  const bend = Math.hypot(gx - bx, gz - bz) * BEND
  for (let i = 0; i < COUNT; i++) {
    if (i <= SPLIT) {
      px[i] = ax + (dx * straight * i) / SPLIT
      pz[i] = az + (dz * straight * i) / SPLIT
    } else {
      const t = (i - SPLIT) / (COUNT - 1 - SPLIT)
      const u = 1 - t
      const [p, q, r, s] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
      px[i] = p * bx + q * (bx + dx * bend) + r * (gx - ex * bend) + s * gx
      pz[i] = p * bz + q * (bz + dz * bend) + r * (gz - ez * bend) + s * gz
    }
    run[i] = i ? run[i - 1] + Math.hypot(px[i] - px[i - 1], pz[i] - pz[i - 1]) : 0
  }
  return run[COUNT - 1]
}

export function* pass(me: Self, target: Quarry, ox: number, oz: number, high: number, round: number, pace: number, ring: Ring): Script {
  const { realm, body, car, field } = me
  const { flyer, wish } = body
  const { position, velocity } = car
  const { camera } = realm.ctx
  const { position: eye } = camera
  const sun = (realm.joined as any)?.engine?.sky?.sunDirection as { x: number; y: number; z: number } | undefined
  if (!sun || sun.y < LOW || realm.dark > DIM) return false
  const cx = position.x + (velocity.x * BEHIND) / FAST
  const cz = position.z + (velocity.z * BEHIND) / FAST
  const tx = target.x + ox
  const tz = target.z + oz
  if (Math.hypot(tx - cx, tz - cz) < SHORT) return false
  const cast = OVER / sun.y
  const calls = Math.abs(wrapAngle(Math.atan2(eye.x - target.x, eye.z - target.z) - realm.view)) > Math.atan(1 / camera.projectionMatrix.elements[0]) * EDGE
  const past = calls ? CALL : PAST
  let course = realm.view + clamp(wrapAngle(Math.atan2(cx - tx, cz - tz) - realm.view), -ASIDE, ASIDE)
  let [dx, dz, lean, mx, mz] = [0, 0, 0, 0, 0]
  const head = () => {
    dx = -Math.sin(course)
    dz = -Math.cos(course)
    lean = (sun.z * dx - sun.x * dz) * cast
    mx = cx + dx * past - dz * lean
    mz = cz + dz * past + dx * lean
  }
  head()
  for (let i = 0; calls && i < TRIES; i++) {
    course -= wrapAngle(Math.atan2(eye.x - mx, eye.z - mz) - realm.view)
    head()
  }
  const far = Math.hypot(tx - mx, tz - mz)
  const ex = (tx - mx) / far
  const ez = (tz - mz) / far
  const base = Math.max(position.y + OVER, eye.y + LENS)
  let long = 0
  const top = (side: number) => {
    long = lay(cx - dx * BEHIND - dz * lean, cz - dz * BEHIND + dx * lean, dx, dz, BEHIND + past, tx - ez * side * round, tz + ex * side * round, ex, ez)
    let most = 0
    for (let i = 0; i < COUNT; i++) {
      crest[i] = field.lowest(px[i], pz[i], SLIM, DEPTH, lerp(base, high, ease(BEHIND + past, long, run[i])))
      most = Math.max(most, crest[i])
    }
    return most - base
  }
  const side = Math.abs(lean) > 2 ? Math.sign(lean) : me.random() < 0.5 ? 1 : -1
  let rise = top(side)
  if (rise > GENTLE) {
    const other = top(-side)
    if (other > rise - 4) top(side)
    else rise = other
  }
  if (rise > MOST) return false
  for (let i = 1; i < COUNT; i++) crest[i] = Math.max(crest[i], crest[i - 1] - (run[i] - run[i - 1]) * CLIMB)
  for (let i = COUNT - 2; i >= 0; i--) crest[i] = Math.max(crest[i], crest[i + 1] - (run[i + 1] - run[i]) * CLIMB)
  if (!realm.hidden(px[0], crest[0], pz[0], 19 * M)) return false
  if (body.fade < 1 && flyer.spot[1] > NEVER + 1) yield* me.vanish()
  const at = [px[0], crest[0], pz[0]]
  let gone = 0
  let i = 0
  const seat = () => {
    while (i < COUNT - 2 && run[i + 1] < gone) i++
    const k = clamp((gone - run[i]) / (run[i + 1] - run[i]), 0, 1)
    const late = ease(0.2, 1, gone / long)
    at[0] = lerp(px[i], px[i + 1], k) + (target.x + ox - tx) * late
    at[1] = lerp(crest[i], crest[i + 1], k)
    at[2] = lerp(pz[i], pz[i + 1], k) + (target.z + oz - tz) * late
  }
  me.begin(at[0], at[1], at[2], course, 0, FAST)
  body.fade = 0
  body.extra.force = true
  flyer.haste = 1.7
  flyer.trusted = true
  me.alert(position.x + dx * 14, position.z + dz * 14, 14, 3)
  let beat = 0.3
  let washed = false
  let called = false
  yield* hold(me, LONGEST, () => {
    const [x, y, z] = at
    gone += lerp(pace, FAST, ease(0, BRAKE, long - gone)) * me.dt
    seat()
    const vx = (at[0] - x) / me.dt
    const vz = (at[2] - z) / me.dt
    flyer.join(at[0], at[1], at[2], vx, (at[1] - y) / me.dt, vz, Math.atan2(-vx, -vz), me.dt, 1.5)
    if (!washed && gone > BEHIND - 4) {
      washed = true
      wash(me)
      me.gust(0.9)
    }
    if (!called && gone > BEHIND + 16) {
      called = true
      me.roar(1, 0.94)
    }
    beat -= me.dt
    if (beat < 0) {
      beat = 0.8
      me.flap(1, 0.95)
    }
    const loud = called ? Math.sin(clamp((gone - BEHIND - 16) / 56, 0, 1) * Math.PI) : 0
    Object.assign(wish, { stand: 0, power: gone < BEHIND ? 0.25 : 0.9, hunt: 0.9, perk: -0.5, glow: 1.6, snarl: 0.5 + 0.5 * loud, jaw: loud })
    body.look(target.x, target.y + 3, target.z, me.dt, 5)
    me.brush()
    return gone >= long - 0.5
  })
  flyer.haste = 1
  flyer.trusted = false
  body.extra.force = false
  ring.turn = Math.atan2(flyer.spot[2] - target.z - oz, flyer.spot[0] - target.x - ox) % TAU
  ring.way = Math.cos(ring.turn) * ez - Math.sin(ring.turn) * ex > 0 ? 1 : -1
  return true
}
