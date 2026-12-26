import * as THREE from 'three/webgpu'
import { solid } from '../core/assets'
import type { Biome } from '../biomes/biome'
import type { PointData } from '../biomes/data'
import type { Ctx } from '../core/context'
import type { Engine } from '../core/engine'
import type { Frame } from '../types'
import { answer, type Ask } from './asks'
import { Air, uBreeze, uCalm, uDrift, uDriftBefore, uEyeVelocity, uFlap, uFlapBefore, uGold, uLens, uReproject, uSteady } from './air'
import { Aurora } from './aurora'
import { blankShot, Burst } from './burst'
import { CarAir } from './car-air'
import { Crowns } from './crown'
import { Falls } from './falls'
import type { RiverPoint } from './falls-shape'
import { Fire } from './fire'
import { Fireflies } from './fireflies'
import { Flags, type FlagStyle } from './flags'
import { Fountains } from './fountain'
import { Glow } from './glow'
import { Gusts } from './gusts'
import { Leaves } from './leaves'
import { Meteor } from './meteor'
import { Motes } from './motes'
import { Celebration, type Party } from './party'
import type { Pool } from './pool'
import { Ripples } from './ripples'
import { drawShapes } from './shapes'
import { shoveFrom } from './shove'
import { Smoke } from './smoke'
import { Snow } from './snow'
import { SeaSpray } from './surf'
import { Tracks } from './tracks'

const FLAME = new THREE.Color(1, 0.46, 0.14)
const JUMP = 30
const POOL = 0.62

interface Textures {
  emblem: THREE.Texture
  noise: THREE.Texture
  shore: THREE.Texture
  shapes: THREE.Texture
}

