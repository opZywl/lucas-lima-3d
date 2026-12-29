import { Vector3 } from 'three/webgpu'
import type { Body, Leg } from './body.ts'
import type { Clip } from './clip.ts'
import { bump, ease, hold, TAU, track, wave } from './curves.ts'
import { plant } from './gaits.ts'
import type { Manner } from './quadruped.ts'
import { foldHind, straight } from './seat.ts'

export type ActId = 'wash' | 'shake' | 'stamp' | 'dig' | 'yawn' | 'scratch' | 'bark' | 'groom' | 'stretch' | 'pounce' | 'alert' | 'leap' | 'bleat' | 'butt' | 'bound' | 'freeze' | 'kick'
type Author = (body: Body, manner: Manner) => Clip

const once = (body: Body, name: ActId, seconds: number, pose: (t: number, size: number) => void) => body.record({ name, frames: Math.round(seconds * 30), seconds, loop: false, speed: 0 }, (t) => pose(t, body.joints[0].y))
const spot = new Vector3()

const seated = (body: Body, manner: Manner) => {
  const { pitch, drop, neck, head } = manner.sit!
  const front = body.legs.find((leg) => !leg.hind)!
  body.root.set(0, -drop, 0)
  body.turn('hips', pitch)
  body.turn('spine', -pitch * 0.14)
  body.turn('chest', -pitch * 0.26)
  body.turn('neck', neck)
  body.turn('head', head)
  body.solve()
  body.root.z = body.joints[front.bones[0]].z - body.wp[front.bones[0]].z
}

const behind = (body: Body, manner: Manner, leg: Leg) => foldHind(body, leg, manner.sit!.back ?? 0.42, manner.sit!.spread ?? 1.2, manner.sit!.toes ?? 1.25, manner.heel)

const shake: Author = (body, manner) =>
  once(body, 'shake', 1.6, (t, size) => {
    const force = hold(t, 0.04, 0.22, 0.62, 0.96)
    const beat = (lag: number) => Math.sin((t * 8.5 - lag) * TAU) * force
    const low = hold(t, 0, 0.12, 0.7, 1)
    body.root.set(beat(0.2) * 0.02 * size, -0.05 * size * low, 0)
    body.turn('hips', 0, beat(0.42) * 0.05, beat(0.34) * 0.17)
    body.turn('spine', 0, beat(0.3) * 0.05, beat(0.24) * 0.12)
    body.turn('chest', 0, 0, beat(0.14) * 0.14)
    body.turn('neck', -0.12 * low, beat(0.06) * 0.08, beat(0.06) * 0.24)
    body.turn('head', -0.1 * low, beat(0.1) * 0.12, beat(0) * 0.46)
    body.turn('belly', 0, 0, beat(0.46) * 0.22)
    for (const [ear, side] of [['earR', 1], ['earL', -1]] as const) body.turn(ear, 0, beat(0.25) * 0.35 * side, beat(0.22) * 0.75)
    manner.tail?.(body, t, 'still')
    body.add('tail1', 0, beat(0.5) * 0.5, beat(0.5) * 0.2)
    body.add('tail2', 0, beat(0.62) * 0.5)
    body.add('tail3', 0, beat(0.74) * 0.5)
    body.lids(hold(t, 0.02, 0.1, 0.8, 0.95))
    plant(body, (leg, target) => {
      target.x *= 1 + 0.14 * low
    })
  })

