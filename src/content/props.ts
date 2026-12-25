import * as THREE from 'three/webgpu'
import type { Biome } from '../biomes/biome'
import type { BodyData, PropData } from '../biomes/data'
import { instanceChunks, partsOf, type Part } from '../biomes/instances'
import type { Ctx } from '../core/context'
import type { Engine } from '../core/engine'
import { SPECS } from '../core/materials'
import { LIGHT, STATIC } from '../physics/groups'
import type { Physics, StaticSpec } from '../physics/world'
import type { ImpactKind, Surface } from '../types'
import type { Crowd, Loose } from './loose'
import { extentOf, settlePart, type Extent } from './parts'
import { clamp } from './random'
import type { Sight } from './sight'

type Shape = BodyData['parts'][number]

interface PropSpec {
  file?: string
  model?: string
  path?: string
  group?: string
  node?: string
  mass?: number
  shape?: string
  impact?: ImpactKind
  surface?: Surface
  dynamic?: boolean
  friction?: number
  restitution?: number
  sinkRatio?: number
  parts?: Shape[]
  colliders?: Shape[]
  nets?: Shape[]
  reach?: number
  shadow?: boolean
  solid?: boolean
}

interface Model {
  parts: Part[]
  extent: Extent
  spec: PropSpec
}

const tables = import.meta.glob('../../shared/props.json', { eager: true, import: 'default' }) as Record<string, unknown>
const SURFACES: Partial<Record<ImpactKind, Surface>> = { wood: 'wood', stone: 'stone', metal: 'metal', snow: 'snow', sand: 'sand', glass: 'stone', plastic: 'wood', ball: 'wood', soft: 'wood' }
const POINTS = 40
const NET = ((STATIC << 16) | LIGHT) >>> 0

export const reachOf = (radius: number) => clamp(radius * 250, 60, 1600)

function table(): Record<string, PropSpec> {
  const [found] = Object.values(tables)
  if (!found || typeof found !== 'object') return {}
  const inner = (found as { props?: unknown }).props ?? found
  if (Array.isArray(inner)) return Object.fromEntries(inner.filter((item) => item && typeof item === 'object').map((item) => [item.id ?? item.name, item]))
  return inner as Record<string, PropSpec>
}

function cloud(parts: Part[], limit: number) {
  const points: number[] = []
  const spot = new THREE.Vector3()
  const directions: THREE.Vector3[] = []
  for (let i = 0; i < limit; i++) {
    const y = 1 - (2 * (i + 0.5)) / limit
    const angle = i * 2.399963
    const flat = Math.sqrt(1 - y * y)
    directions.push(new THREE.Vector3(Math.cos(angle) * flat, y, Math.sin(angle) * flat))
  }
  const best = directions.map(() => ({ reach: -Infinity, at: new THREE.Vector3() }))
  for (const { geometry, local } of parts) {
    const { position } = geometry.attributes
    for (let i = 0; i < position.count; i++) {
      spot.fromBufferAttribute(position as THREE.BufferAttribute, i)
      if (local) spot.applyMatrix4(local)
      directions.forEach((direction, k) => {
        const reach = spot.dot(direction)
        if (reach > best[k].reach) {
          best[k].reach = reach
          best[k].at.copy(spot)
        }
      })
    }
  }
  const seen = new Set<string>()
  for (const { at } of best) {
    const key = `${at.x.toFixed(3)},${at.y.toFixed(3)},${at.z.toFixed(3)}`
    if (seen.has(key)) continue
    seen.add(key)
    points.push(at.x, at.y, at.z)
  }
  return points
}

function shapesOf({ parts, extent, spec }: Model): Shape[] {
  const own = spec.parts ?? spec.colliders
  if (Array.isArray(own) && own.length) return own
  const { low, high } = extent
  const at: [number, number, number] = [(low.x + high.x) / 2, (low.y + high.y) / 2, (low.z + high.z) / 2]
  const half: [number, number, number] = [(high.x - low.x) / 2, (high.y - low.y) / 2, (high.z - low.z) / 2]
  const round = (half[0] + half[2]) / 2
  if (spec.shape === 'cylinder') return [{ shape: 'cylinder', at, radius: round, height: half[1] * 2 }]
  if (spec.shape === 'ball' || spec.shape === 'sphere') return [{ shape: 'ball', at, radius: Math.max(...half) }]
  if (spec.shape === 'hull') return [{ shape: 'hull', points: cloud(parts, POINTS) }]
  return [{ shape: 'box', at, half }]
}

export class Props {
  readonly #ctx: Ctx
  readonly #engine: Engine
  readonly #physics: Physics
  readonly #loose: Loose
  readonly #table = table()
  readonly #models = new Map<string, Promise<Model | null>>()
  readonly #culls: { mesh: THREE.Object3D; sphere: THREE.Sphere; reach: number }[] = []
  readonly #groups: THREE.Group[] = []
  readonly #missing = new Set<string>()

  constructor(ctx: Ctx, engine: Engine, physics: Physics, loose: Loose) {
    this.#ctx = ctx
    this.#engine = engine
    this.#physics = physics
    this.#loose = loose
  }

  get known() {
    return Object.keys(this.#table).length
  }

  get missing() {
    return [...this.#missing]
  }

  model(name: string) {
    let job = this.#models.get(name)
    if (!job) {
      job = this.#open(name).catch((error) => {
        console.warn(`prop ${name}`, error)
        return null
      })
      this.#models.set(name, job)
    }
    return job
  }

