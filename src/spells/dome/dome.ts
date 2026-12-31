import { Color, Vector3, type SpotLight } from 'three/webgpu'
import { magic } from '../../audio/magic.ts'
import type { Sight } from '../../core/sight.ts'
import { clamp, damp, smooth } from '../../happenings/ease.ts'
import type { World } from '../../world/world.ts'
import type { Guest } from '../aloft/flock.ts'
import { DOWN } from '../aloft/room.ts'
import { bed, Blooms, type Bed } from '../draw/blooms.ts'
import { Bubbles } from '../draw/bubbles.ts'
import { Shield } from '../draw/shield.ts'
import { Garden, type Bubble, type Floor } from './garden.ts'
import { Shell } from './shell.ts'
import { FALL, FUSE, surprise } from './surprise.ts'

const FAR = 240
const HAZE = 80
const FADE = 1.2
const NEAR = 110
const FLOWERS = 36
const BUBBLES = 48
const AGAIN = 40
const LEAP = 8
const STAYED = 5
const PROOF = 2.4
const LATEST = 8
const ANEW = 100
const REST = [6, 6] as const
const SIGH = 1.3
const UPON = 1.6
const UNDER = 5
const LEVEL = 2.2
const WARM = new Color(1, 0.62, 0.28)
const SAYS = {
  safe: { en: 'SAFE MODE.', pt: 'MODO SEGURO.' },
  safeHint: { en: 'In here, bombs turn into flowers.', pt: 'Aqui dentro, bomba vira flor.' },
  wild: { en: 'SAFE MODE OFF.', pt: 'FIM DO MODO SEGURO.' },
  wildHint: { en: 'Good luck out there.', pt: 'Boa sorte aí fora.' }
}

export type Caller = Guest & { able: boolean }
type Point = { region: string; at: [number, number, number]; radius: number; height: number }

export class Dome {
  readonly shell: Shell
  readonly shield: Shield
  readonly blooms: Blooms
  readonly bubbles = new Bubbles(BUBBLES)
  readonly garden = new Garden(FLOWERS, BUBBLES)
  readonly region: string
  #world: World
  #off: (() => void)[]
  #inside: boolean | null = null
  #stay = 0
  #again = 0
  #proof = 0
  #word = 0
  #anew = 0
  #idle: number = REST[0]
  #sigh = SIGH
  #veil = 0
  #warm = 0
  readonly #beam: SpotLight
  readonly #cool: Color
  readonly #last = { x: 0, y: -900, z: 0 }
  readonly #from = { x: 0, y: 0, z: 0 }
  readonly #spot = new Vector3()

  static async create(world: World) {
    const point = world.regions.points('dome')[0] as unknown as Point | undefined
    return point ? new Dome(world, point, await bed(world.engine.ctx.assets)) : null
  }

