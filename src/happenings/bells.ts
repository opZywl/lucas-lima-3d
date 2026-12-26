import { Group, Mesh, Quaternion, Vector3 } from 'three/webgpu'
import type { BiomeId, Prompt } from '../types'
import places from '@shared/happenings.json'
import { Spring } from './ease'
import type { Kit } from './kit'
import type { Mark } from './marks'
import { Toll } from './rules/toll'
import { GOLD, WHITE, tone } from './tones'

const PIVOT = 4.12
const REACH = 7
const SEEN = 260
const CALLING = 55
const WIDE = 2.1
const LONG = 3
const HUSH = 2.5
const X = new Vector3(1, 0, 0)
const Y = new Vector3(0, 1, 0)
const YELLOW = tone('#ffd447')
const PROMPT: Prompt = { id: 'bell', label: { en: 'Ring the bell', pt: 'Tocar o sino' } }

interface Bell {
  biome: BiomeId
  x: number
  y: number
  z: number
  yaw: number
  frame: Mesh
  body: Mesh
  tongue: Mesh
  toll: Toll
  give: Spring
  turn: Quaternion
  hush: number
  idle: number
}

export class Bells {
  readonly group = new Group()
  readonly all: Bell[] = []
  #kit: Kit
  #ring: (biome: BiomeId) => boolean
  #free: () => boolean
  #shown = false
  #near: Bell | null = null
  #mark: Mark | null = null
  #spin = new Quaternion()

  constructor(kit: Kit, ring: (biome: BiomeId) => boolean, free: () => boolean) {
    this.#kit = kit
    this.#ring = ring
    this.#free = free
    this.group.name = 'bells'
  }

  async enter() {
    const { models, world } = this.#kit
    await models.load()
    for (const [biome, { at, yaw }] of Object.entries(places.bells) as [BiomeId, { at: number[]; yaw: number }][]) {
      const [x, y, z] = at
      const angle = (yaw * Math.PI) / 180
      const make = (name: string) => {
        const mesh = new Mesh(models.get(name), models.paint)
        mesh.name = `${name} ${biome}`
        mesh.castShadow = mesh.receiveShadow = true
        this.group.add(mesh)
        return mesh
      }
      const frame = make(`frame_${biome}`)
      const body = make('bell')
      const tongue = make('clapper')
      const turn = new Quaternion().setFromAxisAngle(Y, angle)
      frame.position.set(x, y, z)
      frame.quaternion.copy(turn)
      frame.updateMatrix()
      frame.matrixAutoUpdate = false
      for (const part of [body, tongue]) {
        part.position.set(x, y + PIVOT, z)
        part.quaternion.copy(turn)
      }
      this.all.push({ biome, x, y, z, yaw: angle, frame, body, tongue, toll: new Toll(), give: new Spring(1, 260, 9), turn, hush: 0, idle: Math.random() * 9 })
      const posts = [-2.64, 2.64].map((side) => ({ shape: 'box' as const, at: [x + Math.cos(angle) * side, y + 2.2, z - Math.sin(angle) * side], half: [0.34, 2.2, 0.34], yaw: angle, surface: 'wood' as const, slender: true }))
      world.physics.addStatics(posts)
    }
    await Promise.all([this.#kit.enter(this.group), this.#kit.bits.prepare(['hoop*', 'star*'])])
    world.input.on('interact', () => this.#press())
  }

  #press() {
    if (this.#near && this.#shown) {
      const loud = this.#near.toll.shove(this.#side(this.#near) || 1, 4)
      this.#sound(this.#near, loud, true)
    }
  }

  #side(bell: Bell) {
    const { position } = this.#kit.car
    return Math.sin(bell.yaw) * (position.x - bell.x) + Math.cos(bell.yaw) * (position.z - bell.z) > 0 ? 1 : -1
  }

  #under(bell: Bell) {
    const { position } = this.#kit.car
    const { flow, pace } = this.#kit
    const dx = position.x - bell.x
    const dz = position.z - bell.z
    const c = Math.cos(bell.yaw)
    const s = Math.sin(bell.yaw)
    const across = c * dx - s * dz
    const along = s * dx + c * dz
    if (Math.abs(across) > WIDE || Math.abs(along) > LONG || Math.abs(position.y - bell.y) > 2.4) return 0
    const moving = s * flow.x + c * flow.z
    if (pace < 0.4) return bell.toll.angle ? -Math.sign(moving || -bell.toll.angle) : 0
    return moving > 0 ? -1 : 1
  }

