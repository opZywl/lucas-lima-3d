import type { Puppet } from '../../life/skin/puppet.ts'
import { Extra } from '../draw/extra.ts'
import type { Stage } from '../draw/stage.ts'
import { twist } from '../draw/turn.ts'
import { clamp, damp, seeded, wrapAngle } from '../math.ts'
import { Chain } from './chain.ts'
import { twine, undone } from './limb.ts'
import { Springs } from './spring.ts'

const KEYS = ['a', 'b', 'c', 'd', 'e'] as const
export const MARULHO_BONES = ['body', 'tail', ...KEYS.flatMap((key) => [`${key}1`, `${key}2`, `${key}3`, `${key}4`, `${key}H`, `${key}J`])]
type Bones = Record<string, number>

export const SCALE = 13
export const HEADS = 5
export const [FRIEND, ENVY, COPY, BITE, SLEEP] = [0, 1, 2, 3, 4]
const NECKS = [
  { root: [-0.17, 0.36, -0.7], way: [-0.14, 0.9, -0.36], long: 2.02, k: 1.16 },
  { root: [0.24, 0.35, -0.64], way: [0.26, 0.92, -0.26], long: 1.72, k: 1.02 },
  { root: [-0.54, 0.27, -0.36], way: [-0.52, 0.82, -0.24], long: 1.36, k: 0.86 },
  { root: [0.58, 0.27, -0.28], way: [0.54, 0.8, -0.26], long: 1.52, k: 1.06 },
  { root: [-0.26, 0.42, 0.08], way: [-0.4, 0.86, 0.2], long: 1.14, k: 0.98 }
]
const LEAN = [0.42, 0.34, 0.2, 0.04]
const COIL = [0.55, -0.12, -0.66, -0.42]
const [FORE, SIDE, CURL, YAW, NOD, TILT, JAW] = [0, 1, 2, 3, 4, 5, 6]
const SPRINGS = 7
const [CORAL, FROND, EYES, SPOTS] = [5 * 4 + 3, 6 * 4 + 3, 7 * 4 + 3, 8 * 4 + 3]
const own = new Float32Array(4)
const back = new Float32Array(4)

export class Head {
  readonly spot = new Float32Array(3)
  readonly mouth = new Float32Array(3)
  fore = 0
  side = 0
  curl = 0.4
  yaw = 0
  nod = 0
  tilt = 0
  jaw = 0
  quick = 2.6
  weave = 1
  sway = 1
}

export class Marulho {
  readonly extra = new Extra('marulho', 0)
  readonly heads = Array.from({ length: HEADS }, () => new Head())
  readonly springs = new Springs(HEADS * SPRINGS)
  readonly chains: Chain[]
  readonly random = seeded(5005)
  x = 0
  y = -60
  z = 0
  yaw = 0
  pitch = 0
  roll = 0
  time = 0
  gloom = 0
  #bones: Bones
  #body = new Springs(3)
  #turns = new Float32Array(HEADS * 20)
  #pose = (puppet: Puppet) => this.#bend(puppet)

  constructor(stage: Stage) {
    this.#bones = stage.bones('marulho', MARULHO_BONES)
    this.extra.live = true
    this.chains = NECKS.map(({ root, way, long }) => {
      const size = Math.hypot(way[0], way[1], way[2])
      return new Chain(Array.from({ length: HEADS }, (_, i) => root.map((v, k) => (v + (way[k] / size) * long * (i / 4)) * SCALE)))
    })
  }

  look(i: number, x: number, y: number, z: number) {
    const head = this.heads[i]
    const dx = x - head.spot[0]
    const dz = z - head.spot[2]
    const flat = Math.hypot(dx, dz)
    head.yaw = this.yaw + clamp(wrapAngle(Math.atan2(-dx, -dz) - this.yaw), -2, 2)
    head.nod = clamp(Math.atan2(y - head.spot[1], Math.max(flat, 6)), -1.1, 0.8)
  }

  shove(x: number, z: number, power: number) {
    const s = Math.sin(this.yaw)
    const c = Math.cos(this.yaw)
    this.#body.kick(0, (x * s + z * c) * power * 0.5)
    this.#body.kick(1, (x * c - z * s) * power * -0.5)
    for (let i = 0; i < HEADS; i++) {
      this.springs.kick(i * SPRINGS + FORE, -(x * s + z * c) * power * (1.1 + this.random() * 0.8))
      this.springs.kick(i * SPRINGS + SIDE, (x * c - z * s) * power * (0.8 + this.random() * 0.8))
    }
  }