  private constructor(world: World, { region, at: [x, y, z], radius, height }: Point, moulds: Bed) {
    this.#world = world
    this.region = region
    this.shell = new Shell({ x, y, z }, radius, height)
    const { ground, events } = world.engine.ctx
    this.shield = new Shield(this.shell, (a, b) => ground.height(a, b))
    this.blooms = new Blooms(moulds, FLOWERS)
    this.#beam = world.car.signals.beams[0]
    this.#cool = this.#beam.color.clone()
    this.#off = [
      events.on('boom', ({ position, radius: reach }) => {
        const away = this.shell.away(position)
        if (away > 0 && away < reach + 4) this.shell.touch(position, 1.3, reach * 1.8)
      })
    ]
  }

  get ready() {
    return this.#world.regions.ready.has(this.region)
  }

  holds(spot: { x: number; y: number; z: number }) {
    return this.ready && this.shell.holds(spot)
  }

  touch(spot: { x: number; y: number; z: number }, force = 1, reach = 9) {
    if (this.ready) this.shell.touch(spot, force, reach)
  }

  readonly #floor: Floor = (x, z) => {
    const from = this.#from
    from.x = x
    from.z = z
    const hit = this.#world.physics.cast(from, DOWN, UNDER, 'solid')
    return hit && hit.normal.y > 0.7 && from.y - UPON - hit.point.y < LEVEL ? hit.point.y : null
  }

  tame(at: Vector3, size: number) {
    if (!this.holds(at)) return false
    const { engine, blast } = this.#world
    this.#from.y = at.y + UPON
    this.garden.plant(at, Math.round(9 + size * 4), this.#floor, engine.ctx.camera.position)
    this.garden.blow(at, Math.round(12 + size * 6), 3 + size)
    blast?.show.pop(at.x, at.y, at.z, 1.5 + size, 0.24)
    this.shell.touch(at, 0.6, 46)
    magic.play('pop', { position: at, volume: 1.4, rate: 0.7 })
    magic.play('bubbles', { position: at, volume: 1.2 })
    engine.ctx.events.emit('wonder', { id: 'flowerbomb' })
    if (this.#word > 0) this.#tell()
    return true
  }

  #tell() {
    this.#word = 0
    this.#again = AGAIN
    this.#world.ui.toast(SAYS.safe, SAYS.safeHint, 'haven')
  }

  #cross(guest: Caller, inside: boolean, leapt: boolean) {
    const { ui } = this.#world
    const known = ui.achievements.list.some(({ id, done }) => id === 'flowerbomb' && done)
    if (!leapt) {
      this.shell.touch({ x: guest.x, y: guest.y + 1, z: guest.z }, 1.5, 15)
      magic.play('domeChime', { position: guest, volume: 1.1, rate: inside ? 1 : 0.84 })
    }
    this.#proof = inside && this.#anew <= 0 ? PROOF : 0
    this.#word = known && this.#proof > 0 ? LATEST : 0
    if (inside) {
      if (known && this.#word <= 0 && this.#again <= 0) this.#tell()
      this.#world.engine.ctx.events.emit('wonder', { id: 'safemode' })
    } else if (!leapt && this.#stay > STAYED) ui.toast(SAYS.wild, SAYS.wildHint, 'haven')
    this.#stay = 0
  }

  #prove(dt: number, guest: Caller) {
    if (this.#proof <= 0 || !guest.able) return
    this.#proof -= dt
    if (this.#proof > 0) return
    const { blast, physics, engine } = this.#world
    const spot = surprise(this.shell, physics, guest, engine.ctx.car.forward)
    if (!blast || !spot) return void (this.#proof = 1)
    this.#anew = ANEW
    blast.drop(this.#spot.copy(spot), { fuse: FUSE, fall: FALL })
  }

  #breathe(dt: number) {
    const { shell } = this
    this.#idle -= dt
    this.#sigh -= dt
    if (this.#idle < 0) {
      this.#idle = REST[0] + Math.random() * REST[1]
      const turn = Math.random() * Math.PI * 2
      const { at, radius, height } = shell
      shell.touch({ x: at.x + Math.sin(turn) * radius, y: at.y + height * (0.3 + Math.random() * 0.5), z: at.z + Math.cos(turn) * radius }, 0.3, 13)
    }
    if (this.#sigh > 0) return
    this.#sigh = SIGH * (0.6 + Math.random())
    const turn = Math.random() * Math.PI * 2
    const far = shell.radius * (0.3 + Math.random() * 0.5)
    const spot = { x: shell.at.x + Math.sin(turn) * far, y: 0, z: shell.at.z + Math.cos(turn) * far }
    spot.y = this.#world.engine.ctx.ground.height(spot.x, spot.z) + 0.6
    this.garden.blow(spot, 1, 0.8)
  }

  readonly #gone = ({ at }: Bubble) => {
    if (this.shell.holds(at)) return false
    this.shell.touch(at, 0.45, 2.4)
    return true
  }

  update(dt: number, eye: Vector3, sight: Sight, guest: Caller) {
    const { shell, shield, garden } = this
    const { vehicle, ui } = this.#world
    const last = this.#last
    const far = Math.max(0, Math.hypot(eye.x - shell.at.x, eye.y - shell.at.y, eye.z - shell.at.z) - shell.radius)
    this.#again -= dt
    this.#anew -= dt
    this.#veil = clamp(this.#veil + ((this.ready && far < FAR ? 1 : -1) * dt) / FADE)
    const awake = this.#veil > 0
    if (awake) {
      const inside = shell.holds(guest)
      const leapt = this.#inside === null || Math.hypot(guest.x - last.x, guest.y - last.y, guest.z - last.z) > LEAP
      if (inside !== (this.#inside ?? false)) this.#cross(guest, inside, leapt)
      this.#inside = inside
      this.#stay += dt
      if (inside) {
        vehicle.spare(0.4)
        this.#prove(dt, guest)
        if (this.#word > 0 && (this.#word -= dt) <= 0) this.#tell()
      }
      if (far < NEAR && !ui.settings.reduced) this.#breathe(dt)
      shell.step(dt)
    } else this.#inside = null
    last.x = guest.x
    last.y = guest.y
    last.z = guest.z
    if (this.#inside || this.#warm > 0) {
      this.#warm = damp(this.#warm, this.#inside ? 1 : 0, 2.4, dt)
      if (this.#warm < 0.002) this.#warm = 0
      this.#beam.color.copy(this.#cool).lerp(WARM, this.#warm)
    }
    shield.update(this.#veil * smooth((FAR - far) / HAZE), vehicle.wrecked ? 0 : 1)
    garden.step(dt, this.#gone)
    this.blooms.update(garden.flowers, eye, sight)
    this.bubbles.update(garden.bubbles, sight)
  }

  dispose() {
    for (const off of this.#off) off()
    for (const part of [this.shield, this.blooms, this.bubbles]) part.dispose()
  }
}
