import { Vector3 } from 'three/webgpu'
import type { Mark } from '../marks'
import { Play, type Verdict } from '../play'
import { Drizzle } from '../rules/fall'
import { Lives, aim } from '../rules/raid'
import { tone } from '../tones'

const TALL = 23
const FUSE = 0.3
const WAIT = Math.sqrt((2 * TALL) / 9.81) + FUSE
const DANGER = 4.6
const HURT = 4.4
const LIVES = 3
const SHADE = tone('#241458')
const ALARM = tone('#ff4058')
const RAIN = ['bomb', 'bomb', 'keg', 'bomb', 'melon', 'bomb', 'crate'] as const

interface Shell {
  x: number
  y: number
  z: number
  age: number
  ring: Mark | null
  shade: Mark | null
}

export default class Bombs extends Play {
  #shells: Shell[] = []
  #lives = new Lives(LIVES)
  #rain = new Drizzle(1.5, 0.62, 32)
  #spot = { x: 0, z: 0 }
  #at = new Vector3()
  #count = 0
  #lost = false
  #off: (() => void)[] = []

  async build() {
    await this.kit.bits.prepare(['ball', 'star*'])
  }

  open() {
    if (!this.kit.world.blast) return false
    this.#lives = new Lives(LIVES)
    this.#rain = new Drizzle(1.5, 0.62, 32)
    this.#count = 0
    this.#lost = false
    return true
  }

  get score() {
    return this.#lives.text
  }

  go() {
    const { events } = this.kit.ctx
    this.#off = [events.on('boom', ({ position }) => this.#felt(position)), events.on('wreck', () => (this.#lost = true))]
  }

  #felt(at: Vector3) {
    const { kit } = this
    const near = this.#shells.find(({ x, z }) => Math.hypot(x - at.x, z - at.z) < 5)
    if (near) this.#clear(near)
    const { position } = kit.car
    if (Math.hypot(position.x - at.x, position.z - at.z) > HURT || Math.abs(position.y - at.y) > 4) return
    if (!this.#lives.hit()) return
    kit.bits.toss({ shape: 'star*', count: 10, x: position.x, y: position.y + 2, z: position.z, colors: [ALARM], out: 6, up: 6, size: 0.5, life: 0.8, gravity: 9 })
    kit.voice.say('lost', { rate: 1.3, volume: 0.7 })
    if (!this.#lives.left) this.#lost = true
  }

  #clear(shell: Shell) {
    shell.ring?.free()
    shell.shade?.free()
    this.#shells.splice(this.#shells.indexOf(shell), 1)
  }

  #send() {
    const { kit } = this
    const { position } = kit.car
    const car = { x: position.x, z: position.z, vx: kit.flow.x, vz: kit.flow.z }
    for (let i = 0; i < 6; i++) {
      aim(car, WAIT, Math.random, this.#spot)
      const { x, z } = this.#spot
      const y = kit.free(x, z, 0.7, 14)
      if (Number.isNaN(y) || this.#shells.some((other) => Math.hypot(other.x - x, other.z - z) < 4)) continue
      const ring = kit.marks.take()
      const shade = kit.marks.take()
      ring?.set({ x, y, z, radius: DANGER, color: ALARM, alpha: 0, fill: 0.01 })
      shade?.set({ x, y, z, radius: 0.5, color: SHADE, kind: 'shade', alpha: 0.3 })
      this.#shells.push({ x, y, z, age: 0, ring, shade })
      kit.world.blast!.drop(this.#at.set(x, y + 0.7, z), { fuse: FUSE, fall: TALL, kind: RAIN[this.#count++ % RAIN.length] })
      if (this.#count % 3 === 1) kit.voice.say('whoosh', { position: { x, y: y + 8, z }, rate: 0.8 + Math.random() * 0.3, near: 14 })
      return
    }
  }

  step(dt: number): Verdict | null {
    this.#lives.step(dt)
    if (this.left > WAIT + 0.4 && this.#rain.step(dt)) this.#send()
    this.#age(dt)
    this.done = Math.min(this.goal, this.seconds - this.left)
    return this.#lost ? 'lost' : null
  }

  #age(dt: number) {
    for (let i = this.#shells.length - 1; i >= 0; i--) {
      const shell = this.#shells[i]
      shell.age += dt
      const k = Math.min(1, shell.age / WAIT)
      const { ring, shade } = shell
      if (ring) {
        ring.alpha = Math.min(0.95, k * 5) * (k > 0.72 && Math.sin(shell.age * 34) > 0.2 ? 0.45 : 1)
        ring.fill = Math.max(0.01, k)
        ring.radius = DANGER * (1 + Math.max(0, 0.16 - shell.age) * 1.6)
      }
      if (shade) {
        shade.radius = 0.5 + k * k * 1.5
        shade.alpha = 0.25 + k * 0.6
      }
      if (shell.age > WAIT + 0.7) this.#clear(shell)
    }
  }

  timeUp(): Verdict {
    return 'won'
  }

  peek() {
    const { position, forward } = this.kit.car
    const x = position.x + forward.x * 9 - forward.z * 5
    const z = position.z + forward.z * 9 + forward.x * 5
    return [{ x, y: position.y, z }]
  }

  leave() {
    for (const off of this.#off) off()
    this.#off = []
  }

  fade(dt: number) {
    this.#age(dt)
    return !this.#shells.length
  }

  shut() {
    while (this.#shells.length) this.#clear(this.#shells[0])
    super.shut()
  }
}
