import * as THREE from 'three/webgpu'
import { Fn, If, attribute, cameraPosition, cameraViewMatrix, clamp, cos, dFdx, dFdy, dot, exp, float, floor, fract, hash, length, max, mix, normalize, positionLocal, positionView, positionWorld, reflect, screenUV, sin, smoothstep, step, texture, varyingProperty, vec2, vec3, vec4 } from 'three/tsl'
import { PATCHES, solid } from '../core/assets'
import type { Ctx } from '../core/context'
import type { Layout, Mere } from '../core/layout'
import { linear, WATER } from '../core/palette'
import { uShadeHigh } from '../core/paint'
import { shared, uSunColor, uSunDirection, uTime } from '../core/uniforms'
import type { Sky } from '../sky/sky'
import { blendOf, type WorldMaps } from '../terrain/maps'
import { BIOMES, type BiomeId, type CarState } from '../types'
import { glade } from './glade'
import { MARGIN, swell } from './meres'
import { Mirror, type Pool, type Warm } from './mirror'
import { Surf, pixelsOf } from './surf'
import { Wake } from './wake'
import { GRAVITY, SURF_LENGTH, SURF_PERIOD, SURF_RISE, SWASH, SWELLS, calmness, waveHeight } from './waves'

const MURK = { lucas: [0.5, 0.2, 0.1], natal: [0.5, 0.15, 0.09], praia: [0.42, 0.07, 0.05], serra: [0.9, 0.34, 0.3], mistico: [0.62, 0.2, 0.12] } as const
const BODY = Object.fromEntries(BIOMES.map((id) => [id, linear(WATER[id].body)])) as unknown as Record<BiomeId, number[]>
const ABYSS = Object.fromEntries(BIOMES.map((id) => [id, linear(WATER[id].deep)])) as unknown as Record<BiomeId, number[]>

interface Look {
  slope: any
  loose: any
  lift: any
  foam: any
  depth: any
  touch?: number
  glow?: any
  glass?: (slope: any, view: any, away: any) => any
}

export class Water {
  readonly group = new THREE.Group()
  readonly center = shared(new THREE.Vector2())
  readonly wake: Wake
  readonly mirrors: Mirror[]
  warm: Warm = async () => {}
  readonly lee = shared(new THREE.Vector4(0, 0, -2, -1)) as any
  #ctx: Ctx
  #maps: WorldMaps
  #sky: Sky
  #surface: THREE.Texture
  #noise: THREE.Texture
  #shore: THREE.Texture
  #breakers: Surf

  static async create(ctx: Ctx, layout: Layout, maps: WorldMaps, sky: Sky) {
    const [surface, noise, shore] = await Promise.all([
      ctx.assets.planes('tex/water.webp', 2, 2, ctx.quality.mobile ? 2 : 8).catch(() => solid(128, 128, 90, 40)),
      ctx.assets.planes(...PATCHES).catch(() => solid(128, 128, 128)),
      ctx.assets.texture('terrain/shore.webp', { repeat: false, anisotropy: 1 })
    ])
    shore.flipY = false
    shore.generateMipmaps = false
    shore.minFilter = THREE.LinearFilter
    shore.needsUpdate = true
    return new Water(ctx, layout, maps, sky, surface, noise, shore)
  }

