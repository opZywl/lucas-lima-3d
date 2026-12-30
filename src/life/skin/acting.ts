import { rest } from '../../core/rest.ts'
import type { Animal } from '../mind/animal.ts'
import { clamp, follow, smooth, TAU } from '../mind/dice.ts'
import type { Speeds } from '../mind/mind.ts'
import type { RigData } from '../types.ts'
import { Body } from './body.ts'
import type { Clip } from './clip.ts'
import { clipsOf } from './clips.ts'
import { Puppet } from './puppet.ts'
import { Rig } from './rig.ts'

const FADES: Record<string, number> = { rest: 1.1, sit: 0.85, graze: 0.75, idle: 0.55, alert: 0.4, swim: 0.7 }
const FLICK = 0.24
const SLICE = 2

export class Show {
  readonly last: Float32Array
  readonly snap: Float32Array
  clip: Clip | null = null
  time = 0
  fade = 1
  length = 0.4
  motion = 0
  stride = 0
  row = -1
  seen = -9
  near = false
  flickR = 1
  flickL = 1
  nextR = 0
  nextL = 0
  blink = 1
  nextBlink = 0
  drowsy = 0
  shut = 0
  sheen = 0
  readonly tones: Float32Array

  constructor(bones: number, seed: number, tones: Float32Array = new Float32Array(0)) {
    this.tones = tones
    this.last = new Float32Array(4 + bones * 4)
    this.snap = new Float32Array(4 + bones * 4)
    this.stride = seed
    this.time = seed
    this.nextR = seed * 4
    this.nextL = 1 + seed * 5
    this.nextBlink = seed * 3
  }
}

export class Acting {
  readonly rig: Rig
  readonly puppet: Puppet
  readonly clips = new Map<string, Clip>()
  readonly gaits: Clip[] = []
  readonly speeds: Speeds
  #neck: number
  #head: number
  #jaw: number
  #spine: number
  #chest: number
  #hips: number
  #belly: number
  #ears: [number, number]
  #tail: [number, number, number]

  static async create(id: string, data: RigData) {
    const rig = new Rig(id, data)
    const body = new Body(rig)
    const clips: Clip[] = []
    body.sliced = true
    for (const clip of clipsOf(body)) {
      while (!body.work(performance.now() + SLICE)) await rest()
      clips.push(clip)
    }
    return new Acting(rig, clips)
  }

  constructor(rig: Rig, clips: Clip[]) {
    this.rig = rig
    this.puppet = new Puppet(rig)
    for (const clip of clips) this.clips.set(clip.name, clip)
    for (const name of ['walk', 'trot', 'run']) this.gaits.push(this.clips.get(name)!)
    this.speeds = this.gaits.map((clip) => clip.speed) as unknown as Speeds
    const at = (name: string) => rig.index(name)
    this.#neck = at('neck')
    this.#head = at('head')
    this.#jaw = at('jaw')
    this.#spine = at('spine')
    this.#chest = at('chest')
    this.#hips = at('hips')
    this.#belly = at('belly')
    this.#ears = [at('earR'), at('earL')]
    this.#tail = [at('tail1'), at('tail2'), at('tail3')]
  }

  pose(a: Animal, show: Show, dt: number, time: number) {
    const { puppet, clips } = this
    const clip = clips.get(a.act ?? (a.afloat ? 'swim' : a.still)) ?? clips.get('idle')!
    if (clip !== show.clip) {
      if (show.clip) {
        show.snap.set(show.last)
        show.fade = 0
        show.length = a.mode === 'flee' ? 0.16 : a.act ? 0.28 : show.clip.name === 'rest' ? 0.95 : (FADES[clip.name] ?? 0.45)
        show.time = clip.loop ? a.random() : 0
      }
      show.clip = clip
    }
    const hurry = clip.name === 'swim' ? 0.42 + a.speed * 1.3 : a.tempo
    show.time += (dt / clip.seconds) * hurry
    if (clip.loop) show.time -= Math.floor(show.time)
    else if (show.time >= 1) {
      show.time = 1
      if (a.act === clip.name) a.clock = 0
    }
    puppet.play(clip, show.time)
    this.#travel(a, show, dt)
    if (show.fade < 1) {
      show.fade = Math.min(1, show.fade + dt / show.length)
      if (show.fade < 1) puppet.mix(show.snap, 1 - smooth(show.fade))
    }
    puppet.save(show.last)
    this.#feel(a, show, dt, time, clip)
    const lid = this.rig.lids[0].bone * 4
    show.shut = clamp((puppet.q[lid] * 2) / (puppet.q[lid + 3] || 1), 0, 1)
  }

