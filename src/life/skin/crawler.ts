import { Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import type { Body } from './body.ts'
import type { Clip } from './clip.ts'
import { bump, ease, TAU, wave } from './curves.ts'

interface Limb {
  hip: number
  knee: number
  rest: Vector3
  side: number
  order: number
  lengths: [number, number]
  frames: [Quaternion, Quaternion]
}

const matrix = new Matrix4()
const UP = new Vector3(0, 1, 0)

const frame = (along: Vector3) => {
  const z = along.clone().normalize()
  const x = new Vector3().crossVectors(UP, z).normalize()
  return new Quaternion().setFromRotationMatrix(matrix.makeBasis(x, new Vector3().crossVectors(z, x), z))
}

const limbsOf = (body: Body): Limb[] => {
  const { rig, joints } = body
  return ['A', 'B', 'C', 'D'].flatMap((tag, i) =>
    (['R', 'L'] as const).map((side) => {
      const hip = rig.index(`leg${tag}${side}`)
      const knee = rig.index(`toe${tag}${side}`)
      const rest = new Vector3(...rig.tips[`toe${tag}${side}`])
      return { hip, knee, rest, side: side === 'R' ? 1 : -1, order: (i + (side === 'R' ? 0 : 1)) % 2, lengths: [joints[hip].distanceTo(joints[knee]), joints[knee].distanceTo(rest)] as [number, number], frames: [frame(joints[knee].clone().sub(joints[hip])).invert(), frame(rest.clone().sub(joints[knee])).invert()] as [Quaternion, Quaternion] }
    })
  )
}

const step = (body: Body, limb: Limb, target: Vector3) => {
  const { hip, knee, lengths, frames } = limb
  const root = body.wq[0]
  const from = body.joints[hip].clone().sub(body.joints[0]).applyQuaternion(root).add(body.wp[0])
  const line = target.clone().sub(from)
  const [a, b] = lengths
  const reach = Math.min(line.length(), (a + b) * 0.995)
  line.normalize()
  const along = (a * a + reach * reach - b * b) / (2 * reach)
  const rise = Math.sqrt(Math.max(0, a * a - along * along))
  const lift = UP.clone().addScaledVector(line, -line.y).normalize()
  const bend = from.clone().addScaledVector(line, along).addScaledVector(lift, rise)
  const tip = from.clone().addScaledVector(line, reach)
  const upper = frame(bend.clone().sub(from)).multiply(frames[0])
  const lower = frame(tip.sub(bend)).multiply(frames[1])
  body.q[hip].copy(root).invert().multiply(upper)
  body.q[knee].copy(upper).invert().multiply(lower)
}

const settle = (body: Body, limbs: Limb[], move?: (limb: Limb, target: Vector3) => void) => {
  body.solve()
  for (const limb of limbs) {
    const target = limb.rest.clone()
    move?.(limb, target)
    step(body, limb, target)
  }
}

const claws = (body: Body, phase: number, lift: number, open: number, spread = 0) => {
  for (const [side, sign] of [['R', 1], ['L', -1]] as const) {
    const own = phase + (sign > 0 ? 0 : 0.37)
    body.turn(`arm${side}`, lift * 0.55 + wave(own, 1) * 0.04, sign * (-spread * 0.6), sign * lift * 0.25)
    body.turn(`elbow${side}`, lift * 0.6 + wave(own, 1, 0.2) * 0.05, sign * (-spread + wave(own, 2, 0.1) * 0.04))
    body.turn(`pin${side}`, lift * 0.25, wave(own, 1, 0.4) * 0.05)
    body.turn(`nip${side}`, open * (0.12 + 0.16 * Math.max(0, wave(own, 2))))
  }
}

const eyes = (body: Body, phase: number, down = 0) => {
  body.turn('stalkR', -down + wave(phase, 2) * 0.06, 0, -wave(phase, 1, 0.3) * 0.08 - down * 0.4)
  body.turn('stalkL', -down + wave(phase, 2, 0.2) * 0.06, 0, wave(phase, 1, 0.1) * 0.08 + down * 0.4)
}

const scuttle = (body: Body, limbs: Limb[], name: string, seconds: number, speed: number, height: number): Clip =>
  body.record({ name, frames: 24, seconds, loop: true, speed }, (phase) => {
    const travel = speed * seconds
    const duty = 0.56
    const fast = ease(0.3, 2, speed)
    body.root.set(wave(phase, 2, 0.1) * 0.004, 0.008 + Math.abs(wave(phase, 1)) * 0.012 + fast * 0.006, 0)
    body.turn('hips', wave(phase, 1) * 0.03, wave(phase, 1, 0.2) * 0.05, -0.05 - fast * 0.08 + wave(phase, 2) * 0.03)
    claws(body, phase, 0.35 + fast * 0.35, 0.5, 0.1)
    eyes(body, phase, 0.1 * fast)
    settle(body, limbs, (limb, target) => {
      const own = phase + limb.order * 0.5 + (limb.side > 0 ? 0 : 0.06)
      const p = own - Math.floor(own)
      const reach = travel * duty
      if (p < duty) target.x += reach * (0.5 - p / duty)
      else {
        const u = (p - duty) / (1 - duty)
        target.x += reach * (ease(0, 1, u) - 0.5)
        target.y += Math.sin(Math.PI * u) * height
      }
      target.x -= limb.side * 0.012
    })
  })

export function* crawler(body: Body): Generator<Clip> {
  const limbs = limbsOf(body)
  yield body.record({ name: 'idle', frames: 60, seconds: 5, loop: true, speed: 0 }, (phase) => {
    body.root.set(wave(phase, 1) * 0.004, wave(phase, 3) * 0.0028, 0)
    body.turn('hips', wave(phase, 2, 0.1) * 0.016, 0, wave(phase, 1, 0.2) * 0.02)
    claws(body, phase, 0.12, 0.6)
    eyes(body, phase)
    settle(body, limbs, (limb, target) => {
      const tap = bump(phase, 0.2 + limb.order * 0.35 + (limb.side > 0 ? 0 : 0.17), 0.035)
      target.y += tap * 0.022
      target.x += tap * 0.008 * limb.side
    })
  })
  yield scuttle(body, limbs, 'walk', 0.42, 0.34, 0.028)
  yield scuttle(body, limbs, 'trot', 0.24, 0.95, 0.034)
  yield scuttle(body, limbs, 'run', 0.16, 2, 0.04)
  yield body.record({ name: 'graze', frames: 72, seconds: 4.6, loop: true, speed: 0 }, (phase) => {
    body.root.set(wave(phase, 1) * 0.004, -0.016 + wave(phase, 2) * 0.003, 0)
    body.turn('hips', -0.1 + wave(phase, 2) * 0.02, wave(phase, 1) * 0.04, wave(phase, 1, 0.2) * 0.03)
    eyes(body, phase, 0.08)
    for (const [side, sign, shift] of [['R', 1, 0], ['L', -1, 0.5]] as const) {
      const p = (phase * 2 + shift) % 1
      const up = ease(0.3, 0.5, p) * (1 - ease(0.72, 0.95, p))
      body.turn(`arm${side}`, -0.03 + up * 0.32, sign * up * 0.25)
      body.turn(`elbow${side}`, -0.06 + up * 0.5, sign * (0.05 + up * 0.85))
      body.turn(`pin${side}`, -0.34 + up * 0.5, sign * up * 0.35)
      body.turn(`nip${side}`, 0.32 * bump(p, 0.12, 0.12) + 0.05)
    }
    settle(body, limbs)
  })
  yield body.record({ name: 'wave', frames: 60, seconds: 2.6, loop: true, speed: 0 }, (phase) => {
    const beat = wave(phase, 2)
    body.root.set(beat * 0.014, 0.018 + Math.abs(beat) * 0.012, 0.008)
    body.turn('hips', 0.2, beat * 0.06, -beat * 0.09)
    eyes(body, phase)
    for (const [side, sign] of [['R', 1], ['L', -1]] as const) {
      const own = 0.5 + 0.5 * Math.sin(phase * 2 * TAU + (sign > 0 ? 0 : 0.9))
      body.turn(`arm${side}`, 0.75 + own * 0.35, -sign * 0.25, sign * 0.3)
      body.turn(`elbow${side}`, 0.8 + own * 0.5, -sign * (0.55 - own * 0.75))
      body.turn(`pin${side}`, 0.25, sign * own * 0.3)
      body.turn(`nip${side}`, 0.35 * (1 - own))
    }
    settle(body, limbs)
  })
  yield body.record({ name: 'rest', frames: 48, seconds: 6, loop: true, speed: 0 }, (phase) => {
    body.root.set(0, -0.036 + wave(phase, 2) * 0.0022, 0)
    body.turn('hips', wave(phase, 2) * 0.01)
    claws(body, phase * 0, 0.02, 0.1, -0.4)
    eyes(body, phase, 0.55)
    settle(body, limbs, (limb, target) => target.set(target.x * 0.86, target.y, target.z * 0.9))
  })
}
