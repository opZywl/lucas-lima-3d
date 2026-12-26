import * as THREE from 'three/webgpu'
import type { Biome } from '../biomes/biome'
import { Corral } from '../biomes/corral'
import type { BodyData, LooseData } from '../biomes/data'
import type { Rest } from '../core/rest'
import type { Ctx } from '../core/context'
import type { Engine } from '../core/engine'
import type { DynamicSpec, Physics, SyncTarget } from '../physics/world'
import { Herd } from './herd'
import { extentOf, settlePart, type Piece } from './parts'
import { clamp } from './random'
import type { Sight } from './sight'

export interface Crowd {
  name: string
  pieces: Piece[]
  body: BodyData
  rows: Pick<LooseData, 'at' | 'yaw' | 'scale' | 'tint'>[]
  reach?: number | null
}

interface Flock {
  herd: Herd
  target: SyncTarget
  radius: number
}

const CELL = 60
const AWAY = 90
const CHECK = 2.4
const LOST = 0.4

const reachOf = (radius: number) => clamp(radius * 250, 60, 700)

const grown = (parts: BodyData['parts'], scale: number): BodyData['parts'] =>
  parts.map((part) => ({
    ...part,
    at: part.at && [part.at[0] * scale, part.at[1] * scale, part.at[2] * scale],
    half: part.half && [part.half[0] * scale, part.half[1] * scale, part.half[2] * scale],
    radius: part.radius && part.radius * scale,
    height: part.height && part.height * scale,
    points: part.points && part.points.map((value) => value * scale)
  }))

export class Loose {
  readonly #ctx: Ctx
  readonly #engine: Engine
  readonly #physics: Physics
  readonly #flocks: Flock[] = []
  readonly #groups: THREE.Group[] = []
  #clock = 0
  #tidy = 0
  count = 0

  constructor(ctx: Ctx, engine: Engine, physics: Physics) {
    this.#ctx = ctx
    this.#engine = engine
    this.#physics = physics
  }

  async add(biome: Biome, pause: Rest = () => null) {
    const { data, protos } = biome
    const crowds: Crowd[] = []
    for (const [name, body] of Object.entries(data.bodies ?? {})) {
      const parts = protos.get(name)
      const rows = (data.loose ?? []).filter((row) => row.proto === name)
      if (!parts?.length || !rows.length) continue
      crowds.push({ name: `${biome.id}/${name}`, pieces: parts.map(settlePart), body, rows, reach: data.protos[name]?.reach })
      await pause()
    }
    await this.place(biome.id, crowds, new Corral(this.#engine.materials, biome.id), pause)
  }

  async place(id: string, crowds: Crowd[], corral: Corral, pause: Rest = () => null) {
    const group = new THREE.Group()
    group.name = `loose ${id}`
    group.matrixAutoUpdate = false
    const thrift = this.#ctx.quality.tier === 'low' ? 0.6 : 1
    for (const { name, pieces, body, rows, reach } of crowds) {
      const extent = extentOf(pieces)
      const parts = Array.isArray(body.parts) && body.parts.length ? body.parts : [{ shape: 'ball' as const, radius: extent.radius * 0.6 }]
      const cells = new Map<string, Crowd['rows']>()
      for (const row of rows) {
        const key = `${Math.floor(row.at[0] / CELL)}_${Math.floor(row.at[2] / CELL)}`
        const list = cells.get(key)
        if (list) list.push(row)
        else cells.set(key, [row])
      }
      for (const [key, list] of cells) {
        const largest = list.reduce((most, row) => Math.max(most, row.scale || 1), 0)
        const herd = new Herd(`${name}/${key}`, list.length, (reach ?? reachOf(extent.radius * largest)) * thrift)
        herd.enter(corral, name, pieces, list.map((row) => row.tint ?? 1))
        const scales = new Float32Array(list.length)
        const specs: DynamicSpec[] = list.map((row, i) => {
          const scale = row.scale || 1
          scales[i] = scale
          return {
            id: `${name}/${key}/${i}`,
            mass: Math.max(0.05, (body.mass || 1) * scale ** 3),
            impact: body.impact ?? 'wood',
            at: row.at,
            yaw: row.yaw,
            parts: grown(parts, scale),
            friction: body.friction,
            restitution: body.restitution,
            sinkRatio: body.sinkRatio,
            sleeping: true
          } as DynamicSpec
        })
        const handles = this.#physics.addDynamics(specs)
        const flock: Flock = { herd, target: { handles, matrices: herd.matrices, scales, seen: 0 }, radius: extent.radius * largest }
        this.#physics.sync(flock.target)
        herd.gather(flock.radius)
        herd.commit()
        for (const mesh of herd.meshes) group.add(mesh)
        this.#flocks.push(flock)
        this.count += list.length
        await pause()
      }
    }
    for (const batch of await corral.close(`loose ${id}`, { fine: true, snowy: id.endsWith('natal'), rest: pause })) group.add(batch as unknown as THREE.Object3D)
    if (!group.children.length) return
    await this.#engine.warm(group)
    this.#ctx.scene.add(group)
    this.#groups.push(group)
  }

  tidy() {
    this.#tidy = 0.35
  }

  update(dt: number, sight: Sight) {
    for (const { herd, target, radius } of this.#flocks) {
      const seen = sight.gap(herd.sphere) < herd.reach
      herd.visible = seen
      if (!this.#physics.sync(target)) continue
      herd.gather(radius)
      herd.commit()
    }
    this.#clock += dt
    if (this.#clock > CHECK) {
      this.#clock = 0
      this.#physics.resetFar(LOST, AWAY)
      this.#physics.tidy(AWAY)
    }
    if (!this.#tidy) return
    this.#tidy = Math.max(0, this.#tidy - dt)
    if (!this.#tidy) this.#physics.tidy(9)
  }

  dispose() {
    for (const group of this.#groups) group.removeFromParent()
    for (const { herd } of this.#flocks) herd.dispose()
    this.#flocks.length = 0
  }
}
