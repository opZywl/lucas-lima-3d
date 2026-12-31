import * as THREE from 'three/webgpu'
import { Fn, If, clamp, dot, float, int, ivec2, max, min, mix, positionWorld, smoothstep, texture, textureLoad, vec3, vec4 } from 'three/tsl'
import type { Layout, Span } from '../core/layout'
import { readPixels, readPlanes, type Pixels } from '../core/pixels'
import { spend } from '../core/spend'
import { hold } from '../core/held'
import { shared, uLamp } from '../core/uniforms'
import type { BiomeId } from '../types'
import type { Ground } from './ground'

export interface LightRegion {
  map: string
  center: [number, number]
  half: number | [number, number]
  gain: number
}

export interface Lamp {
  at: THREE.Vector3
  color: THREE.Color
  power: number
  reach: number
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

export const PAINT = { a: 0, b: 1, c: 2, light: 3 } as const
const FOREIGN: BiomeId[] = ['natal', 'praia', 'serra', 'mistico']

export const climateOf = (a: any, b: any, c: any, light: any) => vec4(a, b, c, light.oneMinus())

export const blendOf = (tones: Record<BiomeId, readonly number[]>, place: any): any => {
  const home = tones.lucas
  const parts = FOREIGN.map((id, i) => vec3(...(home.map((value, k) => tones[id][k] - value) as [number, number, number])).mul([place.x, place.y, place.z, place.w][i]))
  return parts.reduce((sum: any, part) => sum.add(part), vec3(...(home as [number, number, number])))
}

const LAMP_SIDE = 1024
const LAMP_SLOTS = 4
const LAMP_FULL = 2
const WORLD_SLOT = LAMP_SLOTS - 1
const WORLD_GAIN = 6
const LANTERN = { color: new THREE.Color('#ffb469'), power: 34, reach: 12, every: 9, rise: 2.6 }

function stack(images: Pixels[], climate: Pixels) {
  const [{ width, height }] = images
  const data = new Uint8Array(width * height * 4 * images.length)
  images.forEach((image, i) => data.set(image.data, width * height * 4 * i))
  for (let layer = 0; layer < 4; layer++) {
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

function lanterns({ points, width }: Span) {
  const lamps: Lamp[] = []
  const { every, rise, ...lit } = LANTERN
  let gone = every / 2
  for (let i = 1; i < points.length; i++) {
    const [ax, , az] = points[i - 1]
    const [x, y, z] = points[i]
    const length = Math.hypot(x - ax, z - az)
    gone += length
    if (gone < every) continue
    gone -= every
    const aside = (width / 2 + 0.7) / length
    for (const side of [-aside, aside]) lamps.push({ ...lit, at: new THREE.Vector3(x + (z - az) * side, y + rise, z - (x - ax) * side) })
  }
  return lamps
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
  readonly flash = { place: shared(new THREE.Vector4(0, -500, 0, 1)), color: shared(new THREE.Color(0, 0, 0)) }
  readonly #ground: Ground
  #sent = false
  readonly #tunnels: { a: any; b: any; reach: any }[] = []
  readonly #lamps = lampStack()
  readonly #lit = new Map<string, Promise<void>>()
  readonly #regions = Array.from({ length: WORLD_SLOT }, () => ({ center: shared(new THREE.Vector2()), half: shared(new THREE.Vector2(1, 1)), gain: shared(0) }))

  static async create(ground: Ground, layout: Layout, noise: THREE.Texture) {
    const [climate, light] = await Promise.all([readPixels('terrain/climate.webp', ground.layers[0].width), readPlanes('terrain/sunlight.webp', 1, 3)])
    return new WorldMaps(ground, layout, noise, stack([...ground.layers, light], climate))
  }

  private constructor(ground: Ground, layout: Layout, noise: THREE.Texture, paints: THREE.DataArrayTexture) {
    this.#ground = ground
    this.#lamps.onUpdate = () => {
      this.#sent = true
    }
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
    this.addLamps(layout.tunnels.flatMap(lanterns))
  }

  #addTunnel(span: Span) {
    const first = span.points[0]
    const last = span.points[span.points.length - 1]
    this.#tunnels.push({ a: shared(new THREE.Vector3(...first)), b: shared(new THREE.Vector3(...last)), reach: shared(span.width / 2 + 3) })
  }

  addLight(region: LightRegion) {
    const known = this.#lit.get(region.map)
    if (known) return known
    const job = this.#light(region, this.#lit.size)
    this.#lit.set(region.map, job)
    return job
  }

  async #light({ map, center, half, gain }: LightRegion, slot: number) {
    const place = this.#regions[slot]
    if (!place) throw new Error(`sem vaga de luz para ${map}`)
    const { data } = await readPixels(`biomes/light_${map}.webp`, LAMP_SIDE)
    ;(this.#lamps.image.data as Uint8Array).set(data, LAMP_SIDE * LAMP_SIDE * 4 * slot)
    this.#send(slot)
    place.center.value.set(...center)
    if (typeof half === 'number') place.half.value.setScalar(half)
    else place.half.value.set(...half)
    place.gain.value = gain
  }

  addLamps(lamps: Lamp[]) {
    if (!lamps.length) return
    const data = this.#lamps.image.data as Uint8Array
    const from = LAMP_SIDE * LAMP_SIDE * 4 * WORLD_SLOT
    const cell = this.size / LAMP_SIDE
    const pour = (at: number, amount: number) => {
      data[at] = Math.min(255, Math.round(Math.sqrt((data[at] / 255) ** 2 + amount / WORLD_GAIN) * 255))
    }
    for (const { at, color, power, reach } of lamps) {
      const rise = THREE.MathUtils.clamp(at.y - this.#ground.height(at.x, at.z), 1.5, 4.5)
      const column = (value: number) => Math.min(LAMP_SIDE - 1, Math.max(0, Math.floor((value + this.size / 2) / cell)))
      const [i0, i1, j0, j1] = [column(at.x - reach), column(at.x + reach), column(at.z - reach), column(at.z + reach)]
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const gap = Math.hypot((i + 0.5) * cell - this.size / 2 - at.x, (j + 0.5) * cell - this.size / 2 - at.z)
          if (gap >= reach) continue
          const away = gap * gap + rise * rise
          const glow = ((power / (Math.PI * 4)) * (1 - (gap / reach) ** 2) ** 2 * Math.sqrt(rise / Math.sqrt(away))) / away
          const texel = from + (j * LAMP_SIDE + i) * 4
          pour(texel, glow * color.r)
          pour(texel + 1, glow * color.g)
          pour(texel + 2, glow * color.b)
        }
      }
    }
    this.#send(WORLD_SLOT)
  }

