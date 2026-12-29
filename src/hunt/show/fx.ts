import type { ClipName } from '../../audio/audio.ts'
import VOICE from '../voice.json' with { type: 'json' }
import type PEAK from '../peak/voice.json'
import type { World } from '../../world/world.ts'
import type { Tone } from '../../weather/kits.ts'
import { toneOf } from '../../blast/fx/ink.ts'
import { Spray } from '../../wings/sea/spray.ts'
import { Vector3 } from 'three/webgpu'
import type { Foam } from '../draw/foam.ts'
import { TAU, clamp, type Random } from '../maths.ts'
import type { BitPart, Bits } from './bits.ts'

const SMOKE = toneOf('#8d82c4')
const SOOT = toneOf('#463b6e')
const STEAM = toneOf('#cfd6ff')
const WOOD: BitPart[] = ['plank', 'splinter', 'board', 'splinter', 'plank', 'board', 'splinter', 'plate']

export type Puff = 'smoke' | 'soot' | 'steam'
export type Cue = ClipName | keyof typeof VOICE.clips | keyof typeof PEAK.clips
const FAINT = 0.06
const TONES: Record<Puff, Tone> = { smoke: SMOKE, soot: SOOT, steam: STEAM }

export class Fx {
  readonly spray: Spray
  readonly reduced: () => boolean
  bits: Bits | null = null
  time = 0
  readonly #world: World
  readonly #foam: Foam
  readonly #random: Random
  readonly #spot = new Vector3()
  readonly #quiet = new Map<string, number>()
  #growl = -9

  constructor(world: World, foam: Foam, random: Random) {
    this.#world = world
    this.#foam = foam
    this.#random = random
    this.spray = new Spray(world.engine.ctx, () => (world.weather as any) ?? null)
    this.reduced = () => world.ui.settings.reduced
    world.audio.learn?.({ ...VOICE, file: `../sky/${VOICE.file}` })
  }

  begin(time: number) {
    this.time = time
    this.spray.time = time
    this.#foam.time = time
  }

  away(x: number, z: number) {
    const { position } = this.#world.engine.ctx.camera
    return Math.hypot(x - position.x, z - position.z)
  }

  splash(x: number, y: number, z: number, power: number, vx = 0, vz = 0) {
    const far = this.away(x, z)
    if (far > 330) return
    if (far < 150) this.spray.burst(x, y, z, power, vx, vz)
    else this.spray.crown(x, y, z, 0.8 + power, 0.6 + power * 1.3, 0.9 + power * 0.2)
    this.#foam.add(x, z, 1 + power * 1.5, 1.6 + power * 0.7, -0.75, 1, this.#random() * TAU)
    if (power > 0.6) this.#foam.add(x, z, 1.6 + power * 2.2, 2.4 + power, -0.45, 1, this.#random() * TAU, 0.18)
  }

  foam(x: number, z: number, size: number, life: number, alpha = 0.6, long = 1, yaw = 0, wait = 0) {
    this.#foam.add(x, z, size, life, alpha, long, yaw, wait)
  }

  puff(kind: Puff, x: number, y: number, z: number, size: number, life: number, vx = 0, vy = 1.5, vz = 0) {
    this.#world.blast?.show.puff(x, y, z, size, { vx, vy, vz, life, tone: TONES[kind], floor: -50 })
  }

  ember(x: number, y: number, z: number, vx = 0, vy = 2, vz = 0) {
    this.spray.spark(x, y, z, vx, vy, vz, 0.16 + this.#random() * 0.14, 0.7 + this.#random() * 0.8, 0, 1.5)
  }

  burst(x: number, y: number, z: number, size: number) {
    const { blast } = this.#world
    const random = this.#random
    if (!blast) return
    blast.show.boom(this.#spot.set(x, y, z), { size: size * 0.75, floor: -50, mark: false })
    for (let i = 0; i < 10; i++) {
      const turn = random() * TAU
      const out = 2 + random() * 5
      this.ember(x, y, z, Math.cos(turn) * out, 3 + random() * 5, Math.sin(turn) * out)
    }
  }

  stars(x: number, y: number, z: number, count: number, speed = 5, size = 0.4) {
    this.#world.blast?.show.stars(x, y, z, count, speed, size)
  }

  pop(x: number, y: number, z: number, size: number) {
    this.#world.blast?.show.pop(x, y, z, size)
  }

  slap(x: number, y: number, z: number) {
    const random = this.#random
    this.pop(x, y + 3.1, z, 0.55)
    for (let i = 0; i < 7; i++) {
      const turn = ((i + random() * 0.6) / 7) * TAU
      const c = Math.cos(turn)
      const s = Math.sin(turn)
      this.puff('steam', x + c * 2.1, y + 0.2, z + s * 2.6, 0.5 + random() * 0.3, 0.6, c * 2.6, 0.7, s * 2.6)
    }
  }

  planks(x: number, y: number, z: number, count: number, power: number, vx = 0, vz = 0) {
    const random = this.#random
    const many = this.reduced() ? Math.ceil(count / 2) : count
    for (let i = 0; i < many; i++) {
      const turn = random() * TAU
      const out = (1.5 + random() * 3.5) * power
      this.bits?.toss(WOOD[i % WOOD.length], x + Math.cos(turn) * 0.6, y + random() * 1.2, z + Math.sin(turn) * 0.6, vx + Math.cos(turn) * out, (3.5 + random() * 5) * power, vz + Math.sin(turn) * out, 0.75 + random() * 0.6)
    }
  }

  rags(x: number, y: number, z: number, count: number, vx = 0, vz = 0) {
    const random = this.#random
    for (let i = 0; i < count; i++) {
      const turn = random() * TAU
      const out = 1.5 + random() * 2.5
      this.bits?.toss('rag', x + Math.cos(turn) * 1.2, y + (random() - 0.5) * 2.4, z + Math.sin(turn) * 1.2, vx + Math.cos(turn) * out, 1.5 + random() * 3, vz + Math.sin(turn) * out, 0.9 + random() * 0.7, 6)
    }
  }

  sound(name: Cue, x: number, y: number, z: number, volume: number, rate = 1, near = 14, gap = 0) {
    if (volume * near < FAINT * this.away(x, z)) return
    const last = this.#quiet.get(name) ?? -9
    if (gap && this.time - last < gap) return
    this.#quiet.set(name, this.time)
    this.#world.audio.play(name as ClipName, { position: this.#spot.set(x, y, z), volume, rate: rate * (0.94 + Math.random() * 0.12), near })
  }

  grumble(x: number, y: number, z: number, volume = 0.8) {
    if (this.time - this.#growl < 1.4) return
    this.#growl = this.time
    this.sound('shout', x, y, z, 0.8 * volume, 0.94, 16)
  }

  shake(x: number, z: number, force: number, reach = 60) {
    if (this.reduced()) return
    const { position } = this.#world.engine.ctx.car
    const away = Math.hypot(x - position.x, z - position.z)
    const k = force * clamp(1 - away / reach)
    if (k > 0.03) this.#world.rig.kick(Math.min(0.9, k))
  }
}