const stamp: Author = (body, manner) =>
  once(body, 'stamp', 2, (t, size) => {
    const up = track(t, [[0, 0], [0.08, 0], [0.24, 1], [0.32, 0.92], [0.37, 0], [0.5, 0], [0.62, 0.86], [0.69, 0.8], [0.74, 0], [1, 0]])
    const hit = bump(t, 0.4, 0.09) + bump(t, 0.77, 0.09) * 0.8
    body.root.set(-0.035 * size * hold(t, 0, 0.14, 0.76, 1), (up * 0.018 - hit * 0.03) * size, 0)
    body.turn('hips', up * 0.025 - hit * 0.02, 0, 0.02 * up)
    body.turn('chest', up * 0.03 - hit * 0.05, 0, 0.04 * up)
    body.turn('neck', up * 0.14 - hit * 0.2, 0.05 * up)
    body.turn('head', -up * 0.12 - hit * 0.1 + bump(t, 0.46, 0.1) * 0.12, 0, -0.04 * up)
    body.turn('earR', hit * 0.3)
    body.turn('earL', hit * 0.3)
    manner.tail?.(body, t, 'still')
    plant(body, (leg, target) => {
      if (leg.hind || leg.side < 0) return
      target.y += up * 0.3 * size
      target.z -= up * 0.09 * size
      return -up * 0.85
    })
  })

const dig: Author = (body, manner) =>
  once(body, 'dig', 2.6, (t, size) => {
    const on = hold(t, 0, 0.14, 0.84, 1)
    const turn = t * 5
    const cycle = turn - Math.floor(turn)
    const rake = cycle < 0.45 ? ease(0, 0.45, cycle) : 1 - ease(0.45, 1, cycle)
    const lift = cycle < 0.45 ? Math.sin((cycle / 0.45) * Math.PI) : 0
    body.root.set(-0.04 * size * on, -0.03 * size * on - 0.01 * size * bump(cycle, 0.6, 0.3) * on, 0)
    body.turn('hips', -0.03 * on)
    body.turn('chest', -0.12 * on, 0, 0.04 * on)
    body.turn('neck', -0.75 * on + 0.05 * lift * on, 0.1 * on)
    body.turn('head', -0.1 * on, 0.12 * on)
    manner.tail?.(body, t, 'still')
    plant(body, (leg, target) => {
      if (leg.hind || leg.side < 0) return
      target.y += lift * 0.2 * size * on
      target.z += (0.12 - rake * 0.42) * size * on
      return -lift * 0.7 * on
    })
  })

const yawn: Author = (body, manner) =>
  once(body, 'yawn', 3.4, (t, size) => {
    const open = hold(t, 0.14, 0.42, 0.62, 0.86)
    const rise = hold(t, 0.04, 0.4, 0.66, 1)
    body.root.set(0, 0.012 * size * rise, 0.02 * size * rise)
    body.turn('spine', 0.03 * rise)
    body.turn('chest', 0.05 * rise)
    body.turn('neck', 0.2 * rise)
    body.turn('head', 0.26 * open, 0.05 * rise, 0.07 * open + wave(t, 5) * 0.012 * open)
    body.turn('jaw', -0.62 * open - 0.12 * bump(t, 0.93, 0.05))
    body.turn('earR', 0.3 * open, 0, -0.35 * open)
    body.turn('earL', 0.3 * open, 0, 0.35 * open)
    body.lids(hold(t, 0.12, 0.34, 0.74, 0.94))
    manner.tail?.(body, t, 'still')
    plant(body)
  })

const scratch: Author = (body, manner) =>
  once(body, 'scratch', 2.8, (t, size) => {
    const on = hold(t, 0, 0.16, 0.84, 1)
    const kick = Math.sin(t * 2.8 * 7 * TAU) * hold(t, 0.14, 0.24, 0.74, 0.84)
    seated(body, manner)
    body.root.x += -0.07 * size * on
    body.add('hips', 0, 0, 0.16 * on)
    body.add('chest', 0, -0.1 * on, 0.1 * on)
    body.add('neck', -0.1 * on, -0.28 * on, -0.25 * on + kick * 0.02)
    body.add('head', 0.12 * on, -0.2 * on, -0.42 * on + kick * 0.05)
    body.lids(on * 0.85)
    manner.tail?.(body, t, 'down')
    body.solve()
    const ear = body.wp[body.rig.index('earR')]
    for (const leg of body.legs) {
      if (!leg.hind) straight(body, leg, leg.rest.z)
      else {
        behind(body, manner, leg)
        if (leg.side < 0 || on < 0.02) continue
        body.tip(leg, spot)
        const ground = spot.clone()
        spot.lerp(ear, on * 0.82)
        spot.x += (0.12 * size + kick * 0.02 * size) * on
        spot.y += (kick * 0.09 - 0.12) * size * on
        spot.z += kick * 0.06 * size * on
        ground.lerp(spot, on)
        body.reach(leg, spot, 0.5 * on + kick * 0.3, 0.9)
      }
    }
  })