  async #open(name: string): Promise<Model | null> {
    const spec = this.#table[name]
    if (!spec) return null
    const file = spec.file ?? spec.model ?? spec.path ?? spec.group ?? name
    const path = file.includes('/') ? file.replace(/^assets\//, '') : `props/${file}`
    const { scene } = await this.#ctx.assets.gltf(/\.gl(b|tf)$/.test(path) ? path : `${path}.glb`)
    let node: THREE.Object3D | null = null
    scene.traverse((child) => {
      if (!node && ((child.userData.name as string | undefined) === (spec.node ?? name) || child.name === (spec.node ?? name))) node = child
    })
    const root: THREE.Object3D = node ?? scene
    const parts = partsOf(root, spec.shadow !== false)
    if (!parts.length) return null
    root.updateMatrix()
    await this.#dress(parts, root.matrix)
    return { parts, extent: extentOf(parts.map(settlePart)), spec }
  }

  async #dress(parts: Part[], seat: THREE.Matrix4) {
    const { materials } = this.#engine
    await materials.load(parts.map((part) => part.material.name).filter((name) => SPECS[name]))
    for (const part of parts) {
      part.local = new THREE.Matrix4().multiplyMatrices(seat, part.local!)
      if (SPECS[part.material.name]) part.material = materials.get(part.material.name)
    }
  }

  async add(biome: Biome) {
    const rows = new Map<string, PropData[]>()
    for (const prop of biome.data.props) {
      if (!this.#table[prop.name]) {
        this.#missing.add(prop.name)
        continue
      }
      const list = rows.get(prop.name)
      if (list) list.push(prop)
      else rows.set(prop.name, [prop])
    }
    if (!rows.size) return
    const models = await Promise.all([...rows.keys()].map((name) => this.model(name)))
    const group = new THREE.Group()
    group.name = `props ${biome.id}`
    group.matrixAutoUpdate = false
    const statics: StaticSpec[] = []
    const nets: StaticSpec[] = []
    const crowds: Crowd[] = []
    const thrift = this.#ctx.quality.tier === 'low' ? 0.6 : 1
    ;[...rows].forEach(([name, list], i) => {
      const model = models[i]
      if (!model) return
      const { spec, extent, parts } = model
      const heavy = spec.mass === undefined || spec.dynamic === false
      const loose = list.filter((prop) => prop.dynamic ?? !heavy)
      const fixed = list.filter((prop) => !(prop.dynamic ?? !heavy))
      const shapes = shapesOf(model)
      if (loose.length) {
        crowds.push({
          name: `${biome.id}/${name}`,
          pieces: parts.map(settlePart),
          body: { mass: spec.mass ?? 20, impact: spec.impact ?? 'wood', parts: shapes, friction: spec.friction, restitution: spec.restitution, sinkRatio: spec.sinkRatio },
          rows: loose.map(({ at, yaw, scale }) => ({ at, yaw: yaw || 0, scale: scale || 1, tint: 1 })),
          reach: spec.reach
        })
      }
      if (!fixed.length) return
      const largest = fixed.reduce((most, { scale }) => Math.max(most, scale || 1), 0)
      const reach = (spec.reach ?? reachOf(extent.radius * largest)) * thrift
      for (const mesh of instanceChunks(`prop ${name}`, parts, fixed.map(({ at, yaw, scale }) => ({ x: at[0], y: at[1], z: at[2], yaw: yaw || 0, scale: scale || 1, tint: 1 })), 72, reach)) {
        group.add(mesh)
        this.#culls.push({ mesh, sphere: mesh.boundingSphere!, reach })
      }
      if (spec.solid === false) return
      const surface = spec.surface ?? SURFACES[spec.impact ?? 'wood'] ?? 'wood'
      for (const { at, yaw, scale } of fixed) {
        for (const shape of shapes) statics.push(planted(shape, at, yaw, scale, surface, spec.friction))
        for (const shape of spec.nets ?? []) nets.push(planted(shape, at, yaw, scale, surface, spec.friction))
      }
    })
    if (statics.length) this.#physics.addStatics(statics)
    for (const handle of this.#physics.addStatics(nets)) this.#physics.world.getCollider(handle)?.setCollisionGroups(NET)
    await this.#loose.place(`props ${biome.id}`, crowds)
    if (!group.children.length) return
    await this.#engine.warm(group)
    this.#ctx.scene.add(group)
    this.#groups.push(group)
  }

  update(sight: Sight) {
    for (const { mesh, sphere, reach } of this.#culls) mesh.visible = sight.gap(sphere) < reach
  }

  dispose() {
    for (const group of this.#groups) group.removeFromParent()
    this.#culls.length = 0
  }
}

function planted(shape: Shape, at: ArrayLike<number>, yaw = 0, scale = 1, surface: Surface, friction?: number): StaticSpec {
  const local = shape.at ?? [0, 0, 0]
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const x = local[0] * scale
  const z = local[2] * scale
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
  if (shape.quat) turn.multiply(new THREE.Quaternion(...shape.quat))
  return {
    ...shape,
    at: [at[0] + x * c + z * s, at[1] + local[1] * scale, at[2] - x * s + z * c],
    quat: [turn.x, turn.y, turn.z, turn.w],
    half: shape.half?.map((value) => value * scale) as [number, number, number] | undefined,
    radius: shape.radius && shape.radius * scale,
    height: shape.height && shape.height * scale,
    points: shape.points?.map((value) => value * scale),
    surface,
    friction
  } as StaticSpec
}
