import * as THREE from 'three/webgpu'
import { Fn, attribute, cameraPosition, clamp, cross, dot, exp, float, floor, length, max, mix, mod, normalize, positionLocal, positionView, screenUV, smoothstep, texture, uv, varyingProperty, vec2, vec3, vec4 } from 'three/tsl'
import sheet from '@shared/clouds.json'
import { PATCHES, solid } from '../core/assets'
import type { Ctx } from '../core/context'
import type { Layout } from '../core/layout'
import { hold } from '../core/held'
import { uOrbDirection, uSunDirection, uTime, uWind } from '../core/uniforms'
import type { BiomeId } from '../types'
import type { Sky } from './sky'

const HEAPS = [0, 1, 2, 3, 4, 5]
const BANKS = [6, 7]
const WISPS = [8, 9]
const REACH = 2900
const APART = [0.07, 0.26]

interface Prints {
  a: THREE.Texture
  b: THREE.Texture
  shape: THREE.Texture
  noise: THREE.Texture
}

interface Puff {
  x: number
  y: number
  z: number
  size: number
  variant: number
  flip: number
  opacity: number
  drift: number
  sway: number
  phase: number
  only: BiomeId[] | null
}

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 4294967296
}

export class Clouds {
  readonly mesh: THREE.Mesh
  #ctx: Ctx
  #puffs: Puff[]
  #order: number[]
  #place: THREE.InstancedBufferAttribute
  #look: THREE.InstancedBufferAttribute
  #where: Float32Array
  #tick = 0

  static async create(ctx: Ctx, layout: Layout, sky: Sky) {
    const load = (name: string) => ctx.assets.texture(`sky/puffs_${name}.webp`, { repeat: false, anisotropy: 1 }).catch(() => solid(0, 0, 0))
    const [a, b, shape, noise] = await Promise.all([load('a'), load('b'), load('shape'), ctx.assets.planes(...PATCHES).catch(() => solid(128, 128, 128, 128))])
    for (const map of [a, b, shape]) {
      map.flipY = false
      map.generateMipmaps = true
      map.minFilter = THREE.LinearMipmapLinearFilter
      map.needsUpdate = true
    }
    return new Clouds(ctx, layout, sky, { a, b, shape, noise })
  }

