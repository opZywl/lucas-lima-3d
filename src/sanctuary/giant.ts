import { BREATH, DEG, TAU, clamp, damp, dice, mix, smooth, wrap, type Plan } from './plan.ts'
import { Spine } from './spine.ts'

export type Act = 'sleep' | 'peek' | 'glare' | 'answer' | 'roar' | 'lift' | 'hold' | 'lower'
export type Cue = 'eye' | 'grunt' | 'answer' | 'inhale' | 'roar' | 'rise' | 'top' | 'down' | 'rest'

export const LIFTED = { x: 58, y: 31.6, z: -15, yaw: 78 * DEG, sag: 1 }
const ROARING = { x: 59, y: 25.4, z: -13, sag: 0.8 }
const RISE = 8.5
const STAY = 24
const EVERY = 300
const RING = { from: 58, reach: 215, speed: 30 }

export interface Ring {
  radius: number
  reach: number
  speed: number
  tall: number
  born: number
  live: boolean
}

export const strength = (ring: Ring) => (ring.live ? smooth(0, 14, ring.radius - RING.from) * (1 - smooth(ring.reach * 0.66, ring.reach, ring.radius)) : 0)
export const breadth = (ring: Ring) => 5 + ring.tall * 2.2

export function crest(ring: Ring, far: number) {
  if (!ring.live) return 0
  const band = (far - ring.radius) / breadth(ring)
  if (band <= -1 || band >= 1) return 0
  return Math.max(0, smooth(-1, 0.35, band) * smooth(1, 0.42, band) * ring.tall * strength(ring) - Math.abs(band) * 1.7 + 0.1)
}

export interface Sense {
  x: number
  y: number
  z: number
  speed: number
  afloat: boolean
  near: boolean
  sees: boolean
}

