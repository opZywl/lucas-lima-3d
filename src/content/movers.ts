import * as THREE from 'three/webgpu'
import type { Biome } from '../biomes/biome'
import { Corral } from '../biomes/corral'
import type { BodyData, TextData } from '../biomes/data'
import type { Rest } from '../core/rest'
import type { Ctx } from '../core/context'
import type { Engine } from '../core/engine'
import type { Physics } from '../physics/world'
import type { Frame } from '../types'
import { Herd, type Extra } from './herd'
import { Kinematics } from './motion/kinematics'
import { Gales } from './motion/gale'
import { hullOf } from './motion/hull'
import { planning, wets, type Planned, type Size } from './motion/plan'
import { Still, seconds, type Stage, type Unit } from './motion/units'
import { extentOf, settlePart, type Piece } from './parts'
import { clamp } from './random'
import type { Sight } from './sight'
import { surveyPieces } from './surface/survey'
import type { Texts } from './texts/texts'

interface Band {
  herds: Herd[]
  units: Unit[]
  sphere: THREE.Sphere
  reach: number
  girth: number
  solid: boolean
  shown: boolean
  seat: number
  last: number
}

const PAD = 14
const UNDER_WATER = -25
const CLOSE = 110
const COARSE = [0.016, 0.0065]
const STALE = 0.4

export class Movers {
  readonly #ctx: Ctx
  readonly #engine: Engine
  readonly #texts: Texts
  readonly #kinematics: Kinematics
  readonly #bands: Band[] = []
  readonly #groups: THREE.Group[] = []
  readonly #stage: Stage
  readonly #gales = new Gales()
  readonly #off: (() => void)[]
  readonly #cover = new THREE.MeshBasicNodeMaterial({ colorWrite: false, depthWrite: true, transparent: true, side: THREE.DoubleSide, forceSinglePass: true })
  #zone = 0
  #minute = -1
  #tick = 0
  #now = 0
  count = 0
  cost = 0
  moving = 0

