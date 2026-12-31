import { Quaternion, Vector3 } from 'three/webgpu'
import { magic } from '../../audio/magic.ts'
import { clamp, smooth } from '../../happenings/ease.ts'
import type { Prompt } from '../../types.ts'
import { placeName } from '../../ui/labels.ts'
import type { World } from '../../world/world.ts'
import type { Glass } from './glass.ts'
import type { Pane } from './pane.ts'
import type { Tunnel } from './tunnel.ts'

const NEAR = 9
const BUMPER = 2.15
const TOUCH = 3.2
const PUSH = 0.6
const HEADING = 0.45
const DIVE = 0.95
const INTO = 1.9
const LEAP = 0.62
const CLOSED = 0.5
const JUMP = 24
const PATIENCE = 16

type Stage = 'open' | 'dive' | 'away'

const UP = new Vector3(0, 1, 0)
const quat = new Quaternion()

export const promptOf = ({ biome }: Pane): Prompt => {
  const name = placeName(biome!)
  return { id: `mirror-${biome}`, label: { en: `STEP THROUGH. ${name.en}.`, pt: `ATRAVESSAR. ${name.pt}.` } }
}

export class Passage {
  stage: Stage = 'open'
  index = -1
  readonly hang = true
  readonly leave = { x: 0, y: 0, z: 0 }
  #world: World
  #panes: readonly Pane[]
  #glass: Glass
  #tunnel: Tunnel
  #prompts: (Prompt | null)[]
  #offered = -1
  #age = 0
  #gap = 99
  #from = new Vector3()
  #to = new Vector3()
  #turn = new Quaternion()
  #goal = new Quaternion()
  #off: () => void

  constructor(world: World, panes: readonly Pane[], glass: Glass, tunnel: Tunnel) {
    this.#world = world
    this.#panes = panes
    this.#glass = glass
    this.#tunnel = tunnel
    this.#prompts = panes.map((pane) => (pane.biome ? promptOf(pane) : null))
    this.#off = world.input.on('interact', () => this.#offered >= 0 && this.#free && this.dive(this.#offered))
  }

  get #free() {
    const { started, paused, input, vehicle } = this.#world
    return started && !paused && input.mode === 'drive' && !vehicle.ride && !vehicle.wrecked
  }

  #offer(index: number) {
    if (index === this.#offered) return
    this.#offered = index
    this.#world.ui.prompt(index < 0 ? null : this.#prompts[index])
  }

  #seek() {
    const { position, forward } = this.#world.engine.ctx.car
    let best = -1
    let least = NEAR
    for (let i = 0; i < this.#panes.length; i++) {
      const pane = this.#panes[i]
      if (!pane.biome || !pane.faces(position.x, position.y, position.z, NEAR, 0.6)) continue
      const gap = pane.ahead(position.x, position.z)
      if (gap > least || -(forward.x * pane.nx + forward.z * pane.nz) < HEADING) continue
      best = i
      least = gap
    }
    this.#gap = least
    return best
  }

  dive(index: number) {
    const { vehicle, engine, audio, rig } = this.#world
    const pane = this.#panes[index]
    if (!vehicle.carry(this)) return false
    const { position } = engine.ctx.car
    const at = vehicle.body.translation()
    const turn = vehicle.body.rotation()
    this.index = index
    this.stage = 'dive'
    this.#age = 0
    this.#from.set(at.x, at.y, at.z)
    const aside = clamp(pane.aside(at.x, at.z), 1.3 - pane.wide / 2, pane.wide / 2 - 1.3)
    this.#to.set(pane.at[0] - pane.nx * INTO + pane.nz * aside * 0.4, Math.max(at.y, pane.at[1] + 0.02), pane.at[2] - pane.nz * INTO - pane.nx * aside * 0.4)
    this.#turn.set(turn.x, turn.y, turn.z, turn.w)
    this.#goal.setFromAxisAngle(UP, Math.atan2(pane.nx, pane.nz))
    this.#offer(-1)
    this.#tunnel.dress(pane.biome!)
    this.#glass.ripple(index, aside, position.y - pane.at[1] + 0.4, 1.5)
    magic.play('mirrorIn', { position, volume: 1 })
    audio.play('splash', { position, volume: 0.35, rate: 1.5 })
    rig.kick(0.35)
    return true
  }

  carry(real: number, position: { x: number; y: number; z: number }, rotation: { x: number; y: number; z: number; w: number }) {
    this.#age += real
    const k = this.#age / DIVE
    const share = k < 1 ? 1 - (1 - k) ** 2 : 1
    const { x, y, z } = this.#from
    position.x = x + (this.#to.x - x) * share
    position.y = y + (this.#to.y - y) * share + Math.sin(Math.min(1, k) * Math.PI) * 0.12
    position.z = z + (this.#to.z - z) * share
    const { x: a, y: b, z: c, w: d } = quat.slerpQuaternions(this.#turn, this.#goal, smooth(k * 1.4))
    rotation.x = a
    rotation.y = b
    rotation.z = c
    rotation.w = d
    return this.stage !== 'open'
  }

  #travel() {
    const { ui, engine } = this.#world
    this.stage = 'away'
    engine.ctx.events.emit('wonder', { id: 'otherside', part: this.#panes[this.index].biome! })
    ui.travel(this.#panes[this.index].biome!)
  }

  #arrive() {
    const { position } = this.#world.engine.ctx.car
    this.stage = 'open'
    this.index = -1
    this.#tunnel.show(0, 0)
    magic.play('mirrorOut', { position, volume: 1 })
  }

  update(dt: number, calm: boolean) {
    const { vehicle, engine } = this.#world
    const { position, velocity } = engine.ctx.car
    if (this.stage === 'open') {
      const found = this.#free ? this.#seek() : -1
      this.#offer(found)
      if (found < 0) return
      const pane = this.#panes[found]
      const near = clamp((TOUCH + 4 - this.#gap) / 5)
      this.#glass.greet(found, position.x, position.y + 0.6, position.z, dt, near)
      const pushes = -(velocity.x * pane.nx + velocity.z * pane.nz) > PUSH
      if (pushes && this.#gap < BUMPER && Math.abs(pane.aside(position.x, position.z)) < pane.wide / 2 - 0.5) this.dive(found)
      return
    }
    const gone = Math.hypot(position.x - this.#to.x, position.z - this.#to.z) > JUMP
    if (gone || this.#age > PATIENCE || !vehicle.ride) return this.#arrive()
    if (!calm) this.#tunnel.show(clamp((this.#age - LEAP * 0.35) / CLOSED), dt)
    if (this.stage === 'dive' && this.#age > LEAP + 0.25) this.#travel()
  }

  quit() {
    this.#offer(-1)
  }

  dispose() {
    this.#off()
    this.quit()
  }
}