  #shine() {
    const { time, gloom, extra } = this
    const { tones } = extra
    const breath = 0.7 + Math.sin(time * 1.1) * 0.3
    tones[EYES] = 1.7 + gloom * 1.9
    tones[CORAL] = 1 + gloom * 0.85 * breath
    tones[FROND] = 1 + gloom * 0.95 * (1.4 - breath)
    tones[SPOTS] = 1 + gloom * 0.7 * breath
  }

  update(dt: number) {
    this.time += dt
    const { time, springs, chains } = this
    this.#shine()
    const body = this.#body
    this.pitch = body.pull(0, Math.sin(time * 0.72) * 0.024, 1.9, 0.34, dt)
    this.roll = body.pull(1, Math.sin(time * 0.53 + 1) * 0.034, 1.7, 0.32, dt)
    const turns = this.#turns
    for (let i = 0; i < HEADS; i++) {
      const head = this.heads[i]
      const at = i * SPRINGS
      const { quick } = head
      head.sway += (head.weave - head.sway) * damp(1.6, dt)
      springs.pull(at + FORE, head.fore, quick, 0.62, dt)
      springs.pull(at + SIDE, head.side, quick, 0.62, dt)
      springs.pull(at + CURL, head.curl, quick * 1.1, 0.7, dt)
      const gap = wrapAngle(head.yaw - springs.at[at + YAW])
      springs.pull(at + YAW, springs.at[at + YAW] + gap, quick * 1.35, 0.78, dt)
      springs.pull(at + NOD, head.nod, quick * 1.35, 0.74, dt)
      springs.pull(at + TILT, head.tilt, quick, 0.66, dt)
      springs.pull(at + JAW, head.jaw, 9, 0.62, dt)
      const v = springs.at
      const chain = chains[i]
      chain.start(this.x, this.y, this.z, this.yaw)
      const pace = 0.62 + i * 0.07
      for (let k = 0; k < 4; k++) {
        const swing = time * pace - k * 0.75 + i * 1.9
        const pitch = -v[at + FORE] * LEAN[k] + v[at + CURL] * COIL[k] + Math.sin(swing * 1.23) * 0.055 * head.sway * (0.5 + k * 0.4)
        const roll = -v[at + SIDE] * LEAN[k] + Math.sin(swing) * 0.075 * head.sway * (0.5 + k * 0.4)
        const j = (i * 5 + k) * 4
        turns[j] = pitch
        turns[j + 1] = 0
        turns[j + 2] = roll
        chain.link(k, 0, pitch, roll)
      }
      const cy = Math.cos(v[at + YAW] / 2)
      const sy = Math.sin(v[at + YAW] / 2)
      const cp = Math.cos(v[at + NOD] / 2)
      const sp = Math.sin(v[at + NOD] / 2)
      const cr = Math.cos(v[at + TILT] / 2)
      const sr = Math.sin(v[at + TILT] / 2)
      const x = cy * sp
      const y = sy * cp
      const z = -sy * sp
      const w = cy * cp
      own[0] = x * cr + y * sr
      own[1] = y * cr - x * sr
      own[2] = z * cr + w * sr
      own[3] = w * cr - z * sr
      undone(chain.q, 12, back)
      const j = (i * 5 + 4) * 4
      twine(back, 0, own, 0, turns, j)
      chain.link(4, 0, 0)
      for (let k = 0; k < 4; k++) chain.q[16 + k] = own[k]
      for (let k = 0; k < 3; k++) head.spot[k] = chain.p[12 + k]
      const { k } = NECKS[i]
      chain.point(4, 0, -0.03 * k * SCALE, -0.62 * k * SCALE, head.mouth)
    }
  }

  calm(dt: number) {
    const keep = damp(1.5, dt)
    for (const head of this.heads) {
      head.fore += (0 - head.fore) * keep
      head.side += (0 - head.side) * keep
      head.curl += (0.4 - head.curl) * keep
      head.jaw += (0 - head.jaw) * keep
      head.tilt += (0 - head.tilt) * keep
      head.quick += (2.6 - head.quick) * keep
      head.weave += (1 - head.weave) * keep
    }
  }

  settle() {
    for (let i = 0; i < HEADS; i++) {
      const head = this.heads[i]
      Object.assign(head, { fore: 0, side: 0, curl: 0.4, yaw: this.yaw, nod: 0.1, tilt: 0, jaw: 0, quick: 2.6, weave: 1 })
      const at = i * SPRINGS
      for (const [k, value] of [head.fore, head.side, head.curl, head.yaw, head.nod, head.tilt, head.jaw].entries()) this.springs.set(at + k, value)
    }
    for (let k = 0; k < 3; k++) this.#body.set(k, 0)
  }

  #bend(puppet: Puppet) {
    const bones = this.#bones
    const turns = this.#turns
    const { q } = puppet
    const { time } = this
    twist(puppet, bones.tail, Math.sin(time * 0.9) * 0.12, Math.sin(time * 0.6) * 0.3, 0)
    for (let i = 0; i < HEADS; i++) {
      const first = bones[`${KEYS[i]}1`]
      for (let k = 0; k < 4; k++) {
        const j = (i * 5 + k) * 4
        twist(puppet, first + k, 0, 0, turns[j + 2])
        twist(puppet, first + k, turns[j], 0, 0)
      }
      const j = (i * 5 + 4) * 4
      const head = (first + 4) * 4
      for (let k = 0; k < 4; k++) q[head + k] = turns[j + k]
      twist(puppet, first + 5, -this.springs.at[i * SPRINGS + JAW] * 0.62, 0, 0)
    }
  }

  show(stage: Stage) {
    if (this.y < -44) return false
    return stage.draw(this.extra, this.x, this.y, this.z, SCALE, this.yaw, this.pitch, this.roll, this.#pose)
  }
}