const bark: Author = (body, manner) =>
  once(body, 'bark', 1.1, (t, size) => {
    const pop = bump(t, 0.2, 0.13) + bump(t, 0.58, 0.13) * 0.9
    const load = bump(t, 0.07, 0.08) + bump(t, 0.45, 0.08) * 0.8
    body.root.set(0, (pop * 0.045 - load * 0.05) * size, (pop * 0.05 - load * 0.03) * size)
    body.turn('hips', pop * 0.09 - load * 0.05)
    body.turn('chest', pop * 0.05)
    body.turn('neck', pop * 0.28 - load * 0.18)
    body.turn('head', pop * 0.1 + load * 0.05)
    body.turn('jaw', -0.52 * pop)
    body.turn('earR', -pop * 0.35)
    body.turn('earL', -pop * 0.35)
    manner.tail?.(body, t, 'still')
    plant(body, (leg, target) => {
      if (!leg.hind) target.y += Math.max(0, pop - 0.25) * 0.07 * size
    })
  })

const groom: Author = (body, manner) =>
  once(body, 'groom', 6, (t, size) => {
    const on = hold(t, 0.02, 0.1, 0.9, 1)
    const wipe = bump(t, 0.5, 0.075) + bump(t, 0.68, 0.075) + bump(t, 0.84, 0.06)
    const lick = Math.max(0, Math.sin(t * 6 * 2.4 * TAU)) * on * (1 - Math.min(1, wipe * 2))
    seated(body, manner)
    body.root.x += -0.05 * size * on
    body.add('hips', 0, 0, 0.05 * on)
    body.add('chest', 0, 0, 0.05 * on)
    body.add('neck', -0.42 * on - wipe * 0.16, -0.18 * on, 0)
    body.add('head', -0.2 * on + lick * 0.16 - wipe * 0.25, -0.16 * on, -0.12 * on - wipe * 0.32)
    body.turn('jaw', -0.22 * lick)
    body.lids(on * (0.55 + 0.45 * Math.min(1, wipe * 1.5)))
    manner.tail?.(body, t, 'down')
    body.solve()
    const head = body.rig.index('head')
    const mouth = new Vector3(...body.rig.tips.mouth).sub(body.joints[head]).applyQuaternion(body.wq[head]).add(body.wp[head])
    const ear = body.wp[body.rig.index('earR')]
    for (const leg of body.legs) {
      if (leg.hind) behind(body, manner, leg)
      else if (leg.side < 0 || on < 0.02) straight(body, leg, leg.rest.z)
      else {
        spot.copy(leg.rest).lerp(mouth, on)
        spot.x += 0.02 * size * on
        spot.y -= (0.06 + lick * 0.03) * size * on
        spot.lerp(ear, wipe * 0.8)
        spot.x += wipe * 0.06 * size
        spot.z -= wipe * 0.16 * size
        body.reach(leg, spot, -0.9 * on + wipe * 0.5, 0.35)
      }
    }
  })

