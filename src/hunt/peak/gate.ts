import { Mesh, Quaternion, Vector3, type Group } from 'three/webgpu'
import type { Rest } from '../../core/rest.ts'
import type { World } from '../../world/world.ts'
import { HALO, POOL, type Glow } from '../draw/glow.ts'
import type { Player, Troupe } from '../draw/troupe.ts'
import { clamp, swept, type Mover, type Random } from '../maths.ts'
import type { Fx } from '../show/fx.ts'
import { Topple, type Turned } from '../show/topple.ts'
import type { Dread } from './dread.ts'
import { GATE, RAILS, atGate, type Rail } from './plan.ts'
import type { Scenery } from './scenery.ts'

type Eye = { readonly x: number; readonly y: number; readonly z: number }

interface Piece {
  readonly rail: Rail
  readonly parts: Player[]
  readonly base: Turned
  readonly fall: Topple
  readonly lamp: { x: number; y: number; z: number } | null
}

interface Line {
  readonly text: string
  readonly at: [number, number, number]
  readonly size: number
  readonly width: number
  readonly color: string
  readonly glow: number
}

interface Page {
  readonly mesh: Mesh
  readonly player: Player
  readonly roll: number
}

export interface Hinge {
  readonly world: World
  readonly troupe: Troupe
  readonly fx: Fx
  readonly glow: Glow
  readonly random: Random
  readonly brake: (keep: number) => void
}

const AWAKE = 280
const LIVELY = 130
const READ = 170
const LIT = 260
const REACH = 0.8
const FAST = 3
const MEND = 95
const LOST = 18
const STIFF = 9
const DAMP = 0.55
const BREEZE = 0.34
const LAMP = [1, 0.62, 0.22] as const
const INK = '#fff1cf'
const line = (text: string, y: number, size: number, width: number, x: number, z: number): Line => ({ text, at: [x, y, z], size, width, color: INK, glow: 0.55 })
const GATE_LINES = [line('PAST HERE,||DAQUI PRA FRENTE,', 4.45, 0.52, 4.6, -0.3, -0.1), line('ONLY HIM.||SÓ ELE.', 3.8, 0.58, 4.6, -0.3, -0.1)]
const WARN_LINES = [line('NO HONKING.||NÃO BUZINE.', 2.02, 0.34, 2.2, -0.16, -0.145), line('HE IS||ELE ESTÁ', 1.6, 0.34, 2.2, -0.16, -0.145), line('ASLEEP.||DORMINDO.', 1.19, 0.34, 2.2, -0.16, -0.145)]

export class Gate {
  readonly player: Player
  readonly pieces: Piece[]
  away = Infinity
  lean = 0
  jingle = 0
  readonly #hinge: Hinge
  readonly #dread: Dread
  readonly #swing: number
  readonly #north: number
  readonly #south: number
  readonly #rope: number
  readonly #lamps: { x: number; y: number; z: number }[]
  readonly #pages: Page[] = []
  readonly #solids: number[]
  readonly #turned: Turned = { x: 0, y: 0, z: 0, w: 1 }
  readonly #spin = new Quaternion()
  readonly #tilt = new Quaternion()
  readonly #arm = new Vector3()
  readonly #one = new Vector3(1, 1, 1)
  #pace = 0
  #past = 0
  #ring = 4
  #lost = 0
  #afraid = false
  #lit = false

