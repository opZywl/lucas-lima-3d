import * as THREE from 'three/webgpu'
import { Fn, abs, asin, atan, clamp, dot, exp, float, floor, fract, hash, int, length, max, mix, mx_fractal_noise_float, normalize, pmremTexture, positionWorld, pow, sign, sin, smoothstep, texture, uint, uniform, uv, vec2, vec3 } from 'three/tsl'
import { assetUrl } from '../core/assets'
import { uSunColor, uSunDirection, uTime, uWeights } from '../core/uniforms'
import type { Layout } from '../core/layout'
import { BIOMES, type BiomeId, type Climate, type Quality } from '../types'
import { MOODS, type Mood } from './moods'


const TAU = Math.PI * 2
const found = import.meta.glob<{ default: Record<BiomeId, { scale: number }> }>('../../shared/skies.json', { eager: true })
const SCALES = Object.values(found)[0]?.default

export const directionOf = (azimuth: number, elevation: number, out = new THREE.Vector3()) => {
  const a = THREE.MathUtils.degToRad(azimuth)
  const e = THREE.MathUtils.degToRad(elevation)
  return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e))
}

const skyUv = (direction: any) => vec2(atan(direction.z, direction.x).div(TAU).add(0.5), float(0.5).sub(asin(clamp(direction.y, -1, 1)).div(Math.PI)))

const decode = (encoded: any, scale: any) => {
  const packed = pow(encoded.rgb, vec3(2.2)).min(0.985)
  return packed.div(packed.oneMinus()).div(scale)
}

interface Dawn {
  picture: THREE.Texture
  light: THREE.Texture
  scale: number
}

export class Sky {
  readonly mood: Mood = structuredClone(MOODS.lucas)
  readonly sunDirection = new THREE.Vector3(0.4, 0.8, 0.3)
  readonly sunColor = new THREE.Color()
  readonly dome: THREE.Mesh
  readonly environment: any
  #skies = new Map<BiomeId, Dawn>()
  #directions = {} as Record<BiomeId, THREE.Vector3>
  #colors = {} as Record<BiomeId, THREE.Color>
  #pictures: any[]
  #lights: any[]
  #scales = [uniform(1), uniform(1)]
  #gains = [uniform(1), uniform(0)]
  #ambients = [uniform(1), uniform(0)]
  #slots: BiomeId[] = ['lucas', 'natal']
  #renderer: THREE.WebGPURenderer
  #quality: Quality

  static async create(renderer: THREE.WebGPURenderer, quality: Quality, layout: Layout, first: BiomeId) {
    const sky = new Sky(renderer, quality, layout)
    await sky.load(first)
    sky.#fill(first)
    return sky
  }

  private constructor(renderer: THREE.WebGPURenderer, quality: Quality, layout: Layout) {
    this.#renderer = renderer
    this.#quality = quality
    for (const id of BIOMES) {
      const sun = layout.suns[id]
      this.#directions[id] = directionOf(sun.azimuth, sun.elevation)
      this.#colors[id] = new THREE.Color(MOODS[id].sun)
    }
    const blank = new THREE.DataTexture(new Uint8Array([20, 20, 22, 255]), 1, 1)
    blank.needsUpdate = true
    this.#pictures = [texture(blank), texture(blank)]
    const cube = new THREE.CubeTexture()
    ;(cube as any).isRenderTargetTexture = true
    this.#lights = [pmremTexture(cube as any), pmremTexture(cube as any)]
    this.environment = this.#lights[0].mul(this.#ambients[0]).add(this.#lights[1].mul(this.#ambients[1]))
    this.dome = this.#makeDome()
  }