const stretch: Author = (body, manner) =>
  once(body, 'stretch', 3.2, (t, size) => {
    const bow = hold(t, 0.05, 0.32, 0.56, 0.78)
    const after = bump(t, 0.86, 0.12)
    body.root.set(0, -0.1 * size * bow + 0.02 * size * after, 0.16 * size * bow - 0.05 * size * after)
    body.turn('hips', -0.34 * bow + wave(t, 6) * 0.006 * bow)
    body.turn('spine', -0.1 * bow + 0.05 * after)
    body.turn('chest', -0.05 * bow)
    body.turn('neck', 0.5 * bow + 0.1 * after)
    body.turn('head', 0.14 * bow)
    body.turn('jaw', -0.4 * hold(t, 0.34, 0.44, 0.52, 0.62))
    body.turn('earR', 0.25 * bow)
    body.turn('earL', 0.25 * bow)
    manner.tail?.(body, t, 'still')
    body.add('tail1', 0.35 * bow)
    body.lids(hold(t, 0.3, 0.42, 0.56, 0.7))
    plant(body, (leg, target) => {
      if (!leg.hind) target.z -= 0.52 * size * bow
      else target.z += 0.05 * size * bow
    })
  })

const pounce: Author = (body, manner) =>
  once(body, 'pounce', 2.6, (t, size) => {
    const stare = hold(t, 0.02, 0.16, 0.4, 0.47)
    const coil = hold(t, 0.32, 0.43, 0.44, 0.49)
    const fly = Math.min(1, Math.max(0, (t - 0.47) / 0.25))
    const arc = 4 * fly * (1 - fly)
    const dive = ease(0.2, 0.92, fly) * (1 - ease(0.74, 0.86, t))
    const rise = hold(t, 0.44, 0.52, 0.55, 0.64)
    const land = bump(t, 0.76, 0.06)
    const nose = hold(t, 0.7, 0.75, 0.86, 0.96)
    body.root.set(0, (arc * 1.9 - coil * 0.24 - land * 0.16 - nose * 0.05) * size, 0.1 * size * coil)
    body.turn('hips', 0.62 * rise - 0.95 * dive * Math.min(1, arc * 2.4) - 0.16 * nose + 0.06 * coil)
    body.turn('spine', -0.18 * dive * arc - 0.1 * coil)
    body.turn('chest', -0.12 * dive * arc)
    body.turn('neck', -0.36 * stare - 0.5 * nose - 0.2 * arc * dive, wave(t, 7) * 0.05 * stare)
    body.turn('head', -0.24 * stare - 0.2 * nose + 0.12 * coil, 0, wave(t, 3.5) * 0.1 * stare)
    body.turn('earR', -0.35 * stare)
    body.turn('earL', -0.35 * stare)
    manner.tail?.(body, t, 'still')
    body.add('tail1', 0.5 * rise - 0.35 * dive * arc + 0.4 * nose, wave(t, 6) * 0.12 * stare)
    body.solve()
    const free = Math.min(1, arc * 3)
    for (const leg of body.legs) {
      const joint = body.wp[leg.bones[0]]
      spot.copy(leg.rest)
      if (free > 0) {
        const tuck = leg.hind ? 0.62 + 0.3 * rise : 0.6 + 0.36 * ease(0.45, 0.95, fly)
        const reach = (leg.lengths[0] + leg.lengths[1] + leg.foot.length() * 0.7) * tuck
        const lean = leg.hind ? 0.62 * rise + 0.45 * (1 - rise) : -0.2 - 0.5 * ease(0.5, 1, fly)
        spot.lerp(new Vector3(leg.rest.x, joint.y - reach * Math.cos(lean), joint.z + reach * Math.sin(lean)), free)
      }
      body.reach(leg, spot, free * (leg.hind ? -0.9 : -0.5 + 0.5 * fly))
    }
  })

