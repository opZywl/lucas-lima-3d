import { MathUtils, Vector3 } from 'three/webgpu'
import { magic, type MagicName } from '../audio/magic.ts'
import { toneOf } from '../blast/fx/ink.ts'
import type { Show } from '../blast/fx/show.ts'
import type { Line } from './line.ts'
import { blankSight, roomFor, type Sight } from './plume.ts'
import { middleOf } from './pose.ts'
import { LENGTH, TRAIN } from './timetable.ts'
import { CYLINDER, ENGINE, FUNNEL, PIPES, type Mood, type Train } from './train.ts'

const { clamp, damp } = MathUtils
type Tone = [number, number, number]

const HALF_TURN = Math.PI * 0.82
const JOINT = 9
const EAR = 80
const CLOSE = 150
const SMOKES: Tone[] = [toneOf('#efe4ff'), toneOf('#dccfff'), toneOf('#ffe3f2')]
const STEAM: Tone = toneOf('#ffffff')
const PARADE: Tone[] = ['#ff7a9c', '#ffbd5c', '#fff07a', '#8dffc0', '#7fd8ff', '#b99aff'].map((ink) => toneOf(ink))
const ROOFS = [[177, 259], [591, 631]] as const
const GAUGE = 0.78
const DODGES = [0, 5, -5, 9, -9, 14, -14]
const ROOM = 0.06
const BLOOM = 1.42
const DRAG = 1.4

export const roofed = (s: number) => ROOFS.some(([a, b]) => s > a && s < b)

export class Breath {
  call = 0
  soft = 0
  show: (() => Show | null) | null = null
  foresee: ((sight: Sight) => void) | null = null
  #sight = blankSight()
  #train: Train
  #line: Line
  #beat = 0
  #count = 0
  #calling = 0
  #long = 1
  #puff = 0
  #hiss = 0
  #spark = 0
  #joint = 0
  #sigh = 0
  #dice = 0.31
  #at = new Vector3()
  #way = new Vector3()
  #tone: Tone = [1, 1, 1]
  #puffing = { vx: 0, vy: 0, vz: 0, life: 1, tone: STEAM as Tone }
  #voice = { position: new Vector3(), volume: 1, rate: 1, take: 0 }

  constructor(train: Train, line: Line) {
    this.#train = train
    this.#line = line
  }

