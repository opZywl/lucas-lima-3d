import * as THREE from 'three/webgpu'
import { Fn, abs, acos, cross, dot, exp, float, floor, fract, hash, int, length, max, mix, normalize, output, positionWorld, sign, sin, smoothstep, step, uint, uv, vec2, vec3, vec4 } from 'three/tsl'
import type { Layout } from '../core/layout'
import { uCrease, uLift, uRim, uShadeHigh, uShadeLow, uVeil, uVivid } from '../core/paint'
import { hold } from '../core/held'
import { shared, uLamp, uOrbDirection, uSunColor, uSunDirection, uTime } from '../core/uniforms'
import { BIOMES, type BiomeId, type Climate, type Quality } from '../types'
import { Ambient } from './ambient'
import { MOODS, type Mood, type Tone } from './moods'
import { Woods } from './woods'

const TAU = Math.PI * 2
const KEYS = Object.keys(MOODS.lucas) as (keyof Mood)[]

export const directionOf = (azimuth: number, elevation: number, out = new THREE.Vector3()) => {
  const a = THREE.MathUtils.degToRad(azimuth)
  const e = THREE.MathUtils.degToRad(elevation)
  return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e))
}

interface Shades {
  zenith: any
  middle: any
  skyline: any
  halo: any
  below: any
  towards: any
  spread: any
}

export const skyTone = (direction: any, { zenith, middle, skyline, halo, below, towards, spread }: Shades) => {
  const height = direction.y
  const flat = direction.xz.div(length(direction.xz).max(0.0001))
  const near = dot(flat, towards).mul(0.5).add(0.5)
  const band = mix(skyline, halo, near.clamp(0, 1).pow(spread).mul(0.9))
  const rising = mix(band, middle, smoothstep(0, 0.34, height))
  const dome = mix(rising, zenith, smoothstep(0.14, 0.78, height))
  return mix(below, dome, smoothstep(-0.14, 0.005, height))
}

export interface Weathering {
  mood: Partial<Mood>
  weight: number
}

export class Sky {
  readonly mood: Mood = structuredClone(MOODS.lucas)
  readonly sunDirection = new THREE.Vector3()
  readonly sunColor = new THREE.Color()
  readonly dome: THREE.Mesh
  readonly environment: any
  readonly spells: Weathering[] = []
  readonly cloudTop: any = shared(new THREE.Vector3())
  readonly cloudLow: any = shared(new THREE.Vector3())
  #lights = new Map<BiomeId, THREE.Texture>()
  #suns: Layout['suns']
  #shades = { zenith: shared(new THREE.Vector3()), middle: shared(new THREE.Vector3()), skyline: shared(new THREE.Vector3()), halo: shared(new THREE.Vector3()), below: shared(new THREE.Vector3()), towards: shared(new THREE.Vector2(1, 0)), spread: shared(3) }
  #orb = shared(new THREE.Vector3())
  #orbSize = shared(0.05)
  #moon = shared(0)
  #stars = shared(0)
  #aurora = shared(0)
  #ambient: Ambient
  #renderer: THREE.WebGPURenderer
  #generator: THREE.PMREMGenerator | null = null
  #woods: Woods

  static async create(renderer: THREE.WebGPURenderer, _quality: Quality, layout: Layout, first: BiomeId) {
    const sky = new Sky(renderer, layout)
    await sky.load(first)
    return sky
  }