const alert: Author = (body, manner) =>
  body.record({ name: 'alert', frames: 60, seconds: 5, loop: true, speed: 0 }, (phase) => {
    const size = body.joints[0].y
    const breath = wave(phase, 5)
    body.root.set(wave(phase, 1) * 0.012 * size, 0.06 * size + breath * 0.004 * size, -0.2 * size)
    body.turn('hips', 1.16 + wave(phase, 2, 0.2) * 0.012)
    body.turn('spine', 0.1)
    body.turn('chest', 0.06 + breath * 0.014)
    body.turn('neck', -0.44 + wave(phase, 1, 0.2) * 0.03, wave(phase, 1) * 0.12)
    body.turn('head', -0.74, wave(phase, 1, 0.1) * 0.22, wave(phase, 2, 0.3) * 0.04)
    manner.tail?.(body, phase, 'still')
    body.solve()
    for (const leg of body.legs) {
      if (leg.hind) {
        straight(body, leg, leg.rest.z)
        continue
      }
      const joint = body.wp[leg.bones[0]]
      spot.set(leg.rest.x * 0.8, joint.y - 0.42 * size, joint.z - (0.3 + wave(phase, 2, leg.side * 0.1) * 0.01) * size)
      body.reach(leg, spot, -1.15)
    }
  })

const wash: Author = (body, manner) =>
  once(body, 'wash', 4.4, (t, size) => {
    const on = hold(t, 0.02, 0.14, 0.86, 1)
    const rub = 0.5 + 0.5 * Math.sin((t * 11 - 0.25) * TAU)
    const down = ease(0, 1, rub)
    body.root.set(0, 0.05 * size * on, -0.12 * size * on)
    body.turn('hips', 0.62 * on)
    body.turn('chest', 0.05 * on)
    body.turn('neck', -0.34 * on - down * 0.07 * on, wave(t, 2) * 0.1 * on)
    body.turn('head', -0.5 * on - down * 0.14 * on, 0, wave(t, 3) * 0.12 * on)
    body.lids(on * 0.9)
    for (const [ear, sign] of [['earR', 1], ['earL', -1]] as const) body.turn(ear, on * (0.3 + down * 0.25), 0, sign * 0.1 * on)
    manner.tail?.(body, t, 'still')
    body.solve()
    const head = body.rig.index('head')
    const face = new Vector3(...body.rig.tips.mouth).sub(body.joints[head]).applyQuaternion(body.wq[head]).add(body.wp[head])
    for (const leg of body.legs) {
      if (leg.hind) {
        straight(body, leg, leg.rest.z)
        continue
      }
      spot.copy(face)
      spot.x = leg.side * 0.16 * size
      spot.y += (0.16 - down * 0.34) * size
      spot.z += (0.1 - down * 0.14) * size
      spot.lerp(leg.rest, 1 - on)
      body.reach(leg, spot, -1.3 * on, 0.5)
    }
  })

const leap: Author = (body, manner) =>
  once(body, 'leap', 0.95, (t, size) => {
    const coil = hold(t, 0, 0.16, 0.18, 0.3)
    const fly = Math.min(1, Math.max(0, (t - 0.22) / 0.46))
    const arc = 4 * fly * (1 - fly)
    const land = bump(t, 0.76, 0.12)
    body.root.set(0, (arc * 0.62 - coil * 0.16 - land * 0.14) * size, 0)
    body.turn('hips', 0.14 * Math.cos(fly * Math.PI) * arc - 0.03 * land, 0, 0.05 * arc)
    body.turn('spine', -0.1 * arc)
    body.turn('chest', -0.05 * land)
    body.turn('neck', 0.2 * arc - 0.22 * land - 0.14 * coil)
    body.turn('head', 0.05 * arc - 0.1 * land)
    body.turn('belly', -0.12 * arc + 0.2 * land)
    body.turn('earR', 0.5 * (1 - 2 * fly) * arc)
    body.turn('earL', 0.5 * (1 - 2 * fly) * arc)
    manner.tail?.(body, t, 'move')
    body.solve()
    for (const leg of body.legs) {
      const joint = body.wp[leg.bones[0]]
      const free = Math.min(1, arc * 4)
      const reach = (joint.y - body.root.y - arc * 0.04 * size) * 0.93
      spot.copy(leg.rest)
      spot.lerp(new Vector3(leg.rest.x, joint.y - reach, leg.rest.z + (leg.hind ? 0.12 : -0.05) * size), free)
      body.reach(leg, spot, -0.45 * arc)
    }
  })