  private constructor(ctx: Ctx, layout: Layout, maps: WorldMaps, sky: Sky, surface: THREE.Texture, noise: THREE.Texture, shore: THREE.Texture) {
    this.#ctx = ctx
    this.#maps = maps
    this.#sky = sky
    this.#surface = surface
    this.#noise = noise
    this.#shore = shore
    this.#breakers = new Surf({ ...pixelsOf(shore), flipped: false }, pixelsOf(noise), layout.size)
    this.group.name = 'water'
    this.wake = new Wake(ctx.ground, {
      lace: (xz, cover) => this.#lace(xz, cover, uTime),
      white: () => (uSunColor as any).mul((maps.sunlight as any)()).mul(0.82).add((uShadeHigh as any).mul(Math.PI)).mul(0.94 / Math.PI),
      rise: (xz, level) => {
        const calm = this.#calm(xz, maps.heightAt(xz).negate()).toVar()
        const under = xz.sub(this.#waves(xz, float(0), calm).push.xz).toVar()
        const coast = this.#coast(under).toVar()
        return this.#waves(under, float(0), calm).push.y.add(this.#surf(under, coast).x.mul(SURF_RISE)).add(this.#swash(under, coast)).mul(step(level, 0.05))
      }
    })
    this.mirrors = layout.meres.map((mere) => new Mirror(this.#pool(mere), ctx.quality.tier))
    this.group.add(this.#ocean(), this.#river(layout), ...layout.meres.map((mere, i) => this.#mere(mere, this.mirrors[i])), this.wake.mesh)
  }

  height(x: number, z: number, time: number) {
    const level = this.#ctx.ground.water(x, z)
    if (level > 0.05 || level < -1e5) return level
    const { x: cx, y: cz, z: from, w: to } = this.lee.value
    const share = Math.min(1, Math.max(0, (Math.hypot(x - cx, z - cz) - from) / (to - from)))
    return level + (waveHeight(x, z, time, calmness(level - this.#ctx.ground.height(x, z))) + this.#breakers.height(x, z, time)) * share * share * (3 - 2 * share)
  }

  #coast(xz: any) {
    const half = this.#maps.size / 2
    const kept: any = (clamp as any)(xz, -half + 1, half - 1)
    const read = (texture as any)(this.#shore, this.#maps.uv(kept)).level(0).rgb.toVar()
    const away = read.r.mul(read.r).mul(120).add((length as any)(xz.sub(kept)))
    return vec3(away, read.g, read.b)
  }

  #calm(xz: any, depth: any): any {
    return smoothstep(0.4, 9, depth).mul(0.92).add(0.08).mul(smoothstep(this.lee.z, this.lee.w, length(xz.sub(this.lee.xy))))
  }

  #surf(xz: any, coast: any) {
    const wobble = (texture as any)(this.#noise, xz.div(310)).level(1).r.mul(2.4).add((texture as any)(this.#noise, xz.div(96)).level(1).r.mul(0.55))
    const phase = coast.x.div(SURF_LENGTH).add(uTime.div(SURF_PERIOD)).add(wobble).toVar()
    const turn = fract(phase)
    const size = (hash as any)(floor(phase).add(4096)).mul(0.5).add(0.6)
    const front = smoothstep(0.3, 0.5, turn)
    const back = smoothstep(0.98, 0.5, turn)
    const swell = coast.y.mul(smoothstep(70, 34, coast.x)).mul(smoothstep(1, 13, coast.x))
    const crest = front.mul(back).mul(swell).mul(size)
    const froth = smoothstep(0.4, 0.5, turn).mul((smoothstep(1.16, 0.46, turn) as any).max(0).pow(1.5)).mul(smoothstep(36, 20, coast.x)).mul(coast.y).mul(size)
    return vec2(crest as any, froth as any)
  }

  #swash(xz: any, coast: any): any {
    return sin(uTime.mul((Math.PI * 2) / SURF_PERIOD).add(coast.x.div(SURF_LENGTH).mul(Math.PI * 2)).add(xz.x.mul(0.021))).mul(SWASH).mul(smoothstep(24, 0, coast.x)).mul(coast.y)
  }

  #waves(xz: any, foot: any, calm: any) {
    const push = vec3(0).toVar()
    const slope = vec2(0).toVar()
    const pinch = float(0).toVar()
    const lost = float(0).toVar()
    for (const wave of SWELLS) {
      const k = (Math.PI * 2) / wave.length
      const direction = vec2(wave.x, wave.z)
      const kept = smoothstep(wave.length * 0.5, wave.length * 0.17, foot).toVar()
      const angle = dot(direction, xz).mul(k).sub(uTime.mul(Math.sqrt(GRAVITY * k))).add(wave.phase).toVar()
      const s = sin(angle).mul(kept).toVar()
      const c = cos(angle).mul(kept).toVar()
      const height = calm.mul(wave.height)
      push.addAssign(vec3(direction.x.mul(c).mul(wave.sharp), s, direction.y.mul(c).mul(wave.sharp)).mul(height))
      slope.addAssign(direction.mul(c).mul(height).mul(k))
      pinch.addAssign(s.mul(height).mul(k * wave.sharp))
      lost.addAssign(kept.oneMinus().mul(height.mul(k).mul(height.mul(k)).mul(0.5)))
    }
    return { push, slope, pinch, lost }
  }

  #ripples(xz: any, drift: any, strength: any) {
    const read = (size: number, turn: number, speed: number) => {
      const c = Math.cos(turn)
      const s = Math.sin(turn)
      const turned = vec2(xz.x.mul(c).sub(xz.y.mul(s)), xz.x.mul(s).add(xz.y.mul(c)))
      const n = (texture as any)(this.#surface, turned.div(size).add(drift.mul(speed))).xy.mul(2).sub(1)
      return vec2(n.x.mul(c).add(n.y.mul(s)), n.y.mul(c).sub(n.x.mul(s)))
    }
    return read(6.1, 0.35, 0.043).add(read(16.7, 2.1, -0.021).mul(1.1)).add(read(57, 4.4, 0.0083).mul(1.25)).mul(strength)
  }

  #lace(xz: any, cover: any, drift: any) {
    const warp = (texture as any)(this.#noise, xz.div(23).add(drift.mul(0.01))).r.sub(0.5).mul(0.35)
    const wide = (texture as any)(this.#surface, xz.div(9.5).add(drift.mul(0.016)).add(warp))
    const fine = (texture as any)(this.#surface, xz.div(3.7).sub(drift.mul(0.023)).add(warp))
    const clots = (texture as any)(this.#noise, xz.div(5.3).add(drift.mul(0.02))).g
    const web = max(wide.b, fine.b.mul(0.82)).add(fine.a.mul(0.2)).add(clots.sub(0.5).mul(0.3))
    const edge = cover.oneMinus().mul(0.92)
    const veil = cover.mul(cover).mul(0.42)
    return clamp(smoothstep(edge.add(0.1), edge.add(0.2), web).mul(smoothstep(0, 0.2, cover)).add(veil.mul(0.4)), 0, 1)
  }

  #shade(build: () => Look) {
    const sky = this.#sky
    const maps = this.#maps
    return (Fn as any)(() => {
      const look = build()
      const half2 = maps.size / 2 - 1
      const place = maps.climate((clamp as any)(positionWorld.xz, -half2, half2)).toVar()
      const body = blendOf(BODY, place)
      const abyss = blendOf(ABYSS, place)
      const murk = blendOf(MURK, place)
      const eye = cameraPosition.sub(positionWorld).toVar()
      const distance = length(eye).toVar()
      const view = eye.div(distance).toVar()
      const slope = look.slope.toVar()
      const normal = normalize(vec3(slope.x.negate(), 1, slope.y.negate())).toVar()
      const facing = max(dot(normal, view), 0.02).toVar()
      const loose = clamp(look.loose, 0, 0.25).toVar()
      const rough = clamp(loose.mul(2).sqrt(), 0.055, 0.6).toVar()
      const fresnel = float(0.02).add(facing.oneMinus().max(0).pow(exp(rough.mul(-2.69)).mul(5)).mul(0.98).div(rough.max(0).pow(1.5).mul(22.7).add(1))).toVar()
      const sun = (maps.sunlight as any)().toVar()
      const key = (uSunColor as any).mul(sun).toVar()
      const light = key.mul(0.82).add((uShadeHigh as any).mul(Math.PI)).toVar()

      const bounce = reflect(view.negate(), normal).toVar()
      bounce.y.assign(max(bounce.y.abs(), 0.02))
      const heading = normalize(bounce).toVar()
      const mirrored = sky.radiance(heading, rough.mul(9).add(0.5) as any).toVar()

      const half = normalize(view.add(uSunDirection))
      const nh = max(dot(normal, half), 0)
      const nl = max(dot(normal, uSunDirection), 0).toVar()
      const alpha = rough.mul(rough).max(0.004).toVar()
      const lobe = nh.mul(nh).mul(alpha.mul(alpha).sub(1)).add(1)
      const spread = alpha.mul(alpha).div(lobe.mul(lobe).mul(Math.PI))
      const glint = key.mul(spread.mul(fresnel).mul(nl).mul(0.25).div(max(facing, 0.12))).min(60)

      const deep = look.depth.toVar()
      const thick = deep.div(max(view.y, 0.16)).toVar()

      const wide = (texture as any)(this.#noise, positionWorld.xz.div(640).add(uTime.mul(0.0011))).r
      const tint = mix(abyss, body, exp(look.depth.max(0).mul(-0.13))).mul(mix(float(0.88), float(1.12), smoothstep(0.42, 0.58, wide))).toVar()
      const milk = tint.mul(light).div(Math.PI)
      const across = max(dot(view.negate(), normalize(uSunDirection.add(normal.mul(0.35)))), 0).pow4().mul(max(look.lift.add(0.15), 0)).mul(2.6)
      const glowing = milk.add(tint.mul(key).mul(across))
      const clear: any = (exp as any)(murk.mul(thick.negate())).toVar()
      const under = glowing.mul(vec3(1).sub(exp(thick.mul(-0.3)))).toVar()

      const cover = look.foam.toVar()
      const touch = smoothstep(0.75, 0, deep).mul(look.touch ?? 0.72)
      cover.assign(clamp(max(cover, touch), 0, 1))
      const lace = this.#lace(positionWorld.xz, cover, uTime).toVar()
      const white = light.mul(0.94 / Math.PI)
      const glass = look.glass?.(slope, view, distance) ?? null
      const plain = mix(under, mirrored, fresnel.mul(0.62))
      const surface = (glass ? mix(plain, glass.rgb, glass.a) : plain).add(glint.min(3).mul(lace.oneMinus())).add(look.glow ?? vec3(0))
      const colour = mix(surface, white, lace).toVar()
      const film = smoothstep(0, 0.09, deep).toVar()
      const solidity = max(max(clear.g.oneMinus(), fresnel), glass ? max(lace, glass.a) : lace).mul(film)
      return vec4(max(colour, 0), solidity)
    })()
  }

  #material(position: any, look: () => Look) {
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true })
    material.positionNode = position
    const shaded = this.#shade(look)
    material.colorNode = shaded.rgb
    material.opacityNode = shaded.a
    return material
  }

  #ocean() {
    const { tier } = this.#ctx.quality
    const [rings, spokes] = tier === 'low' ? [90, 96] : tier === 'medium' ? [130, 144] : [180, 216]
    const maps = this.#maps
    const flat = varyingProperty('vec2', 'seaFlat') as any
    const lift = varyingProperty('float', 'seaLift') as any
    const reach = (attribute as any)('reach', 'float')

    const position = (Fn as any)(() => {
      const xz = positionLocal.xz.add(this.center).toVar()
      flat.assign(xz)
      const coast = this.#coast(xz).toVar()
      const half = maps.size / 2
      const kept = (clamp as any)(xz, -half + 1, half - 1)
      const depth = maps.heightAt(kept).negate().add(length(xz.sub(kept)).mul(0.3)).toVar()
      const waves = this.#waves(xz, reach, this.#calm(xz, depth))
      const surf = this.#surf(xz, coast).toVar()
      const rise = waves.push.y.add(surf.x.mul(SURF_RISE)).add(this.#swash(xz, coast)).toVar()
      lift.assign(rise)
      return vec3(xz.x.add(waves.push.x), rise, xz.y.add(waves.push.z))
    })()

    const xz = flat
    const look = (): Look => {
      const foot = max(length(dFdx(xz)), length(dFdy(xz))).toVar()
      const coast = this.#coast(xz).toVar()
      const half = maps.size / 2
      const kept = (clamp as any)(xz, -half + 1, half - 1)
      const depth = lift.sub(maps.heightAt(kept)).add(length(xz.sub(kept)).mul(0.3)).toVar()
      const calm = this.#calm(xz, depth).toVar()
      const waves = this.#waves(xz, foot, calm)
      const surf = this.#surf(xz, coast).toVar()
      const near = 1.4
      const sx = this.#surf(xz.add(vec2(near, 0)), this.#coast(xz.add(vec2(near, 0)))).x
      const sz = this.#surf(xz.add(vec2(0, near)), this.#coast(xz.add(vec2(0, near)))).x
      const surfSlope = vec2(sx.sub(surf.x), sz.sub(surf.x)).mul(SURF_RISE / near)
      const gust = (texture as any)(this.#noise, xz.div(430).add(uTime.mul(0.004))).r.toVar()
      const choppy = mix(float(0.09), float(0.2), gust).mul(mix(float(0.55), float(1), calm)).toVar()
      const slope = waves.slope.add(surfSlope).add(this.#ripples(xz, uTime, choppy)).toVar()
      const loose = waves.lost.add(smoothstep(0.12, 7, foot).mul(0.016)).add(gust.mul(0.0016)).add(0.0008)
      const torn = (texture as any)(this.#noise, xz.div(71).add(uTime.mul(0.006))).r
      const caps = smoothstep(0.24, 0.42, waves.pinch.add(torn.sub(0.5).mul(0.34))).mul(0.62).mul(smoothstep(6, 14, depth))
      const slosh = sin(uTime.mul(0.82).add((texture as any)(this.#noise, xz.div(83)).level(1).r.mul(19))).mul(0.5).add(0.5)
      const reachOut = mix(float(2.2), float(7.5), slosh).mul(mix(float(0.55), float(1.25), coast.z))
      const cliffs = smoothstep(reachOut, reachOut.mul(0.12), coast.x).mul(coast.y.oneMinus()).mul(mix(float(0.42), float(0.85), slosh))
      const wash = smoothstep(9, 0.5, coast.x).mul(coast.y).mul(0.5)
      return { slope, loose, foam: clamp(max(max(caps, surf.y.mul(0.98)), max(cliffs, wash)), 0, 1), depth, lift }
    }

    const mesh = new THREE.Mesh(disc(rings, spokes, 0.6, 3900), this.#material(position, look))
    mesh.name = 'ocean'
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.renderOrder = -20
    return mesh
  }

  #river(layout: Layout) {
    const maps = this.#maps
    const flow = (attribute as any)('flow', 'vec3')
    const side = (attribute as any)('side', 'float')
    const look = (): Look => {
      const xz = positionWorld.xz
      const fast = flow.z
      const shift = (texture as any)(this.#noise, xz.div(37)).g.mul(0.5).toVar()
      const first = fract(uTime.mul(0.34).add(shift)).toVar()
      const second = fract(first.add(0.5)).toVar()
      const slide = (part: any) => xz.sub(flow.xy.mul(fast).mul(part.sub(0.5)).mul(3)).toVar()
      const early = slide(first)
      const late = slide(second)
      const strength = mix(float(0.1), float(0.34), smoothstep(0.6, 3.4, fast))
      const share = first.sub(0.5).abs().mul(2).toVar()
      const still = vec2(0)
      const slope = mix(this.#ripples(early, still, strength), this.#ripples(late, still, strength), share)
      const depth = max(positionWorld.y.sub(maps.heightAt(xz)), 0)
      const torn = mix((texture as any)(this.#noise, early.div(7)).r, (texture as any)(this.#noise, late.div(7)).r, share).toVar()
      const rapids = smoothstep(1.9, 4.6, fast.add(torn.sub(0.5).mul(3))).toVar()
      const banks = smoothstep(0.72, 1, side.abs()).mul(0.34).mul(torn)
      return { slope, loose: float(0.0012).add(rapids.mul(0.02)), foam: clamp(max(rapids.mul(0.82), banks), 0, 1), depth, lift: float(0) }
    }
    const material = this.#material(positionLocal, look)
    const mesh = new THREE.Mesh(ribbon(layout.river), material)
    mesh.name = 'river'
    mesh.renderOrder = -19
    return mesh
  }

  #still(xz: any) {
    const gust = smoothstep(0.42, 0.62, (texture as any)(this.#noise, xz.div(190).add(uTime.mul(0.0035))).r).toVar()
    return { gust, slope: this.#ripples(xz, uTime, mix(float(0.018), float(0.075), gust)) }
  }

  #pool({ name, level, shore }: Mere): Pool {
    const xs = shore.map(([x]) => x)
    const zs = shore.map(([, z]) => z)
    const x = (Math.min(...xs) + Math.max(...xs)) / 2
    const z = (Math.min(...zs) + Math.max(...zs)) / 2
    return {
      name,
      level,
      x,
      z,
      reach: Math.max(...shore.map(([a, b]) => Math.hypot(a - x, b - z))) + 6,
      depth: (xz) => float(level).sub(this.#maps.heightAt(xz)),
      slope: (xz) => this.#still(xz).slope,
      glow: (xz) => glade(this.#noise, xz)
    }
  }

  #mere({ name, level, shore }: Mere, mirror: Mirror) {
    const maps = this.#maps
    const look = (): Look => {
      const xz = positionWorld.xz
      const depth = max(positionWorld.y.sub(maps.heightAt(xz)), 0)
      const { gust, slope } = this.#still(xz)
      const lap = sin(depth.mul(9).sub(uTime.mul(0.9)).add((texture as any)(this.#noise, xz.div(27)).g.mul(9))).mul(0.5).add(0.5)
      const foam = smoothstep(0.34, 0.06, depth).mul(lap).mul(0.26)
      return { slope, loose: float(0.0005).add(gust.mul(0.001)), foam, depth, lift: float(0), touch: 0.1, glow: glade(this.#noise, xz), glass: (slope, view, away) => mirror.look(xz, slope, view, away) }
    }
    const sheet = new THREE.ShapeGeometry(new THREE.Shape(swell(shore, MARGIN * 2).map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, level, 0)
    const mesh = new THREE.Mesh(sheet, this.#material(positionLocal, look))
    mesh.name = `mere ${name}`
    mesh.renderOrder = -19
    return mesh
  }

  reflect(renderer: THREE.WebGPURenderer, camera: THREE.PerspectiveCamera) {
    for (const mirror of this.mirrors) mirror.render(renderer, camera)
  }

  update(eye: THREE.Vector3, car: CarState, time: number, dt: number) {
    this.center.value.set(eye.x, eye.z)
    this.wake.update(car, time, dt)
    for (const mirror of this.mirrors) mirror.update(eye, this.#ctx.assets, this.warm)
  }

  dispose() {
    for (const child of this.group.children as THREE.Mesh[]) {
      child.geometry.dispose()
      ;(child.material as THREE.Material).dispose()
    }
  }
}

function disc(rings: number, spokes: number, inner: number, outer: number) {
  const count = rings * spokes + 1
  const positions = new Float32Array(count * 3)
  const normals = new Float32Array(count * 3)
  const reach = new Float32Array(count)
  const growth = (outer / inner) ** (1 / (rings - 1))
  normals[1] = 1
  reach[0] = inner
  for (let ring = 0; ring < rings; ring++) {
    const radius = inner * growth ** ring
    for (let spoke = 0; spoke < spokes; spoke++) {
      const at = 1 + ring * spokes + spoke
      const angle = ((spoke + (ring % 2) * 0.5) / spokes) * Math.PI * 2
      positions[at * 3] = Math.cos(angle) * radius
      positions[at * 3 + 2] = Math.sin(angle) * radius
      normals[at * 3 + 1] = 1
      reach[at] = Math.max(radius * (growth - 1), (radius * Math.PI * 2) / spokes)
    }
  }
  const index: number[] = []
  for (let spoke = 0; spoke < spokes; spoke++) index.push(0, 1 + ((spoke + 1) % spokes), 1 + spoke)
  for (let ring = 0; ring < rings - 1; ring++) {
    for (let spoke = 0; spoke < spokes; spoke++) {
      const next = (spoke + 1) % spokes
      const a = 1 + ring * spokes + spoke
      const b = 1 + ring * spokes + next
      const c = a + spokes
      const d = b + spokes
      if (ring % 2) index.push(a, b, d, a, d, c)
      else index.push(a, b, c, b, d, c)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geometry.setAttribute('reach', new THREE.BufferAttribute(reach, 1))
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1))
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 5000)
  return geometry
}

function ribbon(points: Layout['river']) {
  const across = 8
  const rows = points.length
  const positions: number[] = []
  const flow: number[] = []
  const sides: number[] = []
  const index: number[] = []
  for (let i = 0; i < rows; i++) {
    const [x, y, z, reach] = points[i]
    const a = points[Math.max(0, i - 1)]
    const b = points[Math.min(rows - 1, i + 1)]
    const run = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1
    const tx = (b[0] - a[0]) / run
    const tz = (b[2] - a[2]) / run
    const drop = Math.max(0, (a[1] - b[1]) / run)
    const speed = Math.min(5, 0.85 + Math.sqrt(drop) * 6.5)
    for (let j = 0; j <= across; j++) {
      const side = (j / across) * 2 - 1
      const wide = side * (reach + 2.4)
      positions.push(x - tz * wide, y, z + tx * wide)
      flow.push(tx, tz, speed * (1 - 0.55 * side * side))
      sides.push(side)
    }
    if (i === rows - 1) continue
    if (drop > 0.55) continue
    for (let j = 0; j < across; j++) {
      const at = i * (across + 1) + j
      index.push(at, at + 1, at + across + 1, at + 1, at + across + 2, at + across + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  geometry.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 3))
  geometry.setAttribute('side', new THREE.Float32BufferAttribute(sides, 1))
  geometry.setIndex(index)
  geometry.computeBoundingSphere()
  return geometry
}
