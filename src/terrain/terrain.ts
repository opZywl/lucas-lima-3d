import * as THREE from 'three/webgpu'
import { Fn, If, abs, attribute, clamp, dFdx, dFdy, exp2, float, floor, fract, hash, int, length, max, mix, normalWorldGeometry, normalize, positionLocal, positionWorld, pow, property, sin, smoothstep, texture, transformNormalToView, vec2, vec3, vec4 } from 'three/tsl'
import type { Ctx } from '../core/context'
import { growing } from '../core/grow'
import { GROUND, SOIL, chalkOf, inkOf } from '../core/palette'
import { strokeOf } from '../core/strokes'
import { shared, uWet } from '../core/uniforms'
import { BIOMES } from '../types'
import { PAINT, climateOf, type WorldMaps } from './maps'

const LAYERS = 8
const GRASS = 0
const ROCK = 2
const SNOW = 3
const BLUR = 2.6

type Hue = 'paint' | 'ink' | 'chalk'

const HUES: Record<Hue, (tint: THREE.Color) => THREE.Color> = { paint: (tint) => tint, ink: inkOf, chalk: chalkOf }

export const paintOf = (layer: number, place: any, hue: Hue = 'paint'): any => {
  const [lucas, natal, praia, serra] = BIOMES.map((id) => vec3(...HUES[hue](new THREE.Color(GROUND[id][layer])).toArray()))
  return lucas.mul(place.x).add(natal.mul(place.y)).add(praia.mul(place.z)).add(serra.mul(place.w))
}

type Coat = 'terrain' | 'cliff' | 'turf'

const SHELF = 9.5

const shelves = (place: any, near: any, wide: any, up: any, grain: any): any => {
  const high = place.y.add(wide.r.mul(44)).toVar()
  const level = high.add(sin(high.mul(0.17)).mul(4.4)).add(sin(high.mul(0.071).add(1.3)).mul(8)).add(near.b.mul(4)).div(SHELF).toVar()
  const inside = fract(level).toVar()
  const soft = grain.div(SHELF).clamp(0.012, 0.4).toVar()
  const lip = smoothstep(float(0.84).sub(soft), float(0.84).add(soft), inside).mul(smoothstep(1, float(1).sub(soft), inside))
  const under = smoothstep(float(0.17).add(soft.mul(3)), soft, inside)
  const own = (hash as any)(floor(level).add(64)).toVar()
  const press = own.mul(7).fract().mul(0.7).add(0.4)
  const cut = vec3(own.mul(0.26).add(0.87)).mul(mix(vec3(1), vec3(1.2, 1.16, 1.08), lip.mul(press))).mul(mix(vec3(1), vec3(0.6, 0.54, 0.77), under.mul(press)))
  const steep = smoothstep(0.9, 0.66, up).mul(smoothstep(2.6, 0.7, grain))
  return mix(vec3(1), cut, steep)
}

export class Terrain {
  readonly group = new THREE.Group()
  readonly material: THREE.MeshStandardNodeMaterial
  readonly #make: (coat: Coat, shade: boolean) => THREE.MeshStandardNodeMaterial
  #focus = shared(new THREE.Vector2())
  #center = shared(new THREE.Vector2())
  #snap: number
  #maps: WorldMaps

  constructor(ctx: Ctx, maps: WorldMaps, noise: THREE.Texture, strokes: THREE.Texture) {
    this.#maps = maps
    const cells = ctx.quality.tier === 'low' ? 128 : 256
    const levels = cells === 256 ? 4 : 5
    this.#snap = 2 ** levels
    this.#make = (coat, shade) => this.#makeMaterial(strokes, noise, coat, shade)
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

  #makeMaterial(strokes: THREE.Texture, noise: THREE.Texture, coat: Coat, shade: boolean) {
    const maps = this.#maps
    const material = new THREE.MeshStandardNodeMaterial()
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

    else material.positionNode = growing()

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
      const wide = (texture as any)(noise, xz.div(217)).rgb.toVar()
      const near = (texture as any)(noise, xz.div(31)).rgb.toVar()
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
          const [name, span, power] = SOIL[layer]
          const [page] = strokeOf(name)
          const sharp = smoothstep(0.02, 0.98, raw.add(jitter.mul(raw).mul(raw.oneMinus()).mul(4)))
          const read = (spot: any, across: any, down: any) => (texture as any)(strokes, spot.div(span)).depth(int(page)).grad(across.div(span), down.div(span)).r
          const mark = float(0).toVar()
          if (layer === ROCK) {
            const side: any = (pow as any)((abs as any)(smooth), vec3(5)).toVar()
            side.divAssign(side.x.add(side.y).add(side.z))
            const p = positionWorld
            mark.assign(read(p.zy, dx.zy, dy.zy).mul(side.x).add(read(p.xz, dx.xz, dy.xz).mul(side.y)).add(read(p.xy, dx.xy, dy.xy).mul(side.z)))
          } else mark.assign(read(xz, dx.xz, dy.xz))
          mark.assign(mark.mul(2).sub(1).mul(power))
          const tone: any = mix(mix(paintOf(layer, place), paintOf(layer, place, 'ink'), mark.negate().max(0)), paintOf(layer, place, 'chalk'), mark.max(0)).toVar()
          if (layer === ROCK) {
            const strata = smoothstep(0.42, 0.58, (texture as any)(noise, vec2(positionWorld.y.add(wide.r.mul(26)).div(41), positionWorld.x.add(positionWorld.z).div(610))).a)
            const stain = smoothstep(0.4, 0.6, upright.a)
            tone.mulAssign(mix(vec3(0.8, 0.78, 0.92), vec3(1.12, 1.08, 1.02), strata.mul(0.55).add(stain.mul(0.45))))
            tone.mulAssign(shelves(positionWorld, near, wide, smooth.y, max(length(dx), length(dy)).div(BLUR)))
            const moss = smoothstep(0.62, 0.74, smooth.y.add(near.g.sub(0.45).mul(0.4))).mul(maps.snow(xz).oneMinus()).mul(0.85)
            tone.assign(mix(tone, paintOf(GRASS, place).mul(0.92), moss))
          } else if (layer === GRASS) tone.mulAssign(mix(mix(vec3(0.86, 0.92, 0.94), vec3(1.05, 1.03, 0.94), stroke), vec3(1.1, 1.06, 0.86), broad.mul(0.5)))
          else tone.mulAssign(mix(vec3(0.93, 0.92, 0.97), vec3(1.03, 1.02, 1), stroke.mul(0.6).add(broad.mul(0.4))))
          const weight = sharp.mul(exp2(mark.mul(4))).toVar()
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
