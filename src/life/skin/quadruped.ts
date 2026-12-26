import { Vector3 } from 'three/webgpu'
import { ACTS, type ActId } from './acts.ts'
import type { Body } from './body.ts'
import type { Clip } from './clip.ts'
import { bump, TAU, wave } from './curves.ts'
import { plant, stride, type Gait } from './gaits.ts'
import { foldFront, foldHind, shoulderSlack, straight, type Fold } from './seat.ts'

export type TailMood = 'still' | 'move' | 'fast' | 'down' | 'flat'

export interface Manner {
  gaits: Gait[]
  breath: number
  flab?: number
  heel?: number
  graze?: { neck: number; chest: number; stoop?: number; step?: number; longer?: number; chew?: number; face?: number }
  rest?: { drop: number; pitch?: number; neck: number; head: number; front: Fold; forward?: number; back?: number; spread?: number; toes?: number; roll?: number }
  sit?: { pitch: number; drop: number; neck: number; head: number; back?: number; spread?: number; toes?: number }
  swim?: { neck: number; head: number }
  acts?: ActId[]
  tail?: (body: Body, phase: number, mood: TailMood) => void
  style?: (body: Body, phase: number, gait: Gait) => void
}

const lower = (body: Body, k: number, chest: number, stoop: number, longer: number, face: number) => {
  body.neck = Math.min(1, k) * longer
  body.turn('hips', -k * stoop)
  body.turn('chest', -k * chest)
  body.turn('neck', -k * 0.72)
  body.turn('head', k * face)
}

const mouthDown = (body: Body, amount: number, chest: number, stoop: number, longer: number, face: number, height: number) => {
  const { rig } = body
  const head = rig.index('head')
  const mouth = new Vector3(...rig.tips.mouth)
  const reach = new Vector3()
  let best = 0
  for (let step = 0; step <= 60; step++) {
    const k = (step / 60) * amount
    lower(body, k, chest, stoop, longer, face)
    body.solve()
    reach.copy(mouth).sub(body.joints[head]).applyQuaternion(body.wq[head]).add(body.wp[head])
    best = k
    if (reach.y < height) break
  }
  return best
}

const idle = (body: Body, manner: Manner): Clip =>
  body.record({ name: 'idle', frames: 72, seconds: 7.2, loop: true, speed: 0 }, (phase) => {
    const b = manner.breath
    const shift = wave(phase, 1)
    const size = body.joints[0].y
    body.root.set(shift * 0.032 * size * b, wave(phase, 3, 0.1) * 0.006 * size * b, wave(phase, 2, 0.3) * 0.01 * size * b)
    body.turn('hips', 0, shift * 0.018, -shift * 0.022)
    body.turn('spine', wave(phase, 3) * 0.008, -shift * 0.02, shift * 0.01)
    body.turn('chest', wave(phase, 3, 0.05) * 0.014, 0, shift * 0.012)
    body.turn('belly', wave(phase, 3) * 0.03)
    body.turn('neck', wave(phase, 3, 0.12) * 0.014 + bump(phase, 0.62, 0.16) * 0.06, wave(phase, 1, 0.2) * 0.05)
    body.turn('head', -bump(phase, 0.62, 0.18) * 0.05 + wave(phase, 2, 0.4) * 0.015, wave(phase, 1, 0.12) * 0.07, wave(phase, 1, 0.32) * 0.03)
    manner.tail?.(body, phase, 'still')
    plant(body)
  })

const graze = (body: Body, manner: Manner): Clip => {
  const { neck, chest, stoop = 0, step = 0, longer = 0, face = -0.1, chew: bite = 1 } = manner.graze!
  body.reset()
  const size = body.joints[0].y
  const low = mouthDown(body, neck, chest, stoop, longer, face, 0.05 * size)
  return body.record({ name: 'graze', frames: 96, seconds: 6.4, loop: true, speed: 0 }, (phase) => {
    const tug = bump(phase, 0.16, 0.05) + bump(phase, 0.37, 0.05) + bump(phase, 0.58, 0.05) + bump(phase, 0.83, 0.05)
    const sweep = wave(phase, 1, 0.1) * 0.16
    const chew = Math.max(0, wave(phase, 9)) * bite
    lower(body, low - tug * 0.09, chest, stoop, longer, face)
    body.root.set(wave(phase, 1) * 0.027 * size, 0, 0)
    body.add('neck', 0, sweep * 0.6, 0)
    body.add('head', tug * 0.12 + chew * 0.02, sweep * 0.6, wave(phase, 2) * 0.05)
    body.turn('jaw', -0.16 * chew * (1 - tug), wave(phase, 9, 0.25) * 0.05)
    body.add('hips', 0, 0, wave(phase, 1) * 0.02)
    body.turn('belly', wave(phase, 3) * 0.03)
    manner.tail?.(body, phase, 'still')
    plant(body, (leg, target) => {
      if (!leg.hind) target.z += (leg.side > 0 ? -step : step * 0.35) * size
    })
  })
}