export class Giant {
  readonly spine: Spine
  readonly blades = new Float32Array(40)
  readonly rings: Ring[] = [
    { radius: 0, reach: 0, speed: 0, tall: 0, born: -99, live: false },
    { radius: 0, reach: 0, speed: 0, tall: 0, born: -99, live: false }
  ]
  readonly sense: Sense = { x: 1e4, y: 0, z: 1e4, speed: 0, afloat: false, near: false, sees: false }
  readonly aim = { x: 90, y: 3, z: 0 }
  act: Act = 'sleep'
  clock = 0
  time = 0
  phase = 0.2
  raise = 0
  storm = 0
  jaw = 0
  voice = 0
  shiver = 0
  drip = 0
  call = 0
  wake = 0
  surge = 2
  aboard = false
  quiet = false
  wait = 150
  calm = false
  cue: (cue: Cue) => void = () => {}
  #eyes = [
    { lid: 0, yaw: 0, pitch: 0, slit: 1.4, want: 0 },
    { lid: 0, yaw: 0, pitch: 0, slit: 1.4, want: 0 }
  ]
  #yaw = 0
  #pitch = 0
  #met = -1e9
  #shy = 0
  #tall = ROARING.y
  #seen = false
  #off = 0
  #high = 0
  #tense = 0
  #roots: number[][]
  #random = dice(4211)
  #blink = 5
  #sore = 0
  #poked = -99

  constructor(plan: Pick<Plan, 'neck' | 'eye' | 'gaze' | 'hinge' | 'blades'>) {
    this.spine = new Spine(plan)
    this.#roots = plan.blades
    this.#write()
  }

  get awake() {
    return this.act !== 'sleep'
  }

  get moving() {
    return this.raise > 0.0005 || this.storm > 0.0005
  }

  #enter(act: Act) {
    this.act = act
    this.clock = 0
  }

  #ring(index: number, tall: number, reach: number, speed: number) {
    const ring = this.rings[index]
    ring.radius = RING.from
    ring.tall = tall
    ring.reach = reach
    ring.speed = speed
    ring.born = this.time
    ring.live = true
  }

  horn() {
    const { sense, act } = this
    const far = Math.hypot(sense.x - 52, sense.z)
    if (far > 190) return false
    if (this.aboard) {
      if (act === 'sleep' || act === 'peek' || act === 'glare' || act === 'answer') this.lift()
      else if (act === 'hold') this.clock = STAY
      return true
    }
    if (act === 'sleep' || act === 'peek' || act === 'glare') {
      this.#enter('answer')
      this.#ring(1, 0.85, 130, 21)
      this.#tense = 0.8
      this.cue('answer')
      return true
    }
    return false
  }

  poke(power: number) {
    const { act, time } = this
    if (time - this.#poked < 1.2) return false
    if (time - this.#poked > 25) this.#sore = 0
    this.#poked = time
    this.#sore += power
    if (act !== 'sleep' && act !== 'peek' && act !== 'glare') return false
    if (this.#sore > 3.2 && this.roar(this.sense.x, this.sense.z)) {
      this.#sore = 0
      return true
    }
    this.#enter('glare')
    this.#tense = Math.max(this.#tense, 0.5)
    this.#ring(1, 0.42, 96, 17)
    this.cue('grunt')
    return true
  }

  lift() {
    this.#enter('lift')
    this.cue('rise')
  }

  roar(x = 90, z = 0) {
    if (this.act === 'lift' || this.act === 'hold' || this.act === 'lower' || this.act === 'roar' || this.#under() || this.#entering()) return false
    this.aim.x = x
    this.aim.z = z
    this.wait = EVERY
    this.#tall = clamp(Math.hypot(this.aim.x - ROARING.x, this.aim.z - ROARING.z) * 0.46 - 3, 19, 26)
    this.#enter('roar')
    this.cue('inhale')
    return true
  }

  #under() {
    const { sense } = this
    return Math.abs(sense.x - 52.5) < 9 && sense.z > -20 && sense.z < 14 && sense.y > 6.5 && sense.y < 15
  }

  #entering() {
    const { sense } = this
    return this.aboard || (sense.x > 33 && sense.x < 62 && Math.abs(sense.z + 7.5) < 6 && sense.y > 14 && sense.y < 26)
  }

  #watch(dt: number) {
    const { sense } = this
    const far = Math.hypot(sense.x - 58, sense.z + 1)
    if (this.act === 'sleep' && sense.near && far < 62 && this.time - this.#met > 95 && sense.y < 14 && sense.x > 40) {
      this.#shy += dt
      if (sense.sees || this.#shy > 7 || far < 22) {
        this.#shy = 0
        this.#met = this.time
        this.#enter('peek')
        this.cue('eye')
      }
    } else this.#shy = 0
    if (far > 320) this.#met = Math.min(this.#met, this.time - 60)
    if (this.act === 'sleep' && sense.near && far < 650) {
      this.wait -= dt
      if (this.wait < 0 && !this.roar(sense.x, sense.z)) this.wait = 8
    }
  }

  step(dt: number) {
    this.time += dt
    this.clock += dt
    const { act, clock, sense } = this
    this.quiet = act === 'peek' && clock < 3.4 && !this.#seen
    if (!this.quiet) this.phase = (this.phase + dt / BREATH) % 1
    this.#watch(dt)
    let voice = 0
    let jaw = 0
    let pitch = Math.sin(this.phase * TAU) * 0.008
    let yaw = 0
    let lidA = 0
    let lidB = 0
    let slit = 1.35
    let storm = 0
    this.drip += ((act === 'roar' && clock > 0.6 && clock < 6 ? 1 : act === 'lift' && clock > 0.8 ? 1 : 0) - this.drip) * damp(1.3, dt)
    if (act === 'peek') {
      const inside = sense.x < 44
      const shut = smooth(9, 11.5, clock) + (Math.hypot(sense.x - 58, sense.z) > 105 ? 1 : 0)
      const open = clamp(smooth(0.1, 1.15, clock) - shut, 0, 1)
      if (inside) lidB = open
      else lidA = open
      slit = clock < 1.1 ? 1.6 : 0.5 + 0.06 * Math.sin(clock * 2.1)
      if (clock > 12.5 || shut > 1.5) {
        this.#seen = true
        this.#enter('sleep')
      }
    } else if (act === 'glare') {
      const open = smooth(0, 0.35, clock) * (1 - smooth(3.4, 4.6, clock)) * 0.62
      if (sense.x < 44) lidB = open
      else lidA = open
      slit = 0.42
      voice = 0.32 * smooth(0, 0.12, clock) * (1 - smooth(0.4, 1, clock))
      jaw = 0.07 * smooth(0, 0.12, clock) * (1 - smooth(0.5, 1.1, clock))
      pitch += 0.05 * smooth(0, 0.15, clock) * (1 - smooth(0.25, 1.1, clock))
      if (clock > 5) this.#enter('sleep')
    } else if (act === 'answer') {
      const swell = smooth(0, 0.5, clock) * (1 - smooth(3.6, 5.6, clock))
      voice = swell * 0.5
      jaw = swell * 0.13
      lidA = lidB = swell * 0.42
      if (clock > 6) this.#enter('sleep')
    } else if (act === 'roar') {
      const up = smooth(0, 2.7, clock) * (1 - smooth(8.4, 13.4, clock))
      storm = up
      const loud = smooth(2.5, 2.95, clock) * (1 - smooth(6.6, 7.8, clock))
      voice = loud * (0.86 + 0.14 * Math.sin(clock * 31)) + 0.18 * smooth(1, 2.4, clock) * (1 - loud) * (clock < 3 ? 1 : 0)
      jaw = (0.76 + 0.03 * Math.sin(clock * 23)) * loud
      pitch += -0.24 * smooth(0.6, 2.2, clock) * (1 - smooth(2.42, 2.75, clock)) + (0.2 + 0.03 * Math.sin(clock * 5.3)) * loud
      const way = Math.atan2(this.aim.x - ROARING.x, this.aim.z - ROARING.z)
      yaw = clamp(wrap(way) + mix(-0.5, 0.42, smooth(2.7, 6.9, clock)), -4 * DEG, 118 * DEG)
      yaw *= up
      lidA = lidB = up
      slit = 0.6
      if (loud > 0.4 && this.#tense < 0.9) this.#tense = 1
      if (clock >= 2.55 && clock - dt < 2.55) {
        this.#ring(0, 2.7, RING.reach, RING.speed)
        this.cue('roar')
      }
      if (clock > 13.6) this.#enter('sleep')
    }
    if (act === 'lift') {
      this.raise = this.#ease(clock / RISE)
      lidA = lidB = smooth(0.5, 2, clock) * 0.55
      if (clock > RISE) {
        this.#enter('hold')
        this.cue('top')
      } else if (!this.aboard && clock > 1.2) {
        this.#high = this.raise
        this.#enter('lower')
        this.cue('down')
      }
    } else if (act === 'hold') {
      this.raise = 1
      this.#high = 1
      lidA = lidB = 0.7
      slit = 0.8
      this.#off = this.aboard ? 0 : this.#off + dt
      if (clock > STAY || this.#off > 3.2) {
        this.#enter('lower')
        this.cue('down')
      }
    } else if (act === 'lower') {
      lidA = lidB = 0.5 * (1 - smooth(3, 8, clock))
      const next = this.#high * (1 - this.#ease(clock / (RISE * Math.max(0.35, this.#high))))
      if (this.#under() && next < 0.45 && clock < 60) this.clock -= dt
      else this.raise = next
      if (this.raise <= 0) {
        this.raise = 0
        this.#enter('sleep')
        this.cue('rest')
      }
    }
    this.#blink -= dt
    if (this.#blink < -0.22) this.#blink = 2.5 + this.#random() * 4
    const wink = this.#blink < 0 && act !== 'peek' && act !== 'glare' ? 1 - Math.sin((-this.#blink / 0.22) * Math.PI) : 1
    this.storm = storm
    this.voice += (voice - this.voice) * damp(12, dt)
    const alert = act === 'roar' ? smooth(0, 0.25, clock) * (1 - smooth(9, 13, clock)) : act === 'answer' ? 0.6 * smooth(0, 0.4, clock) * (1 - smooth(3.4, 5.8, clock)) : act === 'lift' || act === 'hold' ? 0.5 : act === 'lower' ? 0.5 * (1 - smooth(3, 8, clock)) : this.#met > 0 ? 0.13 * (0.5 + 0.5 * Math.sin(this.phase * TAU - 0.6)) : 0
    this.wake += (alert - this.wake) * damp(act === 'roar' ? 9 : 2.6, dt)
    this.surge = act === 'roar' && clock < 2.6 ? (clock / 2.3) * 1.08 : act === 'answer' && clock < 1.3 ? clock : 2
    this.jaw += (jaw - this.jaw) * damp(9, dt)
    this.#pitch += (pitch - this.#pitch) * damp(5, dt)
    this.#yaw += (yaw - this.#yaw) * damp(3.4, dt)
    this.#tense *= Math.exp(-dt * (act === 'roar' && clock < 7 ? 0.05 : 0.75))
    this.shiver = this.#tense * (this.calm ? 0.4 : 1)
    this.call += ((this.aboard && act === 'sleep' ? 0.55 + 0.45 * Math.sin(this.time * 3) : this.aboard ? 0.35 : 0.08) - this.call) * damp(4, dt)
    this.#eye(0, lidA * wink, slit, dt)
    this.#eye(1, lidB * wink, slit, dt)
    for (const ring of this.rings) {
      if (!ring.live) continue
      ring.radius += ring.speed * dt
      if (ring.radius > ring.reach) ring.live = false
    }
    this.#pose()
  }

  #ease(t: number) {
    const k = clamp(t, 0, 1)
    return k * k * k * (k * (k * 6 - 15) + 10)
  }

  #eye(which: 0 | 1, lid: number, slit: number, dt: number) {
    const eye = this.#eyes[which]
    eye.lid += (lid - eye.lid) * damp(lid < eye.lid ? 7 : 4.6, dt)
    if (eye.lid < 0.01) return
    const { sense } = this
    const [yaw, pitch] = this.spine.look(which, sense.x, sense.y + 1, sense.z)
    eye.yaw += (yaw - eye.yaw) * damp(6, dt)
    eye.pitch += (pitch - eye.pitch) * damp(6, dt)
    eye.slit += (slit - eye.slit) * damp(5, dt)
  }

  #pose() {
    const { spine, raise, storm, phase } = this
    const rise = Math.sin(phase * TAU)
    const [x0, y0, z0] = spine.rest
    const out = Math.min(1, raise * 1.7)
    const flow = out * out * (3 - 2 * out)
    spine.spot[0] = mix(mix(x0, LIFTED.x, flow), ROARING.x, storm)
    spine.spot[1] = mix(mix(y0, LIFTED.y, raise), this.#tall, storm) + rise * 0.09 * (1 + raise * 2)
    spine.spot[2] = mix(mix(z0, LIFTED.z, flow), ROARING.z, storm)
    spine.sag = Math.max(raise * LIFTED.sag, storm * ROARING.sag)
    const yaw = LIFTED.yaw * smooth(0.3, 1, raise) + this.#yaw
    spine.aim(yaw, this.#pitch * (1 - raise), Math.sin(phase * TAU + 1) * 0.004 * raise)
    this.#write()
  }

  #write() {
    const { spine, blades, phase, storm, shiver } = this
    spine.solve()
    spine.jaw(this.jaw)
    for (const which of [0, 1] as const) {
      const eye = this.#eyes[which]
      spine.eye(which, eye.yaw, eye.pitch, eye.slit, eye.lid * 74 * DEG, eye.lid * 46 * DEG)
    }
    const hush = shiver * 0.02
    for (let k = 0; k < 40; k++) {
      const u = k / 39
      const wave = Math.sin(phase * TAU - u * 2.4 - 0.4)
      const lean = (wave * 1.5 + 0.7) * DEG * (1.25 - 0.55 * u)
      blades[k] = -(lean + storm * (3.4 - 1.6 * u) * DEG + hush * Math.sin(this.time * 9 - k * 0.7))
    }
  }

  root(k: number) {
    return this.#roots[k]
  }

  board() {
    const { sense, spine } = this
    if (!sense.near) return (this.aboard = false)
    const local = spine.back(sense.x, sense.y, sense.z, held)
    const x = Math.abs(local[0] - spine.rest[0])
    if (this.aboard && this.raise > 0.01) return (this.aboard = x < 10.5 && local[2] > -19 && local[2] < 13 && local[1] > 12 && local[1] < 25)
    const pad = x < 7.9 && local[2] > -15 && local[2] < 1.6 && local[1] > 16.1 && local[1] < 21.6
    const snout = x < 7.4 && local[2] >= 1.6 && local[2] < 11.8 && local[1] > 13.5 && local[1] < 20.5
    return (this.aboard = pad || (snout && this.raise > 0.01))
  }
}

const held = new Float64Array(3)
