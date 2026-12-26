import * as THREE from 'three/webgpu'
import { Fn, If, clamp, dot, float, int, ivec2, max, min, mix, positionWorld, smoothstep, texture, textureLoad, vec3, vec4 } from 'three/tsl'
import type { Layout, Span } from '../core/layout'
import { readPixels, type Pixels } from '../core/pixels'
import { spend } from '../core/spend'
import { shared, uTime, uWeights, uWind } from '../core/uniforms'
import type { Ground } from './ground'

export interface LightRegion {
  id: string
  center: [number, number]
  half: number
  gain: number
}

function traceRiver(layout: Layout) {
  const cells = 512
  const cell = layout.size / cells
  const data = new Uint8Array(cells * cells)
  for (const [x, , z, reach] of layout.river) {
    const wide = reach + 11
    const i0 = Math.max(0, Math.floor((x - wide + layout.size / 2) / cell))
    const i1 = Math.min(cells - 1, Math.ceil((x + wide + layout.size / 2) / cell))
    const j0 = Math.max(0, Math.floor((z - wide + layout.size / 2) / cell))
    const j1 = Math.min(cells - 1, Math.ceil((z + wide + layout.size / 2) / cell))
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const distance = Math.hypot((i + 0.5) * cell - layout.size / 2 - x, (j + 0.5) * cell - layout.size / 2 - z)
        const near = Math.min(1, Math.max(0, (wide - distance) / 9))
        const at = j * cells + i
        if (near * 255 > data[at]) data[at] = near * 255
      }
    }
  }
  const map = new THREE.DataTexture(data, cells, cells, THREE.RedFormat)
  map.minFilter = map.magFilter = THREE.LinearFilter
  map.unpackAlignment = 1
  map.needsUpdate = true
  return map
}

export const PAINT = { a: 0, b: 1, c: 2, sun: 3, sky: 4 } as const
export const climateOf = (natal: any, praia: any, serra: any) => vec4(natal.add(praia).add(serra).oneMinus().max(0), natal, praia, serra)
const LAMP_SIDE = 1024
const LAMP_SLOTS = 2