const bleat: Author = (body, manner) =>
  once(body, 'bleat', 1.5, (t, size) => {
    const on = hold(t, 0.04, 0.2, 0.74, 0.95)
    const shiver = Math.sin(t * 15 * TAU) * on
    body.root.set(0, 0.015 * size * on, -0.05 * size * on)
    body.turn('hips', -0.03 * on)
    body.turn('chest', 0.05 * on, 0, shiver * 0.012)
    body.turn('neck', 0.16 * on - bump(t, 0.08, 0.08) * 0.2)
    body.turn('head', 0.2 * on, 0, shiver * 0.03)
    body.turn('jaw', -(0.27 + shiver * 0.09) * on)
    body.turn('earR', 0.1 * on, 0, -0.3 * on)
    body.turn('earL', 0.1 * on, 0, 0.3 * on)
    body.lids(on * 0.55)
    manner.tail?.(body, t, 'still')
    plant(body)
  })

const butt: Author = (body, manner) =>
  once(body, 'butt', 1.9, (t, size) => {
    const rear = hold(t, 0.06, 0.3, 0.36, 0.46)
    const drive = hold(t, 0.36, 0.47, 0.5, 0.72)
    const jolt = bump(t, 0.5, 0.07)
    const daze = Math.sin((t - 0.55) * 7 * TAU) * hold(t, 0.55, 0.64, 0.78, 0.96)
    body.root.set(0, (0.12 * rear - 0.1 * drive - 0.05 * jolt) * size, (0.3 * rear - 0.55 * drive + 0.32 * jolt) * size)
    body.turn('hips', 0.72 * rear - 0.1 * drive)
    body.turn('spine', 0.06 * rear)
    body.turn('chest', 0.05 * rear - 0.16 * drive)
    body.turn('neck', -0.5 * rear - 0.72 * drive, 0, daze * 0.12)
    body.turn('head', -0.62 * rear - 0.66 * drive, 0, daze * 0.26)
    body.turn('earR', 0.4 * drive + 0.2 * rear)
    body.turn('earL', 0.4 * drive + 0.2 * rear)
    body.lids(hold(t, 0.42, 0.48, 0.56, 0.66))
    manner.tail?.(body, t, 'still')
    body.solve()
    for (const leg of body.legs) {
      spot.copy(leg.rest)
      if (leg.hind) spot.z += 0.08 * size * (rear - drive)
      else {
        const joint = body.wp[leg.bones[0]]
        spot.lerp(new Vector3(leg.rest.x, joint.y - 0.5 * size, joint.z - 0.34 * size), rear)
        spot.z -= 0.34 * size * drive
      }
      body.reach(leg, spot, leg.hind ? 0 : -1.05 * rear)
    }
  })

const bound: Author = (body, manner) =>
  once(body, 'bound', 0.8, (t, size) => {
    const coil = hold(t, 0, 0.1, 0.12, 0.2)
    const rise = hold(t, 0.1, 0.22, 0.36, 0.58)
    const fall = hold(t, 0.5, 0.72, 0.82, 0.92)
    const air = hold(t, 0.13, 0.26, 0.74, 0.86)
    const land = bump(t, 0.9, 0.1)
    body.root.set(0, (-0.2 * coil - 0.17 * land) * size, 0)
    body.turn('hips', 0.32 * rise - 0.36 * fall)
    body.turn('spine', 0.06 * rise - 0.12 * air)
    body.turn('chest', 0.04 * rise + 0.05 * fall)
    body.turn('neck', 0.12 * rise + 0.24 * fall - 0.3 * land - 0.1 * coil)
    body.turn('head', -0.12 * rise + 0.12 * fall)
    body.turn('earR', 0.5 * fall - 0.4 * rise)
    body.turn('earL', 0.5 * fall - 0.4 * rise)
    manner.tail?.(body, t, 'fast')
    body.solve()
    for (const leg of body.legs) {
      const joint = body.wp[leg.bones[0]]
      spot.copy(leg.rest)
      const long = leg.hind ? 0.92 * rise + 0.62 * (1 - rise) : 0.55 + 0.36 * fall
      const swing = leg.hind ? 0.62 * rise - 0.1 : -0.26 * rise - 0.38 * fall
      spot.lerp(new Vector3(leg.rest.x, joint.y - long * size * 0.92, joint.z + swing * size), air)
      body.reach(leg, spot, air * (leg.hind ? -0.8 * rise : -0.9 * (1 - fall)))
    }
  })