  #sound(bell: Bell, loud: number, struck: boolean) {
    const kit = this.#kit
    const y = bell.y + PIVOT - 1.6
    kit.voice.say('bell', { position: { x: bell.x, y, z: bell.z }, volume: loud, near: 22, rate: 0.98 + Math.random() * 0.04 })
    bell.give.speed += loud * 2.2
    kit.bits.toss({ shape: 'hoop*', count: 1, x: bell.x, y, z: bell.z, colors: [YELLOW], out: 0, up: 0, size: 4.4 * loud, vary: 0, life: 0.5, gravity: 0, spin: 0, spread: 0, end: 1.5 })
    if (!struck) return
    kit.bits.toss({ shape: 'star*', count: 7, x: bell.x, y, z: bell.z, colors: [...GOLD, WHITE], out: 6, up: 4, size: 0.5, life: 0.8, gravity: 7, drag: 1.4 })
    kit.shake(0.12 * loud, bell.x, bell.z)
    if (bell.hush > 0) return
    bell.hush = HUSH
    this.#ring(bell.biome)
  }

  #offer(near: Bell | null) {
    const { world } = this.#kit
    const { position } = this.#kit.car
    const free = !!near && this.#free() && near.hush <= 0 && !world.ui.modal && world.game.guide.nearest(position.x, position.y, position.z) < 0
    if (free === this.#shown) return
    this.#shown = free
    if (free) world.ui.prompt(PROMPT)
    else if (world.game.guide.nearest(position.x, position.y, position.z) < 0) world.ui.prompt(null)
  }

  #call(near: Bell | null, away: number) {
    const { marks } = this.#kit
    const wanted = near && this.#free() && away < CALLING ? near : null
    if (!wanted) {
      this.#mark?.free()
      this.#mark = null
      return
    }
    this.#mark ??= marks.take()
    this.#mark?.set({ x: wanted.x, y: wanted.y, z: wanted.z, radius: 0.01, alpha: 0, color: YELLOW, arrow: 6.6 })
  }

  step(dt: number) {
    let closest: Bell | null = null
    let least = Infinity
    for (const bell of this.all) {
      const away = this.#kit.away(bell.x, bell.z)
      if (away < least) [closest, least] = [bell, away]
      const seen = away < SEEN
      bell.frame.visible = bell.body.visible = bell.tongue.visible = seen
      bell.hush = Math.max(0, bell.hush - dt)
      if (!seen) continue
      const under = away < 6 ? this.#under(bell) : 0
      const loud = bell.toll.step(dt, under, this.#kit.pace)
      if (loud > 0.12) this.#sound(bell, loud, under !== 0)
      bell.idle += dt
      const breeze = Math.sin(bell.idle * 1.1) * 0.035 + Math.sin(bell.idle * 2.3) * 0.015
      const angle = bell.toll.angle + breeze
      const size = bell.give.step(dt)
      const wide = 1 + (1 - size) * 0.7
      bell.body.quaternion.copy(bell.turn).multiply(this.#spin.setFromAxisAngle(X, angle))
      bell.body.scale.set(wide, size, wide)
      bell.tongue.quaternion.copy(bell.turn).multiply(this.#spin.setFromAxisAngle(X, angle + bell.toll.tongue))
    }
    this.#near = closest && least < REACH ? closest : null
    this.#offer(this.#near)
    this.#call(closest, least)
  }
}