function stack(images: Pixels[], climate: Pixels) {
  const [{ width, height }] = images
  const data = new Uint8Array(width * height * 4 * images.length)
  images.forEach((image, i) => data.set(image.data, width * height * 4 * i))
  for (let layer = 0; layer < 3; layer++) {
    const from = width * height * 4 * layer
    for (let i = 0; i < width * height; i++) data[from + i * 4 + 3] = climate.data[i * 4 + layer]
  }
  const map = new THREE.DataArrayTexture(data, width, height, images.length)
  map.colorSpace = THREE.NoColorSpace
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

function lampStack() {
  const map = new THREE.DataArrayTexture(new Uint8Array(LAMP_SIDE * LAMP_SIDE * 4 * LAMP_SLOTS), LAMP_SIDE, LAMP_SIDE, LAMP_SLOTS)
  map.colorSpace = THREE.NoColorSpace
  map.minFilter = map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

export class WorldMaps {
  readonly size: number
  readonly samples: number
  readonly height: THREE.DataTexture
  readonly normal: THREE.DataTexture
  readonly paints: THREE.DataArrayTexture
  readonly channel: THREE.DataTexture
  readonly noise: THREE.Texture
  readonly #tunnels: { a: any; b: any; reach: any }[] = []
  readonly #lamps = lampStack()
  readonly #regions = Array.from({ length: LAMP_SLOTS }, () => ({ center: shared(new THREE.Vector2()), half: shared(1), gain: shared(0) }))

  static async create(ground: Ground, layout: Layout, noise: THREE.Texture) {
    const [climate, ...lights] = await Promise.all([readPixels('terrain/climate.webp', ground.layers[0].width), readPixels('terrain/light_a.webp'), readPixels('terrain/light_b.webp')])
    return new WorldMaps(ground, layout, noise, stack([...ground.layers, ...lights], climate))
  }

  private constructor(ground: Ground, layout: Layout, noise: THREE.Texture, paints: THREE.DataArrayTexture) {
    this.size = layout.size
    this.samples = layout.samples
    this.paints = paints
    this.noise = noise
    const n = this.samples
    const heights = ground.visual
    this.height = new THREE.DataTexture(heights, n, n, THREE.RedFormat, THREE.FloatType)
    this.height.minFilter = this.height.magFilter = THREE.NearestFilter
    this.height.needsUpdate = true
    const normals = new Uint16Array(n * n * 4)
    const half = THREE.DataUtils.toHalfFloat
    const one = half(1)
    for (let z = 0; z < n; z++) {
      const up = Math.max(z - 1, 0) * n
      const down = Math.min(z + 1, n - 1) * n
      for (let x = 0; x < n; x++) {
        const left = Math.max(x - 1, 0)
        const right = Math.min(x + 1, n - 1)
        const row = z * n
        const dx = heights[row + left] - heights[row + right]
        const dz = heights[up + x] - heights[down + x]
        const length = Math.hypot(dx, 2, dz)
        const at = (row + x) * 4
        normals[at] = half(dx / length)
        normals[at + 1] = half(dz / length)
        normals[at + 2] = half(Math.max(-100, Math.min(400, heights[row + x])))
        normals[at + 3] = one
      }
    }
    this.normal = new THREE.DataTexture(normals, n, n, THREE.RGBAFormat, THREE.HalfFloatType)
    this.normal.minFilter = THREE.LinearMipmapLinearFilter
    this.normal.magFilter = THREE.LinearFilter
    this.normal.generateMipmaps = true
    this.normal.needsUpdate = true
    spend(this.normal)
    this.channel = traceRiver(layout)
    for (const tunnel of layout.tunnels) this.#addTunnel(tunnel)
  }

  #addTunnel(span: Span) {
    const first = span.points[0]
    const last = span.points[span.points.length - 1]
    this.#tunnels.push({ a: shared(new THREE.Vector3(...first)), b: shared(new THREE.Vector3(...last)), reach: shared(span.width / 2 + 3) })
  }

  async addLight(region: LightRegion) {
    const slot = this.#regions.findIndex((item) => item.gain.value === 0)
    if (slot < 0) throw new Error(`sem vaga de luz para ${region.id}`)
    const { center, half, gain } = this.#regions[slot]
    gain.value = region.gain
    const { data } = await readPixels(`biomes/light_${region.id}.webp`, LAMP_SIDE)
    ;(this.#lamps.image.data as Uint8Array).set(data, LAMP_SIDE * LAMP_SIDE * 4 * slot)
    this.#lamps.needsUpdate = true
    center.value.set(...region.center)
    half.value = region.half
  }

  paint(xz: any, layer: number) {
    return (texture as any)(this.paints, this.uv(xz)).depth(int(layer))
  }

  climate(xz: any) {
    const [natal, praia, serra] = [PAINT.a, PAINT.b, PAINT.c].map((layer) => this.paint(xz, layer).level(0).a)
    return climateOf(natal, praia, serra)
  }

  uv(xz: any) {
    return xz.div(this.size).add(0.5)
  }

  texel(xz: any) {
    return xz.add(this.size / 2).add(0.5).div(this.samples)
  }

  heightAt = (Fn as any)(([xz]: [any]) => {
    const p = (clamp as any)(xz.add(this.size / 2), 0, this.samples - 1.001).toVar()
    const base = ivec2(p.floor())
    const f: any = p.fract()
    const load = (dx: number, dz: number) => (textureLoad as any)(this.height, base.add(ivec2(dx, dz))).r
    return mix(mix(load(0, 0), load(1, 0), f.x), mix(load(0, 1), load(1, 1), f.x), f.y)
  })

  floorAt(xz: any) {
    return (texture as any)(this.normal, this.texel(xz)).b
  }

  normalAt(xz: any) {
    const packed = (texture as any)(this.normal, this.texel(xz))
    const flat = packed.xy
    return vec3(flat.x, float(1).sub(dot(flat, flat)).max(0.0001).sqrt(), flat.y)
  }

  sunlight = (Fn as any)(() => {
    const a = this.paint(positionWorld.xz, PAINT.sun).rgb
    const serra = this.paint(positionWorld.xz, PAINT.sky).r
    const lit = dot(a, uWeights.xyz).add(serra.mul(uWeights.w))
    const ground = (texture as any)(this.normal, this.texel(positionWorld.xz)).b
    const passing = (texture as any)(this.noise, positionWorld.xz.sub((uWind as any).xz.mul(uTime.mul(7))).div(1150)).level(2).r
    const cover = smoothstep(0.52, 0.72, passing).mul(dot(uWeights, vec4(0.2, 0.3, 0.42, 0.55)))
    return mix(lit, float(1), smoothstep(14, 46, positionWorld.y.sub(ground))).mul(cover.oneMinus())
  })

  tunnel = (Fn as any)(([point]: [any]) => {
    const inside = float(0).toVar()
    for (const { a, b, reach } of this.#tunnels) {
      const axis = b.sub(a)
      const length = axis.length()
      const t = dot(point.sub(a), axis).div(length).toVar()
      const along = clamp(t.div(length), 0, 1)
      const nearest = a.add(axis.mul(along))
      const side = point.xz.sub(nearest.xz).length()
      const rise = point.y.sub(nearest.y)
      const depth = min(t, length.sub(t))
      inside.assign(max(inside, smoothstep(-2, 14, depth).mul(smoothstep(reach.add(1.5), reach.sub(0.5), side)).mul(smoothstep(8.4, 6.6, rise))))
    }
    return inside
  })

  ambient = (Fn as any)(() => {
    const open = this.paint(positionWorld.xz, PAINT.sky).g
    const ground = (texture as any)(this.normal, this.texel(positionWorld.xz)).b
    const lifted = mix(open, float(1), smoothstep(6, 40, positionWorld.y.sub(ground)))
    return lifted.mul(this.tunnel(positionWorld).mul(0.97).oneMinus())
  })

  lamps = (Fn as any)(([point]: [any]) => {
    const sum = vec3(0).toVar()
    this.#regions.forEach(({ center, half, gain }, slot) => {
      const at = point.xz.sub(center).div(half).mul(0.5).add(0.5).toVar()
      const edge = min(min(at.x, at.y), min(at.x.oneMinus(), at.y.oneMinus()))
      If(edge.greaterThan(0), () => {
        const code = (texture as any)(this.#lamps, at).depth(int(slot)).level(0).rgb
        sum.addAssign(code.mul(code).mul(gain).mul(smoothstep(0, 0.04, edge)))
      })
    })
    return sum
  })

  snow(xz: any) {
    return this.paint(xz, PAINT.sky).b
  }

  grass(xz: any) {
    return this.paint(xz, PAINT.c).b
  }

  dispose() {
    for (const map of [this.height, this.normal, this.paints, this.#lamps, this.channel]) map.dispose()
  }
}
