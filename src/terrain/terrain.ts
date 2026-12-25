import * as THREE from 'three/webgpu'
import { Fn, If, abs, attribute, cameraPosition, clamp, cross, dFdx, dFdy, dot, exp2, float, fract, int, length, max, mix, normalWorldGeometry, normalize, positionLocal, positionWorld, pow, property, smoothstep, texture, transformNormalToView, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { solid } from '../core/assets'
import type { Ctx } from '../core/context'
import { uWeights, uWet } from '../core/uniforms'
import type { WorldMaps } from './maps'
const found = import.meta.glob<{ default: { layers: GroundLayer[] } }>('../../shared/ground.json', { eager: true })

const LAYERS = 8
const GRASS = 0
const ROCK = 2
const SNOW = 3

interface GroundLayer {
  size: number
  color?: [number, number, number]
}

type Coat = 'terrain' | 'cliff' | 'turf'

export class Terrain {
  readonly group = new THREE.Group()
  readonly material: THREE.MeshStandardNodeMaterial
  readonly #make: (coat: Coat, shade: boolean) => THREE.MeshStandardNodeMaterial
  #focus = uniform(new THREE.Vector2())
  #center = uniform(new THREE.Vector2())
  #snap: number
  #maps: WorldMaps

  static async create(ctx: Ctx, maps: WorldMaps) {
    const [color, detail, noise] = await Promise.all([
      ctx.assets.texture('terrain/ground_c.ktx2', { srgb: true, anisotropy: ctx.quality.mobile ? 4 : 8 }).catch(() => flatLayers(true)),
      ctx.assets.texture('terrain/ground_n.ktx2', { anisotropy: ctx.quality.mobile ? 2 : 8 }).catch(() => flatLayers(false)),
      ctx.assets.texture('tex/noise.webp').catch(() => solid(128, 128, 128, 128))
    ])
    return new Terrain(ctx, maps, color, detail, noise)
  }

  private constructor(ctx: Ctx, maps: WorldMaps, color: THREE.Texture, detail: THREE.Texture, noise: THREE.Texture) {
    this.#maps = maps
    const cells = ctx.quality.tier === 'low' ? 128 : 256
    const levels = cells === 256 ? 4 : 5
    this.#snap = 2 ** levels
    this.#make = (coat, shade) => this.#makeMaterial(color, detail, noise, ctx.quality.tier !== 'low', coat, shade)
    this.material = this.#make('terrain', false)
    for (let level = 0; level < levels; level++) {
      const mesh = new THREE.Mesh(ring(cells, 2 ** level, level > 0), this.material)
      mesh.name = `terrain ${level}`
      mesh.frustumCulled = false
      mesh.receiveShadow = true
      mesh.castShadow = false
      mesh.matrixAutoUpdate = false
      this.group.add(mesh)
    }
    this.group.name = 'terrain'
  }

  coat(name: 'cliff' | 'turf', shade: boolean) {
    return this.#make(name, shade)
  }

  #makeMaterial(color: THREE.Texture, detail: THREE.Texture, noise: THREE.Texture, rich: boolean, coat: Coat, shade: boolean) {
    const maps = this.#maps
    const material = new THREE.MeshStandardNodeMaterial()
    const layers = Object.values(found)[0]?.default.layers ?? []
    const spacing = (attribute as any)('spacing', 'float')
    const reach = (attribute as any)('reach', 'float')
    const outer = maps.size / 2 - 0.01

    const native = coat === 'terrain'
    if (native) material.positionNode = (Fn as any)(() => {
      const flat = positionLocal.xz.add(this.#center).toVar()
      const away = max(abs(flat.x.sub(this.#focus.x)), abs(flat.y.sub(this.#focus.y)))
      const morph = smoothstep(reach.mul(0.74), reach.mul(0.92), away)
      const odd = fract(positionLocal.xz.div(spacing).mul(0.5)).mul(2)
      flat.subAssign(odd.mul(spacing).mul(morph))
      const kept = clamp(flat, -outer, outer)
      const over = length(flat.sub(kept))
      const coarse = smoothstep(1.4, 6, spacing.mul(morph.add(1)))
      const river = (texture as any)(maps.channel, maps.uv(kept)).level(0).r
      return vec3(flat.x, maps.heightAt(kept).sub(over.mul(0.4)).sub(river.mul(coarse).mul(5)), flat.y)
    })()

    const shaded = property('vec4', 'groundColor') as any
    const surface = property('vec4', 'groundSurface') as any
    const bump = property('vec3', 'groundBump') as any

    const blend = (Fn as any)(() => {
      const xz = positionWorld.xz.toVar()
      const at = maps.uv(xz)
      const a = (texture as any)(maps.layersA, at).rgb.toVar()
      const b = (texture as any)(maps.layersB, at).rgb.toVar()
      const c = (texture as any)(maps.layersC, at).rgb.toVar()
      const smooth: any = (native ? maps.normalAt(xz) : normalize(normalWorldGeometry)).toVar()
      const weights = native ? [a.r, a.g, a.b, b.r, b.g, b.b, c.r, c.g] : [float(1), float(0), float(0), float(0), float(0), float(0), float(0), float(0)]
      const dx = dFdx(positionWorld).toVar()
      const dy = dFdy(positionWorld).toVar()
      const distance = length(positionWorld.sub(cameraPosition)).toVar()
      const wide = (texture as any)(noise, xz.div(217)).rgb.toVar()
      const near = (texture as any)(noise, xz.div(31)).rgb.toVar()
      const far = smoothstep(14, 70, distance).toVar()
      const sumColor = vec4(0).toVar()
      const sumSurface = vec4(0).toVar()
      const total = float(0.0001).toVar()
      const jitter = near.r.sub(0.5).mul(0.35)
      const ragged = near.g.sub(0.5)
      const wall = (coat === 'cliff' ? smoothstep(0.8, 0.6, smooth.y.add(ragged.mul(0.34))) : coat === 'turf' ? float(0) : smoothstep(0.6, 0.4, smooth.y.add(ragged.mul(0.12)))).toVar()
      if (!native) {
        const frost = smoothstep(0.35, 0.65, maps.snow(clamp(xz, -outer, outer)).add(ragged.mul(0.3)))
        weights[SNOW] = frost
        weights[GRASS] = frost.oneMinus()
      }
      const upright = (texture as any)(noise, vec2(positionWorld.x.sub(positionWorld.z).div(74), positionWorld.y.div(52))).toVar()
      const choice = smoothstep(0.44, 0.56, upright.r.mul(0.6).add(wide.r.mul(0.4))).toVar()

      for (let layer = 0; layer < LAYERS; layer++) {
        if (!native && layer !== GRASS && layer !== ROCK && layer !== SNOW) continue
        if (coat === 'turf' && layer === ROCK) continue
        const raw = (layer === ROCK ? max(weights[layer], wall) : weights[layer].mul(wall.oneMinus())).toVar()
        If(raw.greaterThan(0.012), () => {
          const size = layers[layer]?.size ?? 4
          const sharp = smoothstep(0.02, 0.98, raw.add(jitter.mul(raw).mul(raw.oneMinus()).mul(4)))
          const read = (map: THREE.Texture, u: any, ux: any, uy: any) => (texture as any)(map, u).depth(int(layer)).grad(ux, uy)
          const pick = (scale: any) => {
            const q = (float as any)(1 / size).div(scale)
            if (layer === ROCK) {
              const side: any = (pow as any)((abs as any)(smooth), vec3(5)).toVar()
              side.divAssign(side.x.add(side.y).add(side.z))
              const p = positionWorld.mul(q)
              const px = dx.mul(q)
              const py = dy.mul(q)
              const tone = read(color, p.zy, px.zy, py.zy).mul(side.x).add(read(color, p.xz, px.xz, py.xz).mul(side.y)).add(read(color, p.xy, px.xy, py.xy).mul(side.z))
              const grain = read(detail, p.zy, px.zy, py.zy).mul(side.x).add(read(detail, p.xz, px.xz, py.xz).mul(side.y)).add(read(detail, p.xy, px.xy, py.xy).mul(side.z))
              return { tone, grain }
            }
            const u = xz.mul(q)
            return { tone: read(color, u, dx.xz.mul(q), dy.xz.mul(q)), grain: read(detail, u, dx.xz.mul(q), dy.xz.mul(q)) }
          }
          const tone = vec4(0).toVar()
          const grain = vec4(0).toVar()
          if (layer === ROCK) {
            const spread = mix(float(1), float(2.7), far)
            const first = choice.lessThan(0.99)
            If(first, () => {
              const part = pick(rich ? spread : float(2))
              tone.addAssign(part.tone.mul(choice.oneMinus()))
              grain.addAssign(part.grain.mul(choice.oneMinus()))
            })
            If(choice.greaterThan(0.01), () => {
              const part = pick(rich ? spread.mul(2.35) : float(4.6))
              tone.addAssign(part.tone.mul(choice))
              grain.addAssign(part.grain.mul(choice))
            })
            const strata = (texture as any)(noise, vec2(positionWorld.y.add(wide.r.mul(26)).div(41), positionWorld.x.add(positionWorld.z).div(610))).a
            const stain = upright.a.mul(0.5).add(strata.mul(0.5))
            const cool = vec3(0.7, 0.82, 0.95)
            const warm = vec3(1.02, 0.92, 0.84)
            const calm = mix(tone.rgb, vec3(...(layers[ROCK]?.color ?? ([0.186, 0.169, 0.149] as const))), far.mul(0.42))
            const moss = smoothstep(0.42, 0.78, smooth.y.add(near.g.sub(0.45).mul(0.5))).mul(maps.snow(xz).oneMinus()).mul(0.72)
            tone.assign(vec4(mix(calm.mul(mix(cool, warm, wide.g)).mul(mix(float(0.62), float(1.34), stain)), vec3(0.062, 0.088, 0.026), moss), tone.a))
          } else if (rich) {
            If(far.lessThan(0.99), () => {
              const close = pick(1)
              tone.addAssign(close.tone.mul(far.oneMinus()))
              grain.addAssign(close.grain.mul(far.oneMinus()))
            })
            If(far.greaterThan(0.01), () => {
              const wideView = pick(4.7)
              tone.addAssign(wideView.tone.mul(far))
              grain.addAssign(wideView.grain.mul(far))
            })
          } else {
            const only = pick(1.6)
            tone.assign(only.tone)
            grain.assign(only.grain)
          }
          if (layer === GRASS) tone.assign(vec4(tone.rgb.mul(mix(vec3(0.82, 1.2, 0.62), vec3(1.02, 1.16, 0.7), wide.g.mul(0.4).add(near.r.mul(0.6)))), tone.a))
          const weight = sharp.mul(exp2(tone.a.mul(5))).toVar()
          sumColor.addAssign(vec4(tone.rgb, layer === SNOW ? 1 : 0).mul(weight))
          sumSurface.addAssign(grain.mul(weight))
          total.addAssign(weight)
        })
      }
      const mixed = sumColor.div(total).toVar()
      const fine = sumSurface.div(total).toVar()
      const patchy = mix(float(0.8), float(1.16), wide.r).mul(mix(float(0.9), float(1.08), near.r))
      const tone = mixed.rgb.mul(mix(patchy, float(1), mixed.a.mul(0.7))).toVar()
      const dryness = smoothstep(0.35, 0.75, wide.g).mul(a.r).mul(0.18)
      tone.assign(mix(tone, tone.mul(vec3(1.25, 1.04, 0.62)), dryness))
      const tide = native ? smoothstep(0.75, 0.1, positionWorld.y).mul(b.g.add(b.b)).mul(uWeights.z) : smoothstep(3.4, 0.6, positionWorld.y.add(ragged.mul(2.4)))
      if (!native) tone.assign(mix(tone, tone.mul(vec3(0.62, 0.86, 0.5)), smoothstep(6.5, 2.5, positionWorld.y.add(ragged.mul(4)))))
      const damp = max(uWet.mul(0.55).mul(mixed.a.oneMinus()), tide).toVar()
      tone.mulAssign(mix(float(1), float(0.55), damp))
      shaded.assign(vec4(tone, mixed.a))
      const rough = mix(clamp(fine.b, 0.05, 1), float(0.32), damp.mul(0.8))
      surface.assign((vec4 as any)(rough, fine.a, damp, 0))
      const tilt = fine.xy.mul(2).sub(1).mul(mix(float(1), float(0.55), far)).toVar()
      const base = smooth
      const along = mix(vec3(1, 0, 0), vec3(base.z, 0, base.x.negate()), smoothstep(0.92, 0.7, base.y.abs())).toVar()
      const tangent: any = native ? normalize(vec3(base.y, base.x.negate(), 0)) : normalize(along.sub(base.mul(dot(along, base))))
      const bitangent: any = native ? normalize(vec3(0, base.z.negate(), base.y)) : (cross as any)(tangent, base)
      const steep = max(float(1).sub(dot(tilt, tilt)), 0.05).sqrt()
      bump.assign(normalize(tangent.mul(tilt.x).add(bitangent.mul(tilt.y.negate())).add(base.mul(steep))))
      return shaded.rgb
    })()

    material.colorNode = blend
    material.normalNode = (transformNormalToView as any)(bump)
    material.roughnessNode = surface.x
    material.metalnessNode = float(0)
    const dusk = shade ? (attribute as any)('color', 'vec4').a : float(1)
    material.aoNode = pow(surface.y, 1.2).mul(dusk)
    return material
  }

  update(x: number, z: number) {
    this.#focus.value.set(x, z)
    this.#center.value.set(Math.round(x / this.#snap) * this.#snap, Math.round(z / this.#snap) * this.#snap)
  }

  dispose() {
    for (const mesh of this.group.children) (mesh as THREE.Mesh).geometry.dispose()
    this.material.dispose()
  }
}

const TONES = [[88, 104, 52], [78, 70, 44], [118, 114, 108], [226, 232, 242], [214, 190, 146], [150, 124, 90], [120, 96, 70], [52, 50, 52]]

function flatLayers(tones: boolean) {
  const data = new Uint8Array(4 * 4 * LAYERS * 4)
  for (let i = 0; i < LAYERS * 16; i++) data.set(tones ? [...TONES[Math.floor(i / 16)], 128] : [128, 128, 215, 255], i * 4)
  const texture = new THREE.DataArrayTexture(data, 4, 4, LAYERS)
  texture.colorSpace = tones ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.needsUpdate = true
  return texture as unknown as THREE.Texture
}

function ring(cells: number, spacing: number, hollow: boolean) {
  const side = cells + 1
  const half = cells / 2
  const positions = new Float32Array(side * side * 3)
  for (let z = 0; z < side; z++) {
    for (let x = 0; x < side; x++) {
      const at = (z * side + x) * 3
      positions[at] = (x - half) * spacing
      positions[at + 2] = (z - half) * spacing
    }
  }
  const index: number[] = []
  const inner = cells / 4
  for (let z = 0; z < cells; z++) {
    for (let x = 0; x < cells; x++) {
      if (hollow && x >= inner && x < cells - inner && z >= inner && z < cells - inner) continue
      const a = z * side + x
      const b = a + 1
      const c = a + side
      const d = c + 1
      index.push(a, c, b, b, c, d)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('spacing', new THREE.BufferAttribute(new Float32Array(side * side).fill(spacing), 1))
  geometry.setAttribute('reach', new THREE.BufferAttribute(new Float32Array(side * side).fill(half * spacing), 1))
  const up = new Float32Array(side * side * 3)
  for (let i = 1; i < up.length; i += 3) up[i] = 1
  geometry.setAttribute('normal', new THREE.BufferAttribute(up, 3))
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1))
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 5000)
  return geometry
}