const freeze: Author = (body, manner) =>
  body.record({ name: 'freeze', frames: 72, seconds: 2.4, loop: true, speed: 0 }, (phase) => {
    const size = body.joints[0].y
    const shiver = wave(phase, 24)
    body.root.set(shiver * 0.007 * size, -0.035 * size, 0.03 * size)
    body.turn('hips', -0.02)
    body.turn('chest', 0.05)
    body.turn('neck', 0.3 + wave(phase, 1) * 0.02, wave(phase, 1, 0.2) * 0.08)
    body.turn('head', -0.06, wave(phase, 1, 0.1) * 0.1, shiver * 0.02)
    body.turn('jaw', -0.06 - Math.max(0, wave(phase, 12)) * 0.07)
    body.turn('earR', 0.42, 0, shiver * 0.05)
    body.turn('earL', 0.42, 0, -shiver * 0.05)
    body.turn('belly', 0, 0, shiver * 0.03)
    manner.tail?.(body, phase, 'fast')
    plant(body, (leg, target) => {
      target.x *= 1.28
      target.z += (leg.hind ? 0.09 : -0.07) * size
    })
  })

const kick: Author = (body, manner) =>
  body.record({ name: 'kick', frames: 60, seconds: 1.5, loop: true, speed: 0 }, (phase) => {
    const size = body.joints[0].y
    const beat = (cycles: number, shift = 0) => wave(phase, cycles, shift)
    body.root.set(0, 0, 0)
    body.turn('hips', -0.3 + beat(3) * 0.12, beat(2) * 0.16, beat(2, 0.2) * 0.12)
    body.turn('spine', -0.1, -beat(2, 0.1) * 0.14, 0)
    body.turn('chest', -0.12 + beat(3, 0.4) * 0.08, 0, beat(2, 0.5) * 0.1)
    body.turn('neck', 0.22 + beat(2, 0.3) * 0.2, beat(3, 0.1) * 0.24)
    body.turn('head', 0.18, beat(3, 0.3) * 0.26, beat(2, 0.1) * 0.2)
    body.turn('jaw', -0.17 - beat(4) * 0.1)
    body.turn('earR', 0.2, 0, -0.5 + beat(6) * 0.25)
    body.turn('earL', 0.2, 0, 0.5 - beat(6, 0.3) * 0.25)
    manner.tail?.(body, phase, 'fast')
    body.solve()
    for (const leg of body.legs) {
      const turn = (phase * 3 + (leg.hind ? 0.25 : 0) + (leg.side < 0 ? 0.5 : 0)) * TAU
      const joint = body.wp[leg.bones[0]]
      spot.set(leg.rest.x * 1.5, joint.y - (0.64 + Math.sin(turn) * 0.24) * size, joint.z + (Math.cos(turn) * 0.52 + (leg.hind ? 0.16 : -0.12)) * size)
      body.reach(leg, spot, -0.55 + Math.sin(turn + 0.8) * 0.75)
    }
  })

export const ACTS: Record<ActId, Author> = { wash, shake, stamp, dig, yawn, scratch, bark, groom, stretch, pounce, alert, leap, bleat, butt, bound, freeze, kick }