const rest = (body: Body, manner: Manner): Clip => {
  const { drop, pitch = 0, neck, head, front, forward = 0, back = 0.5, spread = 1.15, toes = 1.25, roll = 0 } = manner.rest!
  return body.record({ name: 'rest', frames: 48, seconds: 6, loop: true, speed: 0 }, (phase) => {
    const breath = wave(phase, 2)
    body.root.set(0, -drop + breath * 0.003 * manner.breath, 0)
    body.turn('hips', pitch, 0, roll)
    body.turn('spine', breath * 0.012, 0, -roll * 0.3)
    body.turn('chest', -pitch * 0.4 + breath * 0.016, 0, -roll * 0.4)
    body.turn('belly', breath * 0.05)
    body.turn('neck', neck + wave(phase, 1, 0.2) * 0.02 - breath * 0.012, wave(phase, 1) * 0.04)
    body.turn('head', head + wave(phase, 1, 0.35) * 0.02, wave(phase, 1, 0.1) * 0.05, 0)
    manner.tail?.(body, phase, 'flat')
    body.solve()
    for (const leg of body.legs) leg.hind ? foldHind(body, leg, back, spread, toes, manner.heel) : foldFront(body, leg, front, forward)
  })
}

const sit = (body: Body, manner: Manner): Clip => {
  const { drop, neck, head, back = 0.42, spread = 1.2, toes = 1.25 } = manner.sit!
  let { pitch } = manner.sit!
  const front = body.legs.find((leg) => !leg.hind)!
  const pose = (breath: number) => {
    body.root.set(0, -drop + breath * 0.0015, 0)
    body.turn('hips', pitch)
    body.turn('spine', -pitch * 0.14 + breath * 0.008)
    body.turn('chest', -pitch * 0.26 + breath * 0.012)
  }
  body.reset()
  for (let i = 0; i < 40; i++) {
    pose(0)
    body.solve()
    if (shoulderSlack(body, front) > 0.004) break
    pitch *= 0.96
  }
  const shift = body.joints[front.bones[0]].z - body.wp[front.bones[0]].z
  return body.record({ name: 'sit', frames: 60, seconds: 6, loop: true, speed: 0 }, (phase) => {
    pose(wave(phase, 3))
    body.root.x = wave(phase, 1) * 0.004
    body.root.z = shift
    body.turn('neck', neck + wave(phase, 1, 0.2) * 0.03, wave(phase, 1) * 0.06)
    body.turn('head', head, wave(phase, 1, 0.12) * 0.08, wave(phase, 1, 0.4) * 0.05)
    manner.tail?.(body, phase, 'down')
    body.solve()
    for (const leg of body.legs) leg.hind ? foldHind(body, leg, back, spread, toes, manner.heel) : straight(body, leg, leg.rest.z)
  })
}

const swim = (body: Body, manner: Manner): Clip => {
  const { neck, head } = manner.swim!
  return body.record({ name: 'swim', frames: 40, seconds: 1.3, loop: true, speed: 0.5 }, (phase) => {
    body.root.set(wave(phase) * 0.012, wave(phase, 2) * 0.008, 0)
    body.turn('hips', 0.05 + wave(phase, 2, 0.1) * 0.015, wave(phase) * 0.05, wave(phase, 1, 0.2) * 0.05)
    body.turn('chest', 0, -wave(phase) * 0.05, 0)
    body.turn('neck', neck - wave(phase, 2, 0.1) * 0.015, wave(phase, 1, 0.3) * 0.02)
    body.turn('head', head, 0, 0)
    manner.tail?.(body, phase, 'move')
    body.solve()
    const target = new Vector3()
    for (const leg of body.legs) {
      const own = phase + (leg.hind ? 0.25 : 0) + (leg.side < 0 ? 0.5 : 0)
      const a = own * TAU
      target.copy(leg.rest)
      target.y += 0.07 + Math.sin(a) * 0.055
      target.z += Math.cos(a) * 0.11 + (leg.hind ? 0.09 : -0.03)
      body.reach(leg, target, -0.7 + Math.sin(a + 0.8) * 0.55)
    }
  })
}

export function* quadruped(body: Body, manner: Manner): Generator<Clip> {
  yield idle(body, manner)
  for (const gait of manner.gaits) {
    yield stride(body, gait, manner.flab ?? 0, (b, phase, g) => {
      manner.tail?.(b, phase, g.name === 'run' ? 'fast' : 'move')
      manner.style?.(b, phase, g)
    })
  }
  if (manner.graze) yield graze(body, manner)
  if (manner.rest) yield rest(body, manner)
  if (manner.sit) yield sit(body, manner)
  if (manner.swim) yield swim(body, manner)
  for (const act of manner.acts ?? []) yield ACTS[act](body, manner)
}