  constructor(ctx: Ctx, engine: Engine, physics: Physics, texts: Texts, sea: (x: number, z: number, time: number) => number) {
    this.#ctx = ctx
    this.#engine = engine
    this.#texts = texts
    this.#kinematics = new Kinematics(physics)
    this.#cover.name = 'dry hull'
    const { ground, events } = ctx
    this.#off = [
      events.on('boom', ({ position, radius }) => this.#gales.blow(position.x, position.z, Math.max(14, radius * 3.6), 1.1, this.#now)),
      events.on('impact', ({ force, position }) => {
        if (force > 0.1) this.#gales.blow(position.x, position.z, 3.2 + Math.min(1.2, force) * 3, 0.35 + Math.min(1.2, force) * 0.6, this.#now)
      })
    ]
    this.#stage = {
      windX: 0,
      windZ: 0,
      wind: 0,
      carX: 0,
      carY: 0,
      carZ: 0,
      carVX: 0,
      carVZ: 0,
      carSpeed: 0,
      calm: false,
      gales: this.#gales.live,
      water: sea,
      still: (x, z) => ground.water(x, z),
      ground: (x, z) => ground.height(x, z),
      seconds: 0
    }
  }

  get solid() {
    return this.#kinematics.count
  }

  set calm(value: boolean) {
    this.#stage.calm = value
  }

  async add(biome: Biome, pause: Rest = () => null) {
    const { data, protos } = biome
    if (!data.movers.length) return
    const names = new Set(data.movers.flatMap((mover) => (Array.isArray(mover.protos) ? mover.protos : [])))
    const pieces = new Map<string, Piece[]>()
    const sizes = new Map<string, Size>()
    const lids = new Map<string, Extra>()
    const corral = new Corral(this.#engine.materials, biome.id)
    const wet = new Set(data.movers.filter(wets).flatMap((mover) => mover.protos))
    for (const name of names) {
      const parts = protos.get(name)
      if (!parts?.length) continue
      const settled = parts.map(settlePart)
      pieces.set(name, settled)
      const extent = extentOf(settled)
      const { low, high } = extent
      if (wet.has(name)) {
        const { rim, lid } = hullOf(settled.map(({ geometry }) => ({ positions: geometry.attributes.position, index: geometry.index?.array ?? null })), (high.z - low.z) / 2, (high.x - low.x) / 2, low.y)
        sizes.set(name, { ...extent, rim })
        if (lid) lids.set(name, this.#lid(lid))
      } else sizes.set(name, extent)
      await pause()
    }
    const planned: Planned[] = []
    for (const some of planning(data, sizes)) {
      planned.push(...some)
      await pause()
    }
    if (!planned.length) return
    const camps = new Map<string, Map<string, Planned[]>>()
    for (const item of planned) {
      let camp = camps.get(item.group)
      if (!camp) camps.set(item.group, (camp = new Map()))
      for (const proto of item.protos) {
        const rows = camp.get(proto)
        if (rows) rows.push(item)
        else camp.set(proto, [item])
      }
    }
    const group = new THREE.Group()
    group.name = `movers ${biome.id}`
    group.matrixAutoUpdate = false
    const thrift = this.#ctx.quality.tier === 'low' ? 0.6 : 1
    const bands: Band[] = []
    for (const [area, camp] of camps) {
      const herds: Herd[] = []
      const units = new Set<Unit>()
      let solid = false
      for (const [proto, rows] of camp) {
        const extent = sizes.get(proto)!
        const largest = rows.reduce((most, { unit }) => Math.max(most, unit.home.scale), 0)
        const reach = (data.protos[proto]?.reach ?? clamp(extent.radius * largest * 110, 110, 900)) * thrift
        const herd = new Herd(`${proto}/${area}`, rows.length, reach)
        herd.enter(corral, proto, pieces.get(proto)!, rows.map((row) => row.tint))
        rows.forEach(({ unit, mover }, index) => {
          unit.slots.push({ herd, index })
          herd.enclose(...unit.range(extent.radius))
          if (!(unit instanceof Still)) units.add(unit)
          solid ||= !!mover?.solid
        })
        const lid = lids.get(proto)
        if (lid) {
          const mesh = herd.add(lid)
          mesh.renderOrder = UNDER_WATER
          mesh.receiveShadow = false
        }
        await this.#letter(herd, rows[0], pieces.get(proto)!, proto)
        for (const mesh of herd.meshes) group.add(mesh)
        herds.push(herd)
        await pause()
      }
      const [{ sphere }] = herds
      const whole = sphere.clone()
      for (const herd of herds) whole.union(herd.sphere)
      bands.push({ herds, units: [...units], sphere: whole, reach: Math.max(...herds.map((herd) => herd.reach)), girth: Math.max(...[...camp].map(([proto, rows]) => sizes.get(proto)!.radius * rows.reduce((most, { unit }) => Math.max(most, unit.home.scale), 0))), solid, shown: true, seat: bands.length, last: 0 })
    }
    this.#set(0)
    for (const { unit } of planned) unit.step(1 / 60, 0, this.#stage)
    for (const { herds } of bands) for (const herd of herds) herd.commit()
    for (const item of planned) {
      this.#harden(item, sizes)
      await pause()
    }
    for (const batch of await corral.close(`movers ${biome.id}`, { fine: true, snowy: biome.id === 'natal', rest: pause })) group.add(batch as unknown as THREE.Object3D)
    await this.#engine.warm(group)
    this.#ctx.scene.add(group)
    this.#groups.push(group)
    this.#bands.push(...bands)
    this.count += planned.length
  }

  #lid(points: number[]): Extra {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    geometry.computeBoundingSphere()
    return { geometry, material: this.#cover, shadow: false }
  }

  async #letter(herd: Herd, { mover, protos }: Planned, pieces: Piece[], proto: string) {
    const list = mover?.texts as Partial<TextData>[] | undefined
    if (!Array.isArray(list) || !list.length || protos[0] !== proto) return
    const signs = this.#texts.signs(list)
    await this.#texts.prepare(signs, () => null)
    const seats = surveyPieces(pieces, this.#texts.asks(signs))
    const { geometry, material, follow } = this.#texts.letter(signs, seats)
    const mesh = herd.add({ geometry, material, shadow: false })
    mesh.renderOrder = 3
    follow((next) => {
      const old = mesh.geometry
      mesh.geometry = next
      old.dispose()
    })
  }

  #harden({ mover, unit, protos }: Planned, sizes: Map<string, Size>) {
    if (!mover?.solid) return
    const { low, high } = sizes.get(protos[0])!
    const own = Array.isArray(mover.solid) ? (mover.solid as BodyData['parts']) : null
    const shapes: BodyData['parts'] = own ?? [
      { shape: 'box', at: [(low.x + high.x) / 2, (low.y + high.y) / 2, (low.z + high.z) / 2], half: [(high.x - low.x) / 2, (high.y - low.y) / 2, (high.z - low.z) / 2] }
    ]
    this.#kinematics.add(unit, shapes, unit.home.scale)
  }

  #set(time: number) {
    const { climate, car } = this.#ctx
    const { x: windX, z: windZ } = climate.wind
    const { x: speedX, z: speedZ } = car.velocity
    const stage = this.#stage
    stage.windX = windX
    stage.windZ = windZ
    stage.wind = Math.sqrt(windX * windX + windZ * windZ)
    stage.carX = car.position.x
    stage.carY = car.position.y
    stage.carZ = car.position.z
    stage.carVX = speedX
    stage.carVZ = speedZ
    stage.carSpeed = Math.sqrt(speedX * speedX + speedZ * speedZ)
    const minute = Math.floor(time / 30)
    if (minute !== this.#minute) {
      this.#minute = minute
      this.#zone = new Date().getTimezoneOffset()
    }
    stage.seconds = seconds(Date.now(), this.#zone)
  }

  update({ time }: Frame, sight: Sight) {
    const start = performance.now()
    const stage = this.#stage
    this.#now = time
    this.#gales.settle(time)
    this.#set(time)
    this.#tick++
    let moving = 0
    for (const band of this.#bands) {
      const { herds, units, sphere } = band
      const gap = sight.gap(sphere)
      const near = gap < band.reach
      if (near || band.shown) {
        for (const herd of herds) herd.visible = near && sight.gap(herd.sphere) < herd.reach
        band.shown = near
      }
      const seen = near && (gap < PAD * 2 || sight.sees(sphere, PAD))
      if (!units.length || !(seen || (band.solid && this.#close(sphere)))) continue
      const share = band.girth / Math.max(gap, 1)
      const pace = band.solid || share > COARSE[0] ? 1 : share > COARSE[1] ? 2 : 3
      const idle = time - band.last
      if (pace > 1 && idle < STALE && (this.#tick + band.seat) % pace) continue
      const dt = Math.min(0.1, Math.max(0, idle))
      band.last = time
      for (const unit of units) unit.step(dt, time, stage)
      moving += units.length
      if (seen) for (const herd of herds) herd.commit()
    }
    this.#kinematics.follow()
    this.moving = moving
    this.cost += (performance.now() - start - this.cost) * 0.05
  }

  #close({ center, radius }: THREE.Sphere) {
    const { position } = this.#ctx.car
    const x = center.x - position.x
    const z = center.z - position.z
    return Math.sqrt(x * x + z * z) - radius < CLOSE
  }

  dispose() {
    for (const off of this.#off) off()
    this.#kinematics.dispose()
    for (const group of this.#groups) group.removeFromParent()
    for (const { herds } of this.#bands) for (const herd of herds) herd.dispose()
    this.#cover.dispose()
    this.#bands.length = 0
    this.#groups.length = 0
    this.count = 0
  }
}