  private constructor(renderer: THREE.WebGPURenderer, layout: Layout) {
    this.#renderer = renderer
    this.#suns = layout.suns
    this.#woods = new Woods(layout.woods)
    this.spells.push(this.#woods)
    directionOf(layout.suns.lucas.azimuth, layout.suns.lucas.elevation, this.sunDirection)
    uSunDirection.value.copy(this.sunDirection)
    this.#ambient = new Ambient(renderer)
    this.environment = this.#ambient.output
    this.dome = this.#makeDome()
  }

  radiance(direction: any, _level: any = 0) {
    return skyTone(direction, this.#shades as unknown as Shades)
  }

  #makeDome() {
    const material = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false })
    const center = shared(new THREE.Vector3()).onRenderUpdate((frame: any, self: any) => self.value.setFromMatrixPosition(frame.camera.matrixWorld))
    const seen = (Fn as any)(() => {
      const direction = normalize(positionWorld.sub(center)).toVar()
      const facing = dot(direction, uOrbDirection).clamp(-1, 1).toVar()
      const above = smoothstep(-0.02, 0.03, direction.y).toVar()
      const base = this.radiance(direction).toVar()
      const angle = (acos as any)(facing).toVar()
      const size = this.#orbSize
      const disc = smoothstep(size.mul(1.03), size.mul(0.985), angle).toVar()
      const ring = exp(angle.sub(size).max(0).div(size).mul(-1.1)).mul(0.3).add(exp(angle.sub(size).max(0).mul(-5)).mul(0.14))
      const orb = (this.#orb as any).mul(mix(float(1), this.#craters(direction, angle, size), this.#moon))
      base.addAssign(this.#dots(direction).mul(this.#stars).mul(above).mul(smoothstep(0.02, 0.4, direction.y)).mul(disc.oneMinus()))
      base.addAssign(this.#curtains(direction).mul(this.#aurora))
      base.addAssign((this.#orb as any).mul(ring).mul(0.22).mul(above))
      return hold(mix(base, orb, disc.mul(above)).toVar())
    })()
    material.colorNode = seen
    material.outputNode = vec4((output as any).rgb, 0)
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), material)
    dome.name = 'sky'
    dome.scale.setScalar(3600)
    dome.renderOrder = -100
    dome.frustumCulled = false
    dome.matrixAutoUpdate = true
    return dome
  }

  #craters(direction: any, angle: any, size: any) {
    const right = normalize(cross(vec3(0, 1, 0), uOrbDirection as any))
    const up = cross(uOrbDirection as any, right)
    const at: any = vec2(dot(direction, right), dot(direction, up)).div(size)
    let dark: any = float(0)
    for (const [x, y, r] of [[-0.32, 0.28, 0.24], [0.3, 0.42, 0.13], [0.16, -0.18, 0.3], [-0.42, -0.36, 0.16], [0.56, -0.02, 0.1], [-0.05, 0.62, 0.1], [0.36, -0.62, 0.12]]) dark = max(dark, smoothstep(r, r * 0.82, length(at.sub(vec2(x, y)))))
    const edge = smoothstep(0.55, 1, angle.div(size))
    return vec3(1).sub(vec3(0.2, 0.22, 0.12).mul(dark)).mul(edge.mul(0.12).oneMinus())
  }

  #curtains(direction: any) {
    const reach = direction.y.max(0.06)
    const flat: any = direction.xz.div(reach.add(0.32)).toVar()
    const veil = (offset: number, speed: number, tall: number) => {
      const bend = sin(flat.x.mul(1.3).add(uTime.mul(speed)).add(offset)).mul(0.42).add(sin(flat.x.mul(3.1).sub(uTime.mul(speed * 1.7)).add(offset * 2.3)).mul(0.16))
      const gap = flat.y.sub(bend).sub(offset * 0.7 - 1.1).toVar()
      const body = smoothstep(-0.05, 0.02, gap).mul(exp(gap.max(0).mul(-tall)))
      const rays = sin(flat.x.mul(21).add(bend.mul(9)).add(uTime.mul(0.7))).mul(0.5).add(0.5)
      return { body: body.mul(rays.mul(0.35).add(0.65)), gap }
    }
    const first = veil(0.4, 0.13, 2.1)
    const second = veil(2.6, 0.09, 1.7)
    const paint = (gap: any) => mix(vec3(0.12, 1, 0.52), vec3(0.62, 0.2, 1), smoothstep(0.05, 1.15, gap))
    const shown = smoothstep(0.08, 0.3, direction.y).mul(smoothstep(1, 0.72, direction.y))
    return paint(first.gap).mul(first.body).add(paint(second.gap).mul(second.body).mul(0.7)).mul(shown).mul(0.62)
  }

