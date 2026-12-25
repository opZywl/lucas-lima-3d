import * as THREE from 'three/webgpu'
import { Fn, If, abs, attribute, cameraPosition, clamp, dFdx, dFdy, exp2, float, fract, int, length, max, mix, normalWorldGeometry, normalize, positionLocal, positionWorld, pow, property, smoothstep, texture, transformNormalToView, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { solid } from '../core/assets'
import type { Ctx } from '../core/context'
import { DETAIL, GROUND, linear } from '../core/palette'
import { uWet } from '../core/uniforms'
import { BIOMES } from '../types'
import { PAINT, climateOf, type WorldMaps } from './maps'

const found = import.meta.glob<{ default: { layers: GroundLayer[] } }>('../../shared/ground.json', { eager: true })

const LAYERS = 8
const GRASS = 0
const ROCK = 2
const SNOW = 3
const BLUR = 2.6

export const paintOf = (layer: number, place: any): any => {
  const [lucas, natal, praia, serra] = BIOMES.map((id) => vec3(...linear(GROUND[id][layer])))
  return lucas.mul(place.x).add(natal.mul(place.y)).add(praia.mul(place.z)).add(serra.mul(place.w))
}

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
    const [color, noise] = await Promise.all([
      ctx.assets.texture('terrain/ground_c.ktx2', { srgb: true, anisotropy: ctx.quality.mobile ? 2 : 4 }).catch(() => flatLayers()),
      ctx.assets.texture('tex/noise.webp').catch(() => solid(128, 128, 128, 128))
    ])
    return new Terrain(ctx, maps, color, noise)
  }

  private constructor(ctx: Ctx, maps: WorldMaps, color: THREE.Texture, noise: THREE.Texture) {
    this.#maps = maps
    const cells = ctx.quality.tier === 'low' ? 128 : 256
    const levels = cells === 256 ? 4 : 5
    this.#snap = 2 ** levels
    this.#make = (coat, shade) => this.#makeMaterial(color, noise, ctx.quality.tier !== 'low', coat, shade)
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

  #makeMaterial(color: THREE.Texture, noise: THREE.Texture, rich: boolean, coat: Coat, shade: boolean) {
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

    const bump = property('vec3', 'groundBump') as any

    const blend = (Fn as any)(() => {
      const xz = positionWorld.xz.toVar()
      const a = maps.paint(xz, PAINT.a).toVar()
      const b = maps.paint(xz, PAINT.b).toVar()
      const c = maps.paint(xz, PAINT.c).toVar()
      const place = climateOf(a.a, b.a, c.a).toVar()
      const smooth: any = (native ? maps.normalAt(xz) : normalize(normalWorldGeometry)).toVar()
      bump.assign(smooth)
      const weights = native ? [a.r, a.g, a.b, b.r, b.g, b.b, c.r, c.g] : [float(1), float(0), float(0), float(0), float(0), float(0), float(0), float(0)]
      const dx = dFdx(positionWorld).mul(BLUR).toVar()
      const dy = dFdy(positionWorld).mul(BLUR).toVar()
      const distance = length(positionWorld.sub(cameraPosition)).toVar()
      const wide = (texture as any)(noise, xz.div(217)).rgb.toVar()
      const near = (texture as any)(noise, xz.div(31)).rgb.toVar()
      const far = smoothstep(14, 70, distance).toVar()
      const sum = vec3(0).toVar()
      const total = float(0.0001).toVar()
      const icy = float(0).toVar()
      const jitter = near.r.sub(0.5).mul(0.35)
      const ragged = near.g.sub(0.5)
      const wall = (coat === 'cliff' ? smoothstep(0.76, 0.66, smooth.y.add(ragged.mul(0.34))) : coat === 'turf' ? float(0) : smoothstep(0.55, 0.46, smooth.y.add(ragged.mul(0.12)))).toVar()
      if (!native) {
        const frost = smoothstep(0.42, 0.58, maps.snow(clamp(xz, -outer, outer)).add(ragged.mul(0.3)))
        weights[SNOW] = frost
        weights[GRASS] = frost.oneMinus()
      }
      const upright = (texture as any)(noise, vec2(positionWorld.x.sub(positionWorld.z).div(74), positionWorld.y.div(52))).toVar()
      const stroke = smoothstep(0.46, 0.54, near.r).toVar()
      const broad = smoothstep(0.44, 0.56, wide.r).toVar()

      for (let layer = 0; layer < LAYERS; layer++) {
        if (!native && layer !== GRASS && layer !== ROCK && layer !== SNOW) continue
        if (coat === 'turf' && layer === ROCK) continue
        const raw = (layer === ROCK ? max(weights[layer], wall) : weights[layer].mul(wall.oneMinus())).toVar()
        If(raw.greaterThan(0.012), () => {
          const size = layers[layer]?.size ?? 4
          const sharp = smoothstep(0.02, 0.98, raw.add(jitter.mul(raw).mul(raw.oneMinus()).mul(4)))
          const read = (u: any, ux: any, uy: any) => (texture as any)(color, u).depth(int(layer)).grad(ux, uy)
          const q = mix(float(1 / size), float(1 / (size * 3.4)), rich ? far : float(0.3)).toVar()
          const grain: any = vec4(0).toVar()
          if (layer === ROCK) {
            const side: any = (pow as any)((abs as any)(smooth), vec3(5)).toVar()
            side.divAssign(side.x.add(side.y).add(side.z))
            const p = positionWorld.mul(q)
            const px = dx.mul(q)
            const py = dy.mul(q)
            grain.assign(read(p.zy, px.zy, py.zy).mul(side.x).add(read(p.xz, px.xz, py.xz).mul(side.y)).add(read(p.xy, px.xy, py.xy).mul(side.z)))
          } else grain.assign(read(xz.mul(q), dx.xz.mul(q), dy.xz.mul(q)))
          const [r, g, l] = layers[layer]?.color ?? [0.3, 0.3, 0.3]
          const relative = grain.rgb.div(vec3(r, g, l)).clamp(0.3, 1.8)
          const tone: any = paintOf(layer, place).mul(mix(vec3(1), relative, DETAIL[layer])).toVar()
          if (layer === ROCK) {
            const strata = smoothstep(0.42, 0.58, (texture as any)(noise, vec2(positionWorld.y.add(wide.r.mul(26)).div(41), positionWorld.x.add(positionWorld.z).div(610))).a)
            const stain = smoothstep(0.4, 0.6, upright.a)
            tone.mulAssign(mix(vec3(0.8, 0.78, 0.92), vec3(1.12, 1.08, 1.02), strata.mul(0.55).add(stain.mul(0.45))))
            const moss = smoothstep(0.62, 0.74, smooth.y.add(near.g.sub(0.45).mul(0.4))).mul(maps.snow(xz).oneMinus()).mul(0.85)
            tone.assign(mix(tone, paintOf(GRASS, place).mul(0.92), moss))
          } else if (layer === GRASS) tone.mulAssign(mix(mix(vec3(0.86, 0.92, 0.94), vec3(1.05, 1.03, 0.94), stroke), vec3(1.1, 1.06, 0.86), broad.mul(0.5)))
          else tone.mulAssign(mix(vec3(0.93, 0.92, 0.97), vec3(1.03, 1.02, 1), stroke.mul(0.6).add(broad.mul(0.4))))
          const weight = sharp.mul(exp2(grain.a.mul(5))).toVar()
          sum.addAssign(tone.mul(weight))
          if (layer === SNOW) icy.addAssign(weight)
          total.addAssign(weight)
        })
      }
      const tone = sum.div(total).toVar()
      const tide = native ? smoothstep(0.75, 0.1, positionWorld.y).mul(b.g.add(b.b)).mul(place.z) : smoothstep(3.4, 0.6, positionWorld.y.add(ragged.mul(2.4)))
      if (!native) tone.assign(mix(tone, tone.mul(vec3(0.68, 0.86, 0.72)), smoothstep(6.5, 2.5, positionWorld.y.add(ragged.mul(4)))))
      const damp = max(uWet.mul(0.4).mul(icy.div(total).oneMinus()), tide)
      return tone.mul(mix(vec3(1), vec3(0.72, 0.68, 0.76), damp))
    })()

    material.colorNode = blend
    material.normalNode = (transformNormalToView as any)(bump)
    material.roughnessNode = float(0.92)
    material.metalnessNode = float(0)
    material.aoNode = shade ? (attribute as any)('color', 'vec4').a : float(1)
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

export const turfTone = (place: any, near: any, wide: any): any => {
  const stroke = smoothstep(0.46, 0.54, near)
  const broad = smoothstep(0.44, 0.56, wide)
  return paintOf(GRASS, place).mul(mix(mix(vec3(0.86, 0.92, 0.94), vec3(1.05, 1.03, 0.94), stroke), vec3(1.1, 1.06, 0.86), broad.mul(0.5)))
}

function flatLayers() {
  const texture = new THREE.DataArrayTexture(new Uint8Array(4 * 4 * LAYERS * 4).fill(128), 4, 4, LAYERS)
  texture.colorSpace = THREE.SRGBColorSpace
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