  #send(slot: number) {
    if (this.#sent) this.#lamps.addLayerUpdate(slot)
    this.#lamps.needsUpdate = true
  }

  paint(xz: any, layer: number) {
    return (texture as any)(this.paints, this.uv(xz)).depth(int(layer))
  }

  climate(xz: any) {
    const [a, b, c, light] = [PAINT.a, PAINT.b, PAINT.c, PAINT.light].map((layer) => this.paint(xz, layer).level(0).a)
    return climateOf(a, b, c, light)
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
    const lit = this.paint(positionWorld.xz, PAINT.light).r
    const ground = (texture as any)(this.normal, this.texel(positionWorld.xz)).b
    return mix(lit, float(1), smoothstep(14, 46, positionWorld.y.sub(ground)))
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
    const open = this.paint(positionWorld.xz, PAINT.light).g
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
    sum.mulAssign(uLamp)
    const code = (texture as any)(this.#lamps, this.uv(point.xz)).depth(int(WORLD_SLOT)).level(0).rgb.toVar()
    If(code.r.greaterThan(0), () => {
      const rise = point.y.sub((texture as any)(this.normal, this.texel(point.xz)).level(0).b)
      sum.addAssign(code.mul(code).mul(WORLD_GAIN).mul(smoothstep(13, 5, rise)))
    })
    const { place, color } = this.flash as any
    If(color.r.greaterThan(0), () => {
      const gap = place.xyz.sub(point).length().toVar()
      sum.addAssign(color.mul(smoothstep(place.w, 0, gap)).div(gap.mul(gap).add(8)))
    })
    return hold(sum.div(LAMP_FULL)).mul(LAMP_FULL)
  })

  snow(xz: any) {
    return this.paint(xz, PAINT.light).b
  }

  grass(xz: any) {
    return this.paint(xz, PAINT.c).b
  }

  dispose() {
    for (const map of [this.height, this.normal, this.paints, this.#lamps, this.channel]) map.dispose()
  }
}