  #travel(a: Animal, show: Show, dt: number) {
    const { gaits, puppet } = this
    const turning = a.speed < 0.12 ? Math.min(1, Math.abs(a.spin) * 0.8) : 0
    const moving = a.afloat || a.swims || a.loose ? 0 : a.speed > 0.06 ? 1 : turning > 0.25 ? turning : 0
    show.motion = follow(show.motion, moving, moving > show.motion ? (a.mode === 'flee' ? 16 : 7) : a.loose ? 18 : 5, dt)
    if (show.motion < 0.01) return
    const size = a.scale
    const speed = Math.max(a.speed / size, turning * gaits[0].speed * 0.55)
    let low = gaits[0]
    let high = gaits[1]
    let share = 0
    const [walk, trot, run] = gaits
    const first = walk.speed + (trot.speed - walk.speed) * 0.55
    const second = trot.speed + (run.speed - trot.speed) * 0.45
    if (speed < second) share = clamp((speed - walk.speed * 1.15) / (first - walk.speed * 1.15), 0, 1)
    else {
      low = trot
      high = run
      share = clamp((speed - second) / ((run.speed - second) * 0.55), 0, 1)
    }
    const a1 = low.speed * low.seconds
    const a2 = high.speed * high.seconds
    const lengthOf = a1 + (a2 - a1) * share
    const backward = a.id === 'crab' && a.aside < 0 ? -1 : 1
    show.stride += (speed / lengthOf) * dt * backward
    show.stride -= Math.floor(show.stride)
    const m = smooth(clamp(show.motion, 0, 1))
    const top = m * share
    if (share < 1) puppet.play(low, show.stride, (m * (1 - share)) / Math.max(1e-4, 1 - top))
    if (top > 0.002) puppet.play(high, show.stride, top)
  }

  #feel(a: Animal, show: Show, dt: number, time: number, clip: Clip) {
    const { puppet, rig } = this
    const { trait } = a
    const free = clip.name === 'groom' || clip.name === 'pounce' || clip.name === 'shake' ? 0 : a.act ? 0.4 : 1
    const yaw = a.gazeYaw * free
    const pitch = a.gazePitch * free
    const bend = clamp(a.spin, -2.5, 2.5) * Math.min(1, a.speed * 0.6)
    puppet.turn(this.#neck, pitch * 0.4, yaw * 0.44 + bend * 0.07, 0)
    puppet.turn(this.#head, pitch * 0.6, yaw * 0.56, -yaw * 0.1 + a.tilt)
    puppet.turn(this.#chest, 0, yaw * 0.07 + bend * 0.07, 0)
    puppet.turn(this.#spine, 0, bend * 0.08, -bend * 0.02 * Math.min(3, a.speed))

    if (trait.ears) {
      const back = a.mode === 'flee' ? 0.5 : a.watch * -0.16
      show.nextR -= dt * trait.ears
      show.nextL -= dt * trait.ears
      if (show.nextR < 0) {
        show.nextR = 0.4 + a.random() * 4.5
        show.flickR = 0
      }
      if (show.nextL < 0) {
        show.nextL = 0.4 + a.random() * 4.5
        show.flickL = 0
      }
      show.flickR = Math.min(1, show.flickR + dt / FLICK)
      show.flickL = Math.min(1, show.flickL + dt / FLICK)
      const right = Math.sin(show.flickR * Math.PI) * (1 - show.flickR * 0.3)
      const left = Math.sin(show.flickL * Math.PI) * (1 - show.flickL * 0.3)
      puppet.turn(this.#ears[0], back + right * 0.35, right * 0.45, -right * 0.5)
      puppet.turn(this.#ears[1], back + left * 0.35, -left * 0.45, left * 0.5)
    }

    const sleepy = clip.name === 'rest' || clip.name === 'swim' ? clamp(0.62 + Math.sin(time * 0.11 + a.homeX) * 0.75, 0.25, 1) * (1 - a.watch * 0.8) : 0
    show.drowsy = follow(show.drowsy, a.id === 'capybara' ? Math.max(sleepy, 0.22) : sleepy * 0.9, 1.6, dt)
    show.nextBlink -= dt
    if (show.nextBlink < 0) {
      show.nextBlink = 1.4 + a.random() * 4.6
      show.blink = 0
    }
    show.blink = Math.min(1, show.blink + dt / 0.2)
    const shut = Math.max(show.drowsy, Math.sin(show.blink * Math.PI) ** 0.7)
    if (shut > 0.01 && !a.act) for (const lid of rig.lids) puppet.turn(lid.bone, lid.axis[0] * lid.close * shut, lid.axis[1] * lid.close * shut, lid.axis[2] * lid.close * shut)

    if (trait.wag && this.#tail[0] >= 0) {
      const joy = a.joy * trait.wag * (a.mode === 'flee' ? 0 : 1) * (a.act === 'shake' ? 0 : 1)
      const beat = time * (a.id === 'dog' ? 3.2 + joy * 3 : 2.4) * TAU + a.homeX
      const wide = a.id === 'dog' ? 0.62 * joy : 0.3 * joy * Math.max(0, Math.sin(time * 0.9 + a.homeZ))
      puppet.turn(this.#tail[0], 0, Math.sin(beat) * wide, 0)
      puppet.turn(this.#tail[1], 0, Math.sin(beat - 0.75) * wide * 0.85, 0)
      puppet.turn(this.#tail[2], 0, Math.sin(beat - 1.5) * wide * 0.8, 0)
      if (joy > 0.4) puppet.turn(this.#hips, 0, -Math.sin(beat + 0.4) * wide * 0.1, 0)
    }

    if (a.heat > 0.02) {
      const pant = Math.sin(time * 3.4 * TAU + a.homeZ)
      if (a.id === 'dog') puppet.turn(this.#jaw, -a.heat * (0.24 + pant * 0.05), 0, 0)
      puppet.turn(this.#belly, a.heat * pant * 0.05, 0, 0)
    }
  }
}
