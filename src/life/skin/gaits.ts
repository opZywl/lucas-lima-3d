import { Vector3 } from 'three/webgpu'
import type { Body, Leg } from './body.ts'
import type { Clip } from './clip.ts'
import { TAU } from './curves.ts'

export interface Gait {
  name: string
  seconds: number
  speed: number
  duty: [number, number]
  phase: [number, number, number, number]
  lift: [number, number]
  bounce: number
  rock: number
  sway: number
  roll: number
  flex: number
  nod: number
  crouch: number
  neck: number
  tail: number
  curl: [number, number]
  heel: [number, number]
  share?: number
  gather?: number
  narrow?: number
}

const G = 9.8
const N = 96
const wrap = (x: number) => x - Math.floor(x)
const ease = (x: number) => x * x * (3 - 2 * x)

const twice = (force: number[], dt: number) => {
  const flat = (v: number[]) => {
    const mean = v.reduce((a, b) => a + b, 0) / N
    return v.map((x) => x - mean)
  }
  const sum = (v: number[]) => {
    let total = 0
    return v.map((x, i) => (total += (x + v[(i + N - 1) % N]) * 0.5 * dt))
  }
  return flat(sum(flat(sum(flat(force)))))
}

const read = (curve: number[], phase: number) => {
  const at = wrap(phase) * N
  const i = Math.floor(at)
  return curve[i] * (1 - at + i) + curve[(i + 1) % N] * (at - i)
}

const load = (s: number, hind: boolean) => Math.sin(Math.PI * Math.pow(s, hind ? 1.15 : 0.88))

export interface Carriage {
  length: number
  hip: number
  ride: number
}

export const carriageOf = (body: Body): Carriage => {
  const front = body.legs.find((leg) => !leg.hind)!
  const hind = body.legs.find((leg) => leg.hind)!
  return { length: hind.rest.z - front.rest.z, hip: body.joints[0].y, ride: body.joints[hind.bones[0]].y }
}

export function footfall(gait: Gait, leg: Leg, phase: number) {
  const order = leg.hind ? (leg.side < 0 ? 0 : 2) : leg.side < 0 ? 1 : 3
  const p = wrap(phase - gait.phase[order])
  const duty = gait.duty[leg.hind ? 1 : 0]
  return p < duty ? { stance: true, s: p / duty } : { stance: false, s: (p - duty) / (1 - duty) }
}

const swing = (u: number, from: number, to: number, pull: number) => {
  const u2 = u * u
  const u3 = u2 * u
  return from * (2 * u3 - 3 * u2 + 1) + pull * (u3 - 2 * u2 + u) + to * (3 * u2 - 2 * u3) + pull * (u3 - u2)
}

export function stride(body: Body, gait: Gait, flab: number, style: (body: Body, phase: number, gait: Gait) => void = () => {}): Clip {
  const { legs } = body
  const { length } = carriageOf(body)
  const share = gait.share ?? 0.56
  const front: number[] = []
  const hind: number[] = []
  for (let i = 0; i < N; i++) {
    let f = 0
    let h = 0
    for (const leg of legs) {
      const { stance, s } = footfall(gait, leg, i / N)
      if (!stance) continue
      if (leg.hind) h += load(s, true)
      else f += load(s, false)
    }
    front.push(f)
    hind.push(h)
  }
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / N
  const mf = mean(front) || 1
  const mh = mean(hind) || 1
  const ff = front.map((v) => (v / mf) * share)
  const hh = hind.map((v) => (v / mh) * (1 - share))
  const dt = gait.seconds / N
  const height = twice(ff.map((v, i) => (v + hh[i] - 1) * G), dt)
  const inertia = 0.42 * length * length
  const pitch = twice(ff.map((v, i) => ((v * (1 - share) - hh[i] * share) * length * G) / inertia), dt)
  const travel = gait.speed * gait.seconds
  const target = new Vector3()
  const ratio = body.rig.box[4]

  return body.record({ name: gait.name, frames: 40, seconds: gait.seconds, loop: true, speed: gait.speed }, (phase) => {
    const lift = read(height, phase) * gait.bounce
    const tilt = read(pitch, phase) * gait.rock
    const side = Math.sin((phase - gait.phase[0] - gait.duty[1] / 2 + 0.25) * TAU)
    const front2 = Math.sin((phase - gait.phase[1] - gait.duty[0] / 2 + 0.25) * TAU)
    const flex = Math.sin((phase + (gait.gather ?? 0.27)) * TAU) * gait.flex
    body.root.set(-side * gait.sway, lift - gait.crouch, 0)
    body.turn('hips', tilt + flex * 0.8, side * gait.sway * 0.9, -side * gait.roll)
    body.turn('spine', -flex * 0.9, (front2 - side) * gait.sway * 0.8, (side - front2) * gait.roll * 0.4)
    body.turn('chest', -flex * 0.7, 0, (side - front2) * gait.roll * 0.6)
    const late = read(pitch, phase - 0.07) * gait.rock
    const dip = read(height, phase - 0.09) * gait.nod
    body.turn('neck', gait.neck - late * 0.45 + dip, 0, 0)
    body.turn('belly', read(height, phase - 0.12) * flab, 0, side * gait.roll * flab * 0.12)
    body.turn('head', -gait.neck * 0.8 - late * 0.4 - dip * 0.55, front2 * gait.sway * 0.4, 0)
    style(body, phase, gait)
    body.solve()
    for (const leg of legs) {
      const duty = gait.duty[leg.hind ? 1 : 0]
      const reach = travel * duty
      const { stance, s } = footfall(gait, leg, phase)
      const k = leg.hind ? 1 : 0
      const lead = leg.hind ? 0.46 : 0.54
      let z: number
      let y = 0
      let foot: number
      if (stance) {
        z = reach * (s - lead)
        const peel = Math.max(0, (s - 0.62) / 0.38)
        const land = Math.max(0, 1 - s / 0.16)
        foot = -gait.heel[k] * peel * peel + 0.16 * land
        y = gait.heel[k] * peel * peel * 0.02 * ratio
      } else {
        const pull = travel * (1 - duty)
        z = swing(s, reach * (1 - lead), -reach * lead, pull * 0.75)
        y = gait.lift[k] * Math.sin(Math.PI * Math.pow(s, 0.78)) ** 1.25
        const fold = Math.sin(Math.PI * Math.min(1, s * 1.18)) ** 1.2
        foot = -gait.heel[k] * (1 - ease(Math.min(1, s * 2.6))) - gait.curl[k] * fold + 0.16 * ease(Math.max(0, s * 4 - 3))
      }
      target.copy(leg.rest)
      target.z += z
      target.y += y
      target.x *= gait.narrow ?? 0.96 - Math.min(0.24, gait.speed * 0.045)
      body.reach(leg, target, foot)
    }
  })
}

export const plant = (body: Body, move?: (leg: Leg, target: Vector3) => number | void) => {
  body.solve()
  const target = new Vector3()
  for (const leg of body.legs) {
    target.copy(leg.rest)
    const pitch = move?.(leg, target) ?? 0
    body.reach(leg, target, pitch)
  }
}