  #roll() {
    this.#dice = (this.#dice * 9301.71 + 0.49297) % 1
    return this.#dice
  }

  say(name: MagicName, at: Vector3, volume = 1, rate = 1, take?: number) {
    const voice = this.#voice
    voice.position.copy(at)
    voice.volume = volume
    voice.rate = rate
    if (take === undefined) return magic.play(name, { position: voice.position, volume, rate })
    voice.take = take
    return magic.play(name, voice)
  }

  whistle(short = false) {
    if (this.#calling > 0.4) return false
    const take = short && magic.takes('whistle') > 1 ? 1 : 0
    this.#long = Math.max(0.8, magic.seconds('whistle', take) || 2.6)
    this.#calling = this.#long
    this.say('whistle', this.#train.at(ENGINE, PIPES, this.#at), 1, 0.98 + this.#roll() * 0.04, take)
    return true
  }

  sigh() {
    this.#sigh = 1.1
    this.say('steam', this.#train.at(ENGINE, CYLINDER, this.#at), 1, 0.95, 0)
  }

  #blow(at: Vector3, size: number, life: number, vx: number, vy: number, vz: number, tone: Tone) {
    const show = this.show?.()
    if (!show) return
    const puff = this.#puffing
    puff.vx = vx
    puff.vy = vy
    puff.vz = vz
    puff.life = life
    puff.tone = tone
    show.puff(at.x, at.y, at.z, size, puff)
  }

  #cloud(at: Vector3, size: number, life: number, vx: number, vy: number, vz: number, [r, g, b]: Tone, night: number, balls: number) {
    const tone = this.#tone
    const light = 1 + night * 0.45
    tone[0] = r * light
    tone[1] = g * light
    tone[2] = b * light
    this.#blow(at, size, life, vx, vy, vz, tone)
    const turn = this.#roll() * Math.PI * 2
    for (let i = 0; i < balls; i++) {
      const angle = turn + ((i + this.#roll() * 0.5) / balls) * Math.PI * 2
      const out = size * (0.72 + this.#roll() * 0.2) * DRAG
      const lift = size * (this.#roll() * 0.8 - 0.2) * DRAG
      this.#blow(at, size * (0.5 + this.#roll() * 0.22), life * (0.82 + this.#roll() * 0.18), vx + Math.cos(angle) * out, vy + lift, vz + Math.sin(angle) * out, tone)
    }
  }

  update(s: number, mood: Mood, dt: number, eye: Vector3, away: number) {
    if (dt <= 0) return
    this.#calling = Math.max(0, this.#calling - dt)
    this.call = damp(this.call, this.#calling > 0.12 ? 1 : 0, 10, dt)
    const { speed, push, express } = mood
    const pose = this.#train.poses[ENGINE]
    const way = this.#way.set(-Math.sin(pose.yaw), 0, -Math.cos(pose.yaw))
    const inside = roofed(s - 2.7)
    const far = clamp(away / 110, 1, 2.1) * (1 - this.soft * 0.42)
    this.#beat += speed * dt
    const step = speed > 14 ? HALF_TURN * 2 : HALF_TURN
    if (this.#beat > step && speed > 0.3) {
      this.#beat %= step
      this.#count++
      const pull = clamp(0.5 + push * 0.9, 0.12, 1)
      const funnel = this.#train.at(ENGINE, FUNNEL, this.#at)
      this.say('chuff', funnel, 0.45 + pull * 0.55, 0.9 + speed * 0.013, this.#count % 4 ? 1 + (this.#count % 3) : 0)
      if (!inside && pull > 0.2) {
        const tone = express > 0.5 ? PARADE[this.#count % PARADE.length] : SMOKES[this.#count % SMOKES.length]
        const main = this.#count % 2 === 0
        const drift = (this.#roll() - 0.5) * (main ? 1.4 : 4.6)
        const size = (main ? 0.86 + pull * 0.42 + this.#roll() * 0.2 : 0.34 + this.#roll() * 0.2) * far
        const up = (main ? 4.4 : 6.2) + pull * 1.2 + this.#roll() + this.soft * 2.6
        const life = (main ? 2.5 : 1.5) + this.#roll() * 0.8
        const lean = this.soft > 0.5 ? this.#dodge(funnel, drift, up, size * BLOOM, life, way, speed) : drift
        if (lean !== null) this.#cloud(funnel, size, life, way.x * speed * 0.1 - way.z * lean, up, way.z * speed * 0.1 + way.x * lean, tone, mood.night, main ? 4 : 2)
      }
      if (push > 0.25 && speed < 5.5 && away < CLOSE) this.#jet(way, 0.55 + pull * 0.35)
    }
    if (speed < 0.3) {
      this.#puff -= dt
      if (this.#puff < 0) {
        this.#puff = 0.75 + this.#roll() * 0.5
        this.#cloud(this.#train.at(ENGINE, FUNNEL, this.#at), (0.36 + this.#roll() * 0.18) * far, 2.4 + this.#roll() * 0.8, this.#roll() - 0.5, 2.6 + this.#roll(), this.#roll() - 0.5, SMOKES[this.#count++ % SMOKES.length], mood.night, 3)
      }
    }
    if (this.call > 0.25 && away < 320) {
      this.#hiss -= dt
      if (this.#hiss < 0) {
        this.#hiss = 0.07
        const pipes = this.#train.at(ENGINE, PIPES, this.#at)
        this.#blow(pipes, (0.24 + this.#roll() * 0.16) * far, 0.75, way.x * speed * 0.7 + (this.#roll() - 0.5) * 1.4, inside ? 1.2 : 6.5 + this.#roll() * 2, way.z * speed * 0.7 + (this.#roll() - 0.5) * 1.4, STEAM)
      }
    }
    if (this.#sigh > 0 && away < CLOSE) {
      this.#sigh -= dt
      this.#hiss -= dt
      if (this.#hiss < 0) {
        this.#hiss = 0.09
        this.#jet(way, 0.5 + this.#sigh * 0.4)
      }
    }
    if (away < CLOSE) this.#scrape(s, mood, dt)
    this.#clatter(s, speed, eye)
  }

  #dodge(funnel: Vector3, drift: number, up: number, size: number, life: number, way: Vector3, speed: number) {
    this.foresee?.(this.#sight)
    let best = 0
    let lean: number | null = null
    for (const dodge of DODGES) {
      const side = drift + dodge
      const room = roomFor(funnel, way.x * speed * 0.1 - way.z * side, up, way.z * speed * 0.1 + way.x * side, size, life, this.#sight)
      if (room > ROOM) return side
      if (room <= best) continue
      best = room
      lean = side
    }
    return lean
  }

  #jet(way: Vector3, size: number) {
    for (const side of [-1, 1]) {
      const at = this.#at.copy(CYLINDER)
      at.x *= side
      at.applyMatrix4(this.#train.frames[ENGINE])
      const out = 3.6 + this.#roll() * 2
      this.#blow(at, size * (0.75 + this.#roll() * 0.5), 0.75 + this.#roll() * 0.35, -way.z * side * out + way.x, 0.7 + this.#roll() * 0.6, way.x * side * out + way.z, STEAM)
    }
  }

  #scrape(s: number, { speed, push }: Mood, dt: number) {
    const bend = this.#line.bend(s - 8, 5)
    const hard = Math.abs(bend) * speed * speed
    const braking = push < -0.45 && speed > 2.5
    if (hard < 1.9 && !braking) return
    this.#spark -= dt
    if (this.#spark > 0) return
    this.#spark = braking ? 0.05 : 0.09
    const show = this.show?.()
    if (!show) return
    const side = braking ? (this.#count++ % 2 ? 1 : -1) : bend > 0 ? 1 : -1
    const at = this.#line.at(s - 1 - this.#roll() * (LENGTH - 2), this.#at, side * GAUGE, 0.07)
    show.spark(at.x, at.y, at.z, 0.11)
  }

  #clatter(s: number, speed: number, eye: Vector3) {
    if (speed < 0.8) return
    let best = -1
    let least = EAR
    for (let i = 0; i < TRAIN.length; i++) {
      const { x, y, z } = this.#train.poses[i]
      const far = Math.hypot(x - eye.x, y - eye.y, z - eye.z)
      if (far < least) {
        least = far
        best = i
      }
    }
    if (best < 0) return
    const joint = Math.floor((s - middleOf(best)) / JOINT)
    if (joint === this.#joint) return
    this.#joint = joint
    const { x, y, z } = this.#train.poses[best]
    this.say('railClack', this.#at.set(x, y, z), 0.5 + Math.min(0.5, speed / 24), 0.92 + speed * 0.011)
  }
}