  #dots(direction: any) {
    const cells = 38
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
    const gap = (abs as any)(fract(grid).sub(spot)).div(cells).toVar()
    const size = mix(float(0.002), float(0.0042), roll(3).max(0).pow(6)).toVar()
    const beat = sin(uTime.mul(chance.mul(6).add(0.6)).add(chance.mul(700))).mul(0.1).add(0.95)
    const grown = size.mul(beat)
    const body = smoothstep(1, 0.7, length(gap).div(grown.mul(0.62)))
    const spikes = smoothstep(1, 0.25, gap.x.div(grown).max(0).pow(0.55).add(gap.y.div(grown).max(0).pow(0.55))).mul(step(0.0024, size))
    return mix(vec3(1, 0.93, 0.8), vec3(0.82, 0.9, 1), roll(4)).mul(max(body, spikes)).mul(chance.lessThan(0.16).select(1, 0)).mul(1.5)
  }

  async load(id: BiomeId) {
    if (this.#lights.has(id)) return
    this.#lights.set(id, this.#bake(id))
  }

  #bake(id: BiomeId) {
    const width = 256
    const target = new THREE.RenderTarget(width, width / 2, { type: THREE.HalfFloatType, depthBuffer: false })
    target.texture.mapping = THREE.EquirectangularReflectionMapping
    target.texture.wrapS = THREE.RepeatWrapping
    const mood = MOODS[id]
    const sun = directionOf(this.#suns[id].azimuth, this.#suns[id].elevation)
    const material = new THREE.NodeMaterial()
    material.fragmentNode = (Fn as any)(() => {
      const turn = uv().x.sub(0.5).mul(TAU)
      const rise = uv().y.sub(0.5).mul(Math.PI)
      const direction = vec3(turn.cos().mul(rise.cos()), rise.sin(), turn.sin().mul(rise.cos())).toVar()
      const flat = new THREE.Vector2(sun.x, sun.z).normalize()
      const shades = { zenith: vec3(...mood.zenith), middle: vec3(...mood.middle), skyline: vec3(...mood.skyline), halo: vec3(...mood.halo), below: vec3(...mood.below).mul(0.5), towards: vec2(flat.x, flat.y), spread: float(mood.spread) }
      const spot = dot(direction, vec3(sun.x, sun.y, sun.z)).max(0).pow(60).mul(3)
      return skyTone(direction, shades).add(vec3(...mood.orb).mul(spot).mul(0.5))
    })()
    const quad = new THREE.QuadMesh(material)
    const previous = this.#renderer.getRenderTarget()
    this.#renderer.setRenderTarget(target)
    quad.render(this.#renderer)
    this.#renderer.setRenderTarget(previous)
    this.#generator ??= new THREE.PMREMGenerator(this.#renderer as any)
    const light = this.#generator.fromEquirectangular(target.texture as any).texture
    target.dispose()
    material.dispose()
    return light
  }

  #mix(source: Partial<Mood>, weight: number, keep: number) {
    const mood = this.mood as any
    for (const key of KEYS) {
      const value = source[key]
      if (value === undefined) continue
      if (typeof value === 'number') mood[key] = mood[key] * keep + value * weight
      else for (let i = 0; i < 3; i++) mood[key][i] = mood[key][i] * keep + (value as Tone)[i] * weight
    }
  }

  update(climate: Climate, eye: THREE.Vector3) {
    this.#woods.update(eye.x, eye.z)
    const wanted = BIOMES.filter((id) => climate.weights[id] > 0.001)
    for (const id of wanted) if (!this.#lights.has(id)) void this.load(id)
    let first = true
    let height = 0
    let total = 0
    for (const id of wanted) {
      const weight = climate.weights[id]
      this.#mix(MOODS[id], weight, first ? 0 : 1)
      height += this.#suns[id].elevation * weight
      total += weight
      first = false
    }
    for (const { mood, weight } of this.spells) if (weight > 0.001) this.#mix(mood, weight, 1 - weight)
    const { mood } = this
    this.sunColor.setRGB(...mood.sun)
    this.#ambient.update(wanted.map((id) => ({ light: this.#lights.get(id)!, weight: climate.weights[id] * mood.gloss })))
    const orb = directionOf(this.#suns.lucas.azimuth, total ? height / total : this.#suns.lucas.elevation, uOrbDirection.value)
    uSunColor.value.copy(this.sunColor)
    const shades = this.#shades
    shades.zenith.value.fromArray(mood.zenith)
    shades.middle.value.fromArray(mood.middle)
    shades.skyline.value.fromArray(mood.skyline)
    shades.halo.value.fromArray(mood.halo)
    shades.below.value.fromArray(mood.below)
    shades.towards.value.set(orb.x, orb.z).normalize()
    shades.spread.value = mood.spread
    this.cloudTop.value.fromArray(mood.cloudTop)
    this.cloudLow.value.fromArray(mood.cloudLow)
    this.#orb.value.fromArray(mood.orb)
    this.#orbSize.value = THREE.MathUtils.degToRad(mood.orbSize)
    this.#moon.value = mood.moon
    this.#stars.value = mood.stars
    this.#aurora.value = mood.aurora
    uShadeLow.value.setRGB(...mood.shadeLow)
    uShadeHigh.value.setRGB(...mood.shadeHigh)
    uCrease.value.setRGB(...mood.crease)
    uRim.value.setRGB(...mood.rim)
    uVivid.value = mood.vivid
    uLift.value = mood.lift
    uLamp.value = mood.lamp
    uVeil.value = mood.veil
    this.dome.position.copy(eye)
  }
}