  private constructor(ctx: Ctx, layout: Layout, sky: Sky, prints: Prints) {
    this.#ctx = ctx
    this.#puffs = this.#plan(layout)
    const count = this.#puffs.length
    this.#order = this.#puffs.map((_, i) => i)
    this.#where = new Float32Array(count * 4)
    this.#place = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage)
    this.#look = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage)
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, -1, 0.5, 0], 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3))
    geometry.setAttribute('place', this.#place)
    geometry.setAttribute('look', this.#look)
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    geometry.instanceCount = count
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 8000)
    this.mesh = new THREE.Mesh(geometry, this.#material(sky, prints))
    this.mesh.name = 'clouds'
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = -10
    this.update(new THREE.Vector3(), 0)
  }

  #plan(layout: Layout) {
    const random = seeded(4177)
    const pick = (list: number[]) => list[Math.floor(random() * list.length) % list.length]
    const between = (low: number, high: number) => low + (high - low) * random()
    const share = Math.min(1, this.#ctx.quality.density)
    const puffs: Puff[] = []
    const add = (puff: Partial<Puff> & { x: number; y: number; z: number; size: number; variant: number }) =>
      puffs.push({ flip: random() < 0.5 ? -1 : 1, opacity: 1, drift: 0, sway: 0, phase: random() * 100, only: null, ...puff })
    const belt = Math.round(46 * share)
    for (let i = 0; i < belt; i++) {
      const angle = ((i + random() * 0.8) / belt) * Math.PI * 2
      const radius = between(980, 2650)
      const size = between(150, 330) * (0.65 + radius / 3600)
      add({ x: Math.cos(angle) * radius, y: between(150, 330) + radius * 0.07, z: Math.sin(angle) * radius, size, variant: pick(HEAPS), drift: between(3.5, 6.5) })
    }
    for (let i = 0; i < Math.round(12 * share); i++) add({ x: between(-900, 900), y: between(400, 620), z: between(-900, 900), size: between(110, 220), variant: pick(HEAPS), opacity: 0.94, drift: between(5, 8) })
    for (let i = 0; i < Math.round(30 * share); i++) {
      const angle = random() * Math.PI * 2
      const radius = between(640, 1700)
      add({ x: Math.cos(angle) * radius, y: between(7, 30), z: Math.sin(angle) * radius, size: between(90, 230), variant: pick(BANKS), opacity: between(0.35, 0.6), drift: between(1, 2.2) })
    }
    for (const [x, y, z] of this.#peaks()) {
      const turns = share > 0.6 ? 2 : 1
      for (let k = 0; k < turns; k++) {
        const angle = random() * Math.PI * 2
        const off = between(10, 34)
        add({ x: x + Math.cos(angle) * off, y: y * between(0.52, 0.8), z: z + Math.sin(angle) * off, size: between(30, 68), variant: random() < 0.7 ? pick(BANKS) : pick(WISPS), opacity: between(0.4, 0.75), sway: between(9, 20) })
      }
    }
    const river = layout.river
    for (let i = 0; i < Math.round(26 * share); i++) {
      const [x, y, z] = river[Math.floor(between(30, river.length * 0.85))]
      add({ x: x + between(-7, 7), y: y + between(2.4, 5.5), z: z + between(-7, 7), size: between(11, 22), variant: pick(WISPS), opacity: between(0.16, 0.34), sway: between(4, 9), only: ['serra', 'natal'] })
    }
    for (const { level, shore } of layout.meres) {
      for (let i = 0; i < Math.round(22 * share); i++) {
        const [x, z] = shore[Math.floor(random() * shore.length)]
        const [ox, oz] = shore[Math.floor(random() * shore.length)]
        const blend = between(0.05, 0.3)
        add({ x: x + (ox - x) * blend, y: level + between(1.4, 4.2), z: z + (oz - z) * blend, size: between(16, 34), variant: pick(random() < 0.6 ? BANKS : WISPS), opacity: between(0.2, 0.42), sway: between(6, 13), only: ['mistico'] })
      }
    }
    return puffs
  }

  #peaks() {
    const { ground } = this.#ctx
    const found: [number, number, number][] = []
    const step = 16
    for (let z = -496; z <= 496; z += step) {
      for (let x = -496; x <= 496; x += step) {
        const y = ground.height(x, z)
        if (y < 78) continue
        let top = true
        for (let dz = -3; dz <= 3 && top; dz++) for (let dx = -3; dx <= 3; dx++) if ((dx || dz) && ground.height(x + dx * step, z + dz * step) > y) {
          top = false
          break
        }
        if (top) found.push([x, y, z])
      }
    }
    return found
  }

  #material(sky: Sky, { a, b, shape, noise }: Prints) {
    const place = (attribute as any)('place', 'vec4')
    const look = (attribute as any)('look', 'vec4')
    const cell = varyingProperty('vec2', 'cloudCell') as any
    const sideways = varyingProperty('vec3', 'cloudRight') as any
    const upwards = varyingProperty('vec3', 'cloudUp') as any
    const facing = varyingProperty('vec3', 'cloudFacing') as any
    const traits = varyingProperty('vec4', 'cloudTraits') as any
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, forceSinglePass: true, side: THREE.DoubleSide })

    material.positionNode = (Fn as any)(() => {
      const towards = normalize(cameraPosition.sub(place.xyz)).toVar()
      const right = normalize(cross(vec3(0, 1, 0), towards)).toVar()
      const up = cross(towards, right).toVar()
      sideways.assign(right.mul(look.y))
      upwards.assign(up)
      facing.assign(towards)
      cell.assign(vec2(mod(look.x, sheet.columns), floor(look.x.div(sheet.columns))))
      traits.assign(vec4(look.z, place.w, look.w, length(cameraPosition.sub(place.xyz))))
      return place.xyz.add(right.mul(positionLocal.x.mul(place.w).mul(look.y))).add(up.mul(positionLocal.y.mul(place.w)))
    })()

    const shaded = (Fn as any)(() => {
      const base = uv()
      const stir = (texture as any)(noise, base.mul(vec2(0.42, 0.21)).add(traits.z.mul(0.37)).add(uTime.mul(0.0035))).rg.sub(0.5)
      const at = clamp(base.add(stir.mul(vec2(0.03, 0.055))), 0.004, 0.996)
      const spot = cell.add(at).div(vec2(sheet.columns, sheet.rows)).toVar()
      const first = (texture as any)(a, spot).toVar()
      const second = (texture as any)(b, spot).toVar()
      const p = first.rgb.mul(first.rgb).mul(sheet.peak)
      const n = second.rgb.mul(second.rgb).mul(sheet.peak)
      const sun = vec3(dot(uSunDirection, sideways), dot(uSunDirection, upwards), dot(uSunDirection, facing).negate()).toVar()
      const plus = max(sun, 0)
      const minus = max(sun.negate(), 0)
      const key = dot(p, plus.mul(plus)).add(dot(n, minus.mul(minus)))
      const skyline = sky.radiance(normalize(vec3(facing.x.negate(), 0.12, facing.z.negate()))).toVar()
      const glowing = key.mul(1.15).add(p.y.mul(0.55)).sub(n.y.mul(0.35)).toVar()
      const bright = smoothstep(0.2, 0.34, glowing).mul(0.55).add(smoothstep(0.5, 0.66, glowing).mul(0.45))
      const lit = mix(sky.cloudLow, sky.cloudTop, bright)
      const veil = float(1).sub(exp(traits.w.mul(-0.00026))).mul(0.62)
      const colour = mix(lit, skyline, veil)
      const near = smoothstep(traits.y.mul(0.2), traits.y.mul(0.85), traits.w)
      const alpha = smoothstep(0.16, 0.62, (texture as any)(shape, spot).r).mul(traits.x).mul(near).toVar()
      return vec4(hold(colour.toVar()), alpha)
    })()
    material.colorNode = shaded.rgb
    material.opacityNode = shaded.a
    return material
  }

  update(eye: THREE.Vector3, time: number) {
    const { weights } = this.#ctx.climate
    const orb = uOrbDirection.value
    const wind = uWind.value
    const speed = Math.hypot(wind.x, wind.z) || 1
    const wx = wind.x / speed
    const wz = wind.z / speed
    const where = this.#where
    const span = REACH * 2
    for (let i = 0; i < this.#puffs.length; i++) {
      const puff = this.#puffs[i]
      let { x, z } = puff
      let opacity = puff.opacity
      if (puff.drift) {
        const along = x * wx + z * wz
        const across = -x * wz + z * wx
        const moved = ((((along + REACH + time * puff.drift) % span) + span) % span) - REACH
        x = moved * wx - across * wz
        z = moved * wz + across * wx
        opacity *= Math.min(1, (REACH - Math.abs(moved)) / 320)
        if (puff.y < 60) opacity *= Math.min(1, Math.max(0, (Math.hypot(x, z) - 560) / 120))
      } else {
        x += Math.sin(time * 0.045 + puff.phase) * puff.sway
        z += Math.cos(time * 0.037 + puff.phase * 1.7) * puff.sway
      }
      if (puff.only) {
        let share = 0
        for (const id of puff.only) share += weights[id]
        opacity *= share
      }
      if (weights.mistico > 0.01) opacity *= 1 - weights.mistico * this.#hides(x - eye.x, puff.y - eye.y, z - eye.z, puff.size, orb)
      where[i * 4] = x
      where[i * 4 + 1] = puff.y + Math.sin(time * 0.06 + puff.phase) * puff.size * 0.02
      where[i * 4 + 2] = z
      where[i * 4 + 3] = opacity
    }
    if (this.#tick++ % 10 === 0) {
      const away = (i: number) => (where[i * 4] - eye.x) ** 2 + (where[i * 4 + 1] - eye.y) ** 2 + (where[i * 4 + 2] - eye.z) ** 2
      this.#order.sort((p, q) => away(q) - away(p))
    }
    const place = this.#place.array as Float32Array
    const look = this.#look.array as Float32Array
    for (let slot = 0; slot < this.#order.length; slot++) {
      const i = this.#order[slot]
      const puff = this.#puffs[i]
      place[slot * 4] = where[i * 4]
      place[slot * 4 + 1] = where[i * 4 + 1]
      place[slot * 4 + 2] = where[i * 4 + 2]
      place[slot * 4 + 3] = puff.size
      look[slot * 4] = puff.variant
      look[slot * 4 + 1] = puff.flip
      look[slot * 4 + 2] = where[i * 4 + 3]
      look[slot * 4 + 3] = puff.phase
    }
    this.#place.needsUpdate = true
    this.#look.needsUpdate = true
  }

  #hides(x: number, y: number, z: number, size: number, orb: { x: number; y: number; z: number }) {
    const far = Math.hypot(x, y, z) || 1
    const off = Math.acos(Math.min(1, Math.max(-1, (x * orb.x + y * orb.y + z * orb.z) / far))) - (size * 0.55) / far
    const t = Math.min(1, Math.max(0, (off - APART[0]) / (APART[1] - APART[0])))
    return 1 - t * t * (3 - 2 * t)
  }

  dispose() {
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
  }
}