  constructor(hinge: Hinge, scenery: Scenery, dread: Dread) {
    this.#hinge = hinge
    this.#dread = dread
    const { world, troupe } = hinge
    const { ground } = world.engine.ctx
    this.player = troupe.cast('gate', 'peak0', { far: 420, fine: 46 })
    this.player.at(GATE.x, ground.height(GATE.x, GATE.z) - 0.04, GATE.z, GATE.yaw)
    this.player.still = true
    this.player.aim()
    this.#swing = this.player.bone('swing')
    this.#north = this.player.bone('north')
    this.#south = this.player.bone('south')
    this.#rope = this.player.model.bones[1][3]
    const { marks } = this.player.model
    this.#lamps = ['lamp0', 'lamp1'].map((name) => this.player.point(marks[name][0], marks[name][1], marks[name][2], { x: 0, y: 0, z: 0 }))
    this.pieces = RAILS.map((rail, i) => {
      const wide = rail.half > 1 ? rail.half : 0
      const coat = i % 2 ? 'peak1' : 'peak0'
      const kinds = rail.kind === 'fenceB' ? [rail.kind, 'garland'] : [rail.kind]
      const parts = kinds.map((kind) => scenery.lay(kind, coat, rail.at, rail.yaw, wide, 0))
      const [first] = parts
      first.aim()
      const mark = first.model.marks.lamp
      return {
        rail,
        parts,
        base: { x: first.q0, y: first.q1, z: first.q2, w: first.q3 },
        fall: new Topple(1.36, 8),
        lamp: mark ? first.point(mark[0], mark[1], mark[2], { x: 0, y: 0, z: 0 }) : null
      }
    })
    this.#solids = world.physics.addStatics([1, -1].map((side) => {
      const [x, z] = atGate(side * GATE.half, 0)
      return { shape: 'box', at: [x, ground.height(x, z) + 1.6, z], half: [0.2, 1.8, 0.2], yaw: GATE.yaw, surface: 'wood' }
    }))
  }

  async write(group: Group, rest: Rest) {
    const { texts } = this.#hinge.world.content ?? {}
    if (!texts) return
    const warn = this.pieces.find(({ rail }) => rail.kind === 'warn')!.parts[0]
    for (const [player, lines, roll] of [[this.player, GATE_LINES, 0.036], [warn, WARN_LINES, 0]] as const) {
      const signs = texts.signs([...lines])
      await texts.prepare(signs, rest)
      const { geometry, material, follow } = texts.letter(signs, null)
      const mesh = new Mesh(geometry, material)
      mesh.name = 'peak letters'
      mesh.renderOrder = 3
      mesh.matrixAutoUpdate = false
      follow((next) => {
        const old = mesh.geometry
        mesh.geometry = next
        old.dispose()
      })
      const page = { mesh, player, roll }
      this.#pages.push(page)
      this.#place(page)
      group.add(mesh)
    }
  }

  #place({ mesh, player, roll }: Page) {
    const high = player === this.player ? this.#rope : 0
    const spin = this.#spin.set(player.q0, player.q1, player.q2, player.q3)
    const arm = this.#arm.set(0, high, 0).applyQuaternion(spin)
    const x = player.x + arm.x
    const y = player.y + arm.y
    const z = player.z + arm.z
    const lean = high ? this.lean : 0
    spin.multiply(this.#tilt.set(Math.sin(lean / 2), 0, 0, Math.cos(lean / 2)))
    if (roll) spin.multiply(this.#tilt.set(0, 0, Math.sin(roll / 2), Math.cos(roll / 2)))
    arm.set(0, -high, 0).applyQuaternion(spin)
    mesh.matrix.compose(arm.set(x + arm.x, y + arm.y, z + arm.z), spin, this.#one)
    mesh.matrixWorldNeedsUpdate = true
  }

  shake(power: number, loud: number) {
    const { fx } = this.#hinge
    this.#pace += power * (fx.reduced() ? 0.35 : 1) * (this.#pace < 0 ? -1 : 1)
    this.jingle = Math.max(this.jingle, clamp(0.4 + power))
    fx.sound('chime', GATE.x, this.player.y + 5.2, GATE.z, loud, 1, 22, 0.35)
  }

  step(dt: number, time: number, car: Mover & { readonly y: number; readonly speed: number }, eye: Eye) {
    this.away = Math.hypot(eye.x - GATE.x, eye.z - GATE.z)
    this.#mend(dt)
    for (const { mesh } of this.#pages) mesh.visible = this.away < READ
    if (this.away > AWAKE) return
    this.#crash(car)
    this.#fall(dt)
    this.#sway(dt, time, car)
    this.#shine()
  }

  #sway(dt: number, time: number, car: Mover & { readonly y: number; readonly speed: number }) {
    const { player } = this
    const { fx, random } = this.#hinge
    if (this.away > LIVELY) {
      if (!player.still) player.settled = false
      player.still = true
      this.#lit = this.#dread.home
      return
    }
    player.still = false
    const dx = car.x - GATE.x
    const dz = car.z - GATE.z
    const past = dx * Math.sin(GATE.yaw) + dz * Math.cos(GATE.yaw)
    const side = dx * Math.cos(GATE.yaw) - dz * Math.sin(GATE.yaw)
    if (past * this.#past < 0 && Math.abs(side) < GATE.half && Math.abs(past - this.#past) < 8) this.shake(0.12 + car.speed * 0.024, 0.5 + car.speed * 0.02)
    this.#past = past
    const dread = this.#dread
    const afraid = dread.calm < 1.5 || dread.over(GATE.x, GATE.z, 90)
    if (afraid && !this.#afraid) this.shake(0.8, 1)
    this.#afraid = afraid
    if (dread.home && !this.#lit) this.shake(0.9, 1)
    this.#lit = dread.home
    this.#ring -= dt
    if (this.#ring < 0) {
      this.#ring = (dread.home ? 4 : 7) + random() * (dread.home ? 6 : 12)
      if (this.away < 60) this.shake(0.1 + random() * 0.12, 0.3)
    }
    const wind = Math.sin(time * 0.83) * 0.6 + Math.sin(time * 1.97 + 1) * 0.4
    this.#pace += (wind * BREEZE * (fx.reduced() ? 0.3 : 1) - this.lean * STIFF - this.#pace * DAMP) * dt
    this.lean = clamp(this.lean + this.#pace * dt, -0.6, 0.6)
    this.jingle *= Math.exp(-dt * 0.9)
    const trill = Math.sin(time * 13) * this.jingle * 0.22
    player.turn(this.#swing, this.lean)
    player.turn(this.#north, this.lean * 0.9 + trill, 0, trill * 0.5)
    player.turn(this.#south, this.lean * 0.9 - trill, 0, trill * 0.5)
    const [page] = this.#pages
    if (page) this.#place(page)
  }

  #crash(car: Mover & { readonly y: number; readonly speed: number }) {
    if (car.speed < FAST) return
    const { fx, brake } = this.#hinge
    for (const { rail, fall, parts } of this.pieces) {
      const [first] = parts
      if (fall.state !== 'up' || Math.abs(car.y - first.y) > 3) continue
      const c = Math.cos(rail.yaw)
      const s = -Math.sin(rail.yaw)
      const along = clamp((car.x - first.x) * c + (car.z - first.z) * s, -rail.half, rail.half)
      const x = first.x + c * along
      const z = first.z + s * along
      if (swept(car, x, z, 0.12) > REACH + 0.5 || !fall.push(car.vx, car.vz, 1.5)) continue
      for (const part of parts) part.still = false
      fx.planks(x, first.y + 0.8, z, 5, 0.8, car.vx * 0.3, car.vz * 0.3)
      fx.sound('wood', x, first.y, z, 0.9, 1.1)
      if (parts.length > 1) fx.sound('chime', x, first.y + 1.2, z, 0.8, 1.2, 18, 0.2)
      brake(0.95)
    }
  }

  #fall(dt: number) {
    const { fx } = this.#hinge
    for (const { fall, parts, base } of this.pieces) {
      if (fall.state !== 'fall') continue
      const [first] = parts
      if (fall.step(dt)) {
        fx.sound('thump', first.x, first.y, first.z, 0.6, 1.3, 16)
        for (let i = 0; i < 4; i++) fx.puff('steam', first.x - fall.az * (0.6 + i * 0.4), first.y + 0.2, first.z + fall.ax * (0.6 + i * 0.4), 0.6, 0.7, (i - 1.5) * 0.9, 0.8, 0)
      }
      const { x, y, z, w } = fall.tip(base, this.#turned)
      const done = (fall.state as string) === 'down'
      for (const part of parts) {
        part.bind(x, y, z, w)
        if (done) part.settled = !(part.still = true)
      }
      for (const page of this.#pages) if (page.player === first) this.#place(page)
    }
  }

  #mend(dt: number) {
    const broken = this.pieces.some(({ fall }) => fall.state !== 'up')
    if (!broken || this.away < MEND) {
      this.#lost = 0
      return
    }
    this.#lost += dt
    if (this.#lost < LOST || (this.away < 340 && this.#hinge.troupe.sight.sees(GATE.x + 14, this.player.y + 2, GATE.z, 34))) return
    this.#lost = 0
    for (const { fall, parts, base } of this.pieces) {
      fall.reset()
      for (const part of parts) {
        part.bind(base.x, base.y, base.z, base.w)
        part.settled = !(part.still = true)
      }
      for (const page of this.#pages) if (page.player === parts[0]) this.#place(page)
    }
  }

  #shine() {
    if (this.away > LIT) return
    const { glow } = this.#hinge
    const [r, g, b] = LAMP
    for (const { x, y, z } of this.#lamps) {
      glow.add(HALO, x, y, z, 2.3, r, g, b)
      glow.add(POOL, x, this.player.y + 0.12, z, 3.6, r * 0.5, g * 0.5, b * 0.5)
    }
    for (const { lamp, fall, parts } of this.pieces) {
      if (!lamp || fall.state !== 'up') continue
      glow.add(HALO, lamp.x, lamp.y, lamp.z, 1.5, r, g, b)
      glow.add(POOL, lamp.x, parts[0].y + 0.3, lamp.z, 2.3, r * 0.45, g * 0.45, b * 0.45)
    }
  }

  dispose() {
    this.#hinge.world.physics.removeStatics(this.#solids)
    for (const { mesh } of this.#pages) mesh.geometry.dispose()
  }
}