  radiance(direction: any, level: any = 0) {
    const at = skyUv(direction)
    const a = decode(this.#pictures[0].sample(at).level(level), this.#scales[0]).mul(this.#gains[0])
    const b = decode(this.#pictures[1].sample(at).level(level), this.#scales[1]).mul(this.#gains[1])
    return a.add(b)
  }

  #makeDome() {
    const material = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false })
    const center = uniform(new THREE.Vector3()).onRenderUpdate((frame: any, self: any) => self.value.setFromMatrixPosition(frame.camera.matrixWorld))
    material.colorNode = (Fn as any)(() => {
      const direction = normalize(positionWorld.sub(center))
      const facing = max(dot(direction, uSunDirection), 0)
      const above = smoothstep(-0.03, 0.02, direction.y)
      const disc = smoothstep(0.99992, 0.99997, facing).mul(38)
      const halo = pow(facing, 900).mul(1.6).add(pow(facing, 90).mul(0.12)).add(pow(facing, 12).mul(0.02))
      const dark = uWeights.x
      const base = this.radiance(direction, dark.mul(3.4)).toVar()
      return base.add(this.#stars(direction).mul(dark.mul(dark)).mul(above)).add((uSunColor as any).mul(disc.add(halo)).mul(above))
    })()
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), material)
    dome.name = 'sky'
    dome.scale.setScalar(3600)
    dome.renderOrder = -100
    dome.frustumCulled = false
    dome.matrixAutoUpdate = true
    return dome
  }

  #stars(direction: any) {
    const lane = dot(direction, normalize(vec3(0.52, 0.5, -0.69)))
    const drift = (mx_fractal_noise_float as any)(direction.mul(5.2), 3, 2.1, 0.55).toVar()
    const band = exp(lane.add(drift.mul(0.07)).div(0.2).pow(2).negate()).toVar()
    const cloud = band.mul(smoothstep(-0.28, 0.75, drift)).toVar()
    const rift = smoothstep(0.02, 0.4, (mx_fractal_noise_float as any)(direction.mul(9.4).add(7.3), 2, 2.2, 0.5)).mul(exp(lane.div(0.07).pow(2).negate()))
    const layer = (cells: number, rare: any, power: number) => {
      const wide = (abs as any)(direction)
      const side = wide.x.greaterThan(wide.y).and(wide.x.greaterThan(wide.z))
      const top = wide.y.greaterThan(wide.z)
      const face: any = (side as any).select(vec3(direction.zy.div(wide.x), sign(direction.x)), top.select(vec3(direction.xz.div(wide.y), sign(direction.y).mul(2)), vec3(direction.xy.div(wide.z), sign(direction.z).mul(3))))
      const grid = face.xy.mul(cells)
      const cell = (floor as any)(grid)
      const seed = uint(int(cell.x.add(512))).add(uint(int(cell.y.add(512))).mul(uint(1024))).add(uint(int(face.z.add(3))).mul(uint(1048576))).mul(uint(5))
      const roll = (k: number) => (hash as any)(seed.add(uint(k)))
      const chance = roll(0)
      const spot = (vec2 as any)(roll(1), roll(2)).mul(0.6).add(0.2)
      const gap = length(fract(grid).sub(spot)).div(cells)
      const size = float(0.00085)
      const body = exp(gap.div(size).pow(2).negate())
      const twinkle = sin(uTime.mul(chance.mul(4).add(1.2)).add(chance.mul(700))).mul(0.32).add(0.78)
      const strength = pow(roll(3), 9).mul(7).add(0.12)
      return body.mul(chance.lessThan(rare).select(1, 0)).mul(strength).mul(twinkle).mul(power)
    }
    const dust = cloud.mul(rift.mul(0.75).oneMinus()).mul(0.05)
    return vec3(0.94, 0.97, 1).mul(layer(52, float(0.24), 1).add(layer(118, band.mul(0.42).add(0.12), 0.6)).add(dust))
  }

  async load(id: BiomeId) {
    if (this.#skies.has(id)) return
    const image = await this.#read(id).catch(() => null)
    const scale = image ? (SCALES?.[id]?.scale ?? 1) : 1
    const picture = image ? new THREE.Texture(image as any) : paint(id)
    picture.flipY = false
    picture.colorSpace = THREE.NoColorSpace
    picture.wrapS = THREE.RepeatWrapping
    picture.wrapT = THREE.ClampToEdgeWrapping
    picture.generateMipmaps = true
    picture.minFilter = THREE.LinearMipmapLinearFilter
    picture.magFilter = THREE.LinearFilter
    picture.anisotropy = 4
    picture.needsUpdate = true
    this.#skies.set(id, { picture, light: this.#bake(id, picture, scale), scale })
  }

  async #read(id: BiomeId) {
    const response = await fetch(assetUrl(`sky/${id}.webp`))
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image')) throw new Error(`${response.status} sky/${id}.webp`)
    const wide = this.#quality.tier === 'low' || this.#quality.mobile ? 2048 : 4096
    return createImageBitmap(await response.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...(wide < 4096 ? { resizeWidth: wide, resizeHeight: wide / 2, resizeQuality: 'high' as const } : {}) })
  }

  #bake(id: BiomeId, picture: THREE.Texture, scale: number) {
    const width = 1024
    const target = new THREE.RenderTarget(width, width / 2, { type: THREE.HalfFloatType, depthBuffer: false })
    target.texture.mapping = THREE.EquirectangularReflectionMapping
    target.texture.wrapS = THREE.RepeatWrapping
    const material = new THREE.NodeMaterial()
    const mood = MOODS[id]
    const lower = vec3(...mood.ground)
    material.fragmentNode = (Fn as any)(() => {
      const at = vec2(uv().x, uv().y.oneMinus())
      const y = at.y
      const sample = decode((texture as any)(picture, vec2(at.x, y)).level(1), float(scale))
      const horizon = decode((texture as any)(picture, vec2(at.x, 0.47)).level(7), float(scale))
      const zenith = decode((texture as any)(picture, vec2(0.5, 0.1)).level(8), float(scale))
      const bounce = horizon.add(zenith).mul(0.5).add(vec3(...this.#colors[id].toArray()).mul((mood.sunPower * Math.max(this.#directions[id].y, 0)) / Math.PI)).mul(lower)
      return mix(sample, bounce, smoothstep(0.5, 0.53, y))
    })()
    const quad = new THREE.QuadMesh(material)
    const previous = this.#renderer.getRenderTarget()
    this.#renderer.setRenderTarget(target)
    quad.render(this.#renderer)
    this.#renderer.setRenderTarget(previous)
    const generator = new THREE.PMREMGenerator(this.#renderer as any)
    const light = generator.fromEquirectangular(target.texture as any).texture
    generator.dispose()
    target.dispose()
    material.dispose()
    return light
  }

  #assign(slot: number, id: BiomeId) {
    const sky = this.#skies.get(id)
    if (!sky) return false
    this.#slots[slot] = id
    this.#pictures[slot].value = sky.picture
    this.#lights[slot].value = sky.light
    this.#scales[slot].value = sky.scale
    return true
  }

  #fill(id: BiomeId) {
    this.#assign(0, id)
    this.#assign(1, id)
  }

  update(climate: Climate, eye: THREE.Vector3) {
    const active = BIOMES.filter((id) => climate.weights[id] > 0.001 && this.#skies.has(id))
    if (!active.length) return
    for (const id of active) {
      if (this.#slots.includes(id)) continue
      const free = this.#slots.findIndex((slot) => !active.includes(slot))
      if (free >= 0) this.#assign(free, id)
    }
    if (this.#slots[0] === this.#slots[1]) {
      const other = active.find((id) => id !== this.#slots[0])
      if (other) this.#assign(1, other)
    }
    let total = 0
    for (const id of active) total += climate.weights[id]
    const mood = this.mood as any
    for (const key of Object.keys(MOODS.lucas) as (keyof Mood)[]) {
      const kind = MOODS.lucas[key]
      if (typeof kind === 'number') mood[key] = 0
      else if (Array.isArray(kind)) (mood[key] as number[]).fill(0)
    }
    this.sunDirection.set(0, 0, 0)
    this.sunColor.setRGB(0, 0, 0)
    this.#gains[0].value = this.#gains[1].value = 0
    this.#ambients[0].value = this.#ambients[1].value = 0
    for (const id of active) {
      const weight = climate.weights[id] / total
      const source = MOODS[id] as any
      for (const key of Object.keys(source)) {
        const value = source[key]
        if (typeof value === 'number') mood[key] += value * weight
        else if (Array.isArray(value)) for (let i = 0; i < 3; i++) mood[key][i] += value[i] * weight
      }
      this.sunDirection.addScaledVector(this.#directions[id], weight)
      this.sunColor.r += this.#colors[id].r * MOODS[id].sunPower * weight
      this.sunColor.g += this.#colors[id].g * MOODS[id].sunPower * weight
      this.sunColor.b += this.#colors[id].b * MOODS[id].sunPower * weight
      const slot = this.#slots.indexOf(id)
      if (slot >= 0) {
        this.#gains[slot].value = weight * MOODS[id].sky
        this.#ambients[slot].value = weight * MOODS[id].ambient
      }
    }
    if (this.sunDirection.lengthSq() < 0.02) this.sunDirection.set(0, 1, 0)
    this.sunDirection.y = Math.max(this.sunDirection.y, 0.07)
    this.sunDirection.normalize()
    uSunDirection.value.copy(this.sunDirection)
    uSunColor.value.copy(this.sunColor)
    this.dome.position.copy(eye)
  }
}

const GRADIENTS: Record<BiomeId, [number[], number[]]> = {
  lucas: [[0.004, 0.004, 0.005], [0.02, 0.02, 0.022]],
  natal: [[0.03, 0.05, 0.13], [0.42, 0.25, 0.27]],
  praia: [[0.13, 0.32, 0.8], [0.75, 0.86, 0.98]],
  serra: [[0.2, 0.3, 0.5], [1.1, 0.78, 0.5]]
}

function paint(id: BiomeId) {
  const [zenith, horizon] = GRADIENTS[id]
  const rows = 128
  const data = new Uint8Array(4 * rows * 4)
  for (let y = 0; y < rows; y++) {
    const t = Math.min(1, y / (rows / 2)) ** 2.2
    for (let x = 0; x < 4; x++) {
      for (let c = 0; c < 3; c++) {
        const value = zenith[c] + (horizon[c] - zenith[c]) * t
        data[(y * 4 + x) * 4 + c] = Math.round((value / (1 + value)) ** (1 / 2.2) * 255)
      }
      data[(y * 4 + x) * 4 + 3] = 255
    }
  }
  return new THREE.DataTexture(data, 4, rows)
}