const plain = (map: THREE.Texture) => {
  map.flipY = false
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

async function gather(ctx: Ctx): Promise<Textures> {
  const { assets } = ctx
  const [emblem, noise, shore] = await Promise.all([
    assets.texture('fx/emblem.webp', { repeat: false, srgb: false, anisotropy: 1 }).then(plain, () => solid(0, 0, 0, 0)),
    assets.texture('tex/noise.webp').catch(() => solid(128, 128, 128, 128)),
    assets.texture('terrain/shore.webp', { repeat: false }).catch(() => solid(0, 0, 0))
  ])
  return { emblem, noise, shore, shapes: drawShapes() }
}

const hashOf = (at: [number, number, number]) => {
  const s = Math.sin(at[0] * 12.9898 + at[2] * 78.233 + at[1] * 3.7) * 43758.5453
  return s - Math.floor(s)
}

export class Weather {
  readonly group = new THREE.Group()
  readonly pool: Pool
  readonly snow: Snow
  readonly motes: Motes
  readonly leaves: Leaves
  readonly fireflies: Fireflies
  readonly fire: Fire
  readonly glow: Glow
  readonly smoke: Smoke
  readonly fountains: Fountains
  readonly flags: Flags
  readonly falls: Falls
  readonly spray: SeaSpray
  readonly burst: Burst
  readonly ripples: Ripples
  readonly crowns: Crowns
  readonly gusts: Gusts
  readonly tracks: Tracks
  readonly aurora: Aurora
  readonly meteor: Meteor
  #ctx: Ctx
  #engine: Engine
  #carAir: CarAir
  #party: Celebration
  #calm: number
  #time = 0
  #view = new THREE.Matrix4()
  #eye = new THREE.Vector3()
  #fresh = true
  #motion: MediaQueryList
  #off: () => void
  #shot = blankShot()

  static async create(ctx: Ctx, engine: Engine): Promise<Weather> {
    const weather = new Weather(ctx, engine, await gather(ctx))
    await engine.enter(weather.group)
    return weather
  }

  private constructor(ctx: Ctx, engine: Engine, textures: Textures) {
    this.#ctx = ctx
    this.#engine = engine
    this.#motion = matchMedia('(prefers-reduced-motion: reduce)')
    this.#calm = this.#motion.matches ? 0.25 : 1
    const { maps, sky, layout } = engine
    const { quality } = ctx
    this.pool = engine.pool
    const air = new Air(ctx, maps, sky, this.pool)
    const share = { low: 0.35, medium: 0.65, high: 1, ultra: 1.3 }[quality.tier]
    this.snow = new Snow(air, textures.shapes)
    this.motes = new Motes(air, textures.shapes)
    this.leaves = new Leaves(air, textures.shapes)
    this.fireflies = new Fireflies(air, layout)
    this.fire = new Fire(air, textures.noise)
    this.glow = new Glow(air)
    this.smoke = new Smoke(air)
    this.fountains = new Fountains(air)
    this.flags = new Flags(air, textures.emblem)
    this.falls = new Falls(air, layout.river as RiverPoint[])
    this.spray = new SeaSpray(air, textures.shore)
    this.burst = new Burst(air, textures.shapes)
    this.ripples = new Ripples(air)
    this.crowns = new Crowns()
    this.gusts = new Gusts()
    this.tracks = new Tracks(air)
    this.aurora = new Aurora(air)
    this.meteor = new Meteor(air)
    this.#carAir = new CarAir(this.burst, this.ripples, this.crowns, ctx.ground, ctx.events, share)
    this.#party = new Celebration(this.burst, share)
    this.group.name = 'weather'
    this.group.add(
      this.snow.mesh, this.motes.mesh, this.leaves.mesh, this.fireflies.mesh,
      this.fire.flames, this.fire.embers, this.glow.halos, this.glow.pools, this.smoke.mesh,
      this.fountains.jets, this.fountains.drops, this.fountains.pools, this.flags.mesh, this.falls.group,
      this.burst.puffs, this.burst.bits, this.ripples.mesh, this.crowns.mesh, this.gusts.mesh, this.tracks.mesh, this.aurora.mesh, this.meteor.mesh
    )
    if (this.spray.mesh) this.group.add(this.spray.mesh)
    uCalm.value = this.#calm
    this.pool.reduced = this.#motion.matches
    this.#motion.addEventListener('change', this.#settle)
    this.#off = ctx.events.on('boom', ({ position, radius }) => shoveFrom(position, radius, this.#time))
  }

  #settle = () => {
    this.#calm = this.#motion.matches ? 0.25 : 1
    uCalm.value = this.#calm
    this.pool.reduced = this.#motion.matches
  }

  set reduced(value: boolean) {
    this.#calm = value ? 0.25 : 1
    uCalm.value = this.#calm
    this.pool.reduced = value
  }

  add(biome: Pick<Biome, 'id' | 'data'>) {
    const { points, lights, light } = biome.data
    for (const lamp of lights) {
      const at = new THREE.Vector3(...lamp.at)
      this.glow.add(this.pool.add({ at, color: new THREE.Color(lamp.color), power: lamp.power, reach: lamp.reach, flame: 0, baked: !!light, phase: hashOf(lamp.at) * 40 }))
    }
    for (const point of points) this.#place(point)
  }

  #place(point: PointData) {
    const at = new THREE.Vector3(...point.at)
    const phase = hashOf(point.at)
    const read = (key: string, fallback: number) => (typeof point[key] === 'number' ? (point[key] as number) : fallback)
    if (point.name === 'fire') {
      const size = read('size', 0.7)
      this.fire.add(at, size, phase)
      const power = 88 * (size / 0.35) ** 1.15
      const heart = at.clone()
      heart.y += size * 0.85
      this.glow.add(this.pool.add({ at: heart, color: FLAME, power, reach: 7 + size * 11, flame: 1, baked: false, phase: phase * 40 }))
      if (size > 0.55) {
        heart.y += size * 0.9
        this.smoke.add(heart, size * 0.55, 'fire', phase)
      }
    } else if (point.name === 'smoke') this.smoke.add(at, read('size', 0.6), 'chimney', phase)
    else if (point.name === 'fountain') this.#pour(at, read)
    else if (point.name === 'flag') {
      const style = (point.style as FlagStyle) ?? 'flag'
      this.flags.add({ at, yaw: point.yaw ?? 0, width: read('width', style === 'banner' ? 1 : 2), height: read('height', style === 'banner' ? 2.4 : 1.2), color: new THREE.Color((point.color as string) ?? '#8c2f2b'), style, emblem: point.emblem === 'dot', phase })
    }
  }

  #pour(at: THREE.Vector3, read: (key: string, fallback: number) => number) {
    const size = read('size', 1)
    const radius = read('radius', 1.6 * size)
    const deep = radius > 1 ? at.y - this.#ctx.ground.height(at.x, at.z) - POOL : 0.5 * size
    this.fountains.add({ at, height: read('height', Math.max(2.3 * size, radius * 0.7)), radius: Math.min(radius, 4.2), basin: read('basin', deep) })
  }

  celebrate(at: THREE.Vector3, kind: Party = 'spark') {
    this.#party.fire(at, kind, this.#time, this.#calm)
  }

  #answer = ({ kind, x, y, z, size, vx, vz }: Ask) => {
    if (kind === 'ripple') {
      this.ripples.add(x, y, z, size * 0.75, size * 1.75, 2.1, 0.09 + size * 0.03, this.#time)
      return
    }
    const many = kind === 'chuff' ? 2 : 5
    for (let i = 0; i < many; i++) {
      const turn = (i / many) * Math.PI * 2 + this.#time * 3
      const out = kind === 'chuff' ? 0.4 : 2.2
      const shot = this.#shot
      shot.x = x + Math.cos(turn) * size * 0.2
      shot.y = y
      shot.z = z + Math.sin(turn) * size * 0.2
      shot.vx = vx + Math.cos(turn) * out
      shot.vy = kind === 'chuff' ? 3.4 - i * 0.9 : 1.2
      shot.vz = vz + Math.sin(turn) * out
      shot.wait = i * 0.05
      shot.life = kind === 'chuff' ? 1.7 - i * 0.3 : 0.65
      shot.from = size * 0.45
      shot.to = size * (kind === 'chuff' ? 1.5 - i * 0.4 : 1)
      shot.drag = 1.6
      shot.fall = kind === 'chuff' ? -0.7 : -0.4
      shot.r = 1
      shot.g = 0.97
      shot.b = 0.94
      shot.glow = 0.16
      this.burst.puff(shot, this.#time)
    }
  }

  #follow(dt: number) {
    const { camera, climate } = this.#ctx
    camera.updateMatrixWorld()
    const { value: breeze } = uBreeze
    breeze.lerp(climate.wind, this.#fresh ? 1 : 1 - Math.exp(-dt * 0.9))
    uDriftBefore.value.copy(uDrift.value)
    uDrift.value.addScaledVector(breeze, dt)
    uFlapBefore.value = uFlap.value
    uFlap.value += (breeze.length() * 1.6 + 2.6) * dt
    uLens.value.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5])
    const jumped = this.#fresh || this.#eye.distanceTo(camera.position) > JUMP
    uEyeVelocity.value.copy(camera.position).sub(this.#eye).divideScalar(Math.max(dt, 0.001))
    if (jumped) uEyeVelocity.value.set(0, 0, 0)
    if (uEyeVelocity.value.length() > 70) uEyeVelocity.value.setLength(70)
    this.#eye.copy(camera.position)
    this.#view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (this.#fresh) uReproject.value.copy(this.#view)
    this.#fresh = false
  }

  update(frame: Frame) {
    const { climate, camera, car } = this.#ctx
    const { weights } = climate
    const dt = Math.min(frame.dt, 0.05)
    this.#time = frame.time
    uReproject.value.copy(this.#view)
    this.#follow(dt)
    uSteady.value = 1 / Math.max(0.2, this.#ctx.renderer.toneMappingExposure)
    uGold.value = 1 + weights.lucas * 0.35
    const calm = this.#calm
    this.snow.update(weights.natal, calm)
    this.motes.update(weights.lucas + weights.serra)
    this.leaves.update(weights.serra + weights.praia * 0.5 + weights.lucas * 0.75)
    this.fireflies.update(climate.night)
    this.fire.update()
    this.pool.update(dt, frame.time, car.position, camera.position)
    this.glow.update()
    this.smoke.update()
    this.fountains.update(camera.position)
    this.flags.update()
    this.falls.update(camera.position)
    this.spray.update(camera.position)
    this.#carAir.calm = calm
    this.#carAir.update(frame, car)
    this.gusts.update(dt, frame.time, this.#ctx, car, calm)
    answer(this.#answer)
    this.burst.update(frame.time)
    this.ripples.update(frame.time)
    this.crowns.update(frame.time)
    this.tracks.update(car, frame.time)
    this.aurora.update(weights.natal, calm)
    this.meteor.update(dt, weights.lucas, calm, camera)
    void this.#engine
  }

  dispose() {
    this.#motion.removeEventListener('change', this.#settle)
    this.#carAir.dispose()
    this.#off()
    this.#ctx.scene.remove(this.group)
    this.group.traverse((child) => {
      const mesh = child as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.geometry.dispose()
      ;(mesh.material as THREE.Material).dispose()
    })
  }
}
