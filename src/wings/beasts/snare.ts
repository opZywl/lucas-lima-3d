import type { Puppet } from '../../life/skin/puppet.ts'
import { Extra } from '../draw/extra.ts'
import type { Stage } from '../draw/stage.ts'
import { twist } from '../draw/turn.ts'
import { damp, ease } from '../math.ts'
import type { Flyer } from './flyer.ts'
import type { Realm } from './realm.ts'

const deep = (rate: number) => Math.max(0.5, rate)

export const NET_BONES = ['body', 'halfR', 'halfL'] as const

export class Snare {
  readonly extra = new Extra('net', 0)
  readonly girth: number
  left = 0
  clock = 0
  down = false
  wet = false
  #realm: Realm
  #bones: Record<(typeof NET_BONES)[number], number>
  #torn = 1
  #side = 1
  #drip = 0
  #x = 0
  #y = 0
  #z = 0
  #yaw = 0
  #pitch = 0
  #roll = 0

  constructor(realm: Realm, girth: number) {
    this.#realm = realm
    this.#bones = realm.stage.bones('net', NET_BONES)
    this.girth = girth
  }

  get held() {
    return this.left > 0
  }

  hold(flyer: Flyer, seconds: number, side = 1) {
    this.left = Math.max(1.2, seconds)
    this.clock = 0
    this.down = false
    this.#torn = 0
    this.#side = side
    this.#drip = 0
    this.#follow(flyer)
    this.#realm.sound('soft', this.#x, this.#y, this.#z, 0.8, 0.8, 20)
  }

  #follow({ spot, yaw, pitch, roll }: Flyer) {
    this.#x = spot[0]
    this.#y = spot[1]
    this.#z = spot[2]
    this.#yaw = yaw
    this.#pitch = pitch
    this.#roll = roll
  }

  update(flyer: Flyer, dt: number) {
    if (this.left <= 0) {
      if (this.#torn < 1) {
        this.#torn = Math.min(1, this.#torn + dt / 0.95)
        this.#y -= dt * 1.4 * this.#torn
      }
      return false
    }
    this.clock += dt
    const { field, mist } = this.#realm
    const { spot, velocity: v } = flyer
    const { girth, clock } = this
    const floor = field.floor(spot[0], spot[2])
    this.wet = floor < 0.05
    const over = this.wet ? 0 : field.cover(spot[0], spot[2], 0.6)
    const rest = floor + (over < 40 ? over : 0) + girth * (this.wet ? 0.08 : 0.24)
    if (!this.down) {
      v[1] -= 13 * dt
      v[0] *= Math.exp(-0.7 * dt)
      v[2] *= Math.exp(-0.7 * dt)
      for (let i = 0; i < 3; i++) spot[i] += v[i] * dt
      flyer.pitch += (-0.6 - flyer.pitch) * damp(2.4, dt)
      flyer.roll += (0.5 * this.#side + Math.sin(clock * 11) * 0.22 - flyer.roll) * damp(4, dt)
      if (spot[1] <= rest) {
        spot[1] = rest
        this.down = true
        if (this.wet) {
          mist.burst(spot[0], floor, spot[2], girth, v[0] * 0.1, v[2] * 0.1)
          this.#realm.sound('splash', spot[0], floor, spot[2], Math.min(1, 0.55 + girth * 0.1), deep(1.15 - girth * 0.12), 14 + girth * 8)
        } else {
          for (let i = 0; i < 5; i++) mist.puff(spot[0] + Math.cos(i * 1.26) * girth * 0.4, floor + 0.3, spot[2] + Math.sin(i * 1.26) * girth * 0.4, Math.cos(i * 1.26) * 2, 0.8, Math.sin(i * 1.26) * 2, Math.min(2.6, 0.6 + girth * 0.3), 0.8)
          this.#realm.sound('thump', spot[0], floor, spot[2], 0.5, deep(1.2 - girth * 0.12), 14 + girth * 5)
        }
        v[1] = 0
      }
    } else {
      const beat = clock * Math.max(6, 13 - girth)
      v[0] *= Math.exp(-2.4 * dt)
      v[2] *= Math.exp(-2.4 * dt)
      spot[0] += v[0] * dt
      spot[2] += v[2] * dt
      spot[1] += (rest + Math.abs(Math.sin(beat * 0.5)) * girth * 0.08 - spot[1]) * damp(14, dt)
      flyer.pitch += (Math.sin(beat) * 0.2 - flyer.pitch) * damp(8, dt)
      flyer.roll += (Math.sin(beat * 0.8) * 0.42 - flyer.roll) * damp(8, dt)
      this.#drip -= dt
      if (this.#drip < 0) {
        this.#drip = 0.3
        if (this.wet) {
          mist.crown(spot[0] + Math.sin(beat) * girth * 0.5, 0, spot[2] + Math.cos(beat) * girth * 0.5, girth * 0.32, girth * 0.34, 0.7)
          mist.ring(spot[0], 0, spot[2], girth * 0.45, girth * 1.6, 1.6)
        }
      }
    }
    this.#follow(flyer)
    this.left -= dt
    if (this.left > 0) return false
    this.left = 0
    this.#torn = 0.001
    if (this.wet) mist.burst(spot[0], floor, spot[2], girth * 0.75)
    for (let i = 0; i < 6; i++) mist.spark(spot[0], spot[1] + girth * 0.2, spot[2], Math.cos(i * 1.05) * girth * 1.5, girth * (1 + (i % 3) * 0.4), Math.sin(i * 1.05) * girth * 1.5, Math.min(0.4, 0.12 + girth * 0.05), 0.8)
    this.#realm.sound('strike', spot[0], spot[1], spot[2], 0.5, deep(1.3 - girth * 0.1), 14 + girth * 5)
    return true
  }

  #pose = (puppet: Puppet) => {
    const { halfR, halfL } = this.#bones
    const open = ease(0, 0.7, this.#torn) * 2.1
    const pull = this.left > 0 ? Math.sin(this.clock * 12) * 0.05 : 0
    twist(puppet, halfR, 0, 0, open + pull)
    twist(puppet, halfL, 0, 0, -open + pull)
  }

  show(stage: Stage) {
    if (this.left <= 0 && this.#torn >= 1) return
    const wrap = this.left > 0 ? 1 + (1 - ease(0, 0.3, this.clock)) * 0.5 : 1
    const size = this.girth * wrap * (1 - ease(0.55, 1, this.#torn))
    stage.draw(this.extra, this.#x, this.#y + this.girth * 0.12, this.#z, size, this.#yaw, this.#pitch, this.#roll, this.#pose)
  }
}
