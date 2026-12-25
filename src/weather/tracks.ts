import type * as THREE from 'three/webgpu'
import { Discard, Fn, abs, attribute, cameraPosition, cross, dot, fract, length, max, mix, normalize, positionLocal, positionWorld, smoothstep, step, texture, varyingProperty, vec3, vec4 } from './tsl'
import { uSunColor, uSunDirection, uTime } from '../core/uniforms'
import type { CarState, Surface } from '../types'
import { cards, staged, veil, type Air } from './air'
import { Ring } from './ring'

const ROOM = { low: 320, medium: 900, high: 1800, ultra: 2600 }
const STEP = 0.42
const DEPTH: Partial<Record<Surface, number>> = { snow: 1, sand: 0.72, wetsand: 0.8, mud: 0.95, dirt: 0.42, grass: 0.16 }
const SOFT: Partial<Record<Surface, number>> = { snow: 0, sand: 1, wetsand: 2, mud: 3, dirt: 3, grass: 3 }

interface Trail {
  x: number
  y: number
  z: number
  sx: number
  sz: number
  depth: number
  run: number
  open: boolean
}

export class Tracks {
  readonly mesh: THREE.Mesh
  #ring: Ring
  #trails: Trail[] = Array.from({ length: 4 }, () => ({ x: 0, y: 0, z: 0, sx: 1, sz: 0, depth: 0, run: 0, open: false }))
  #last = -1e4
  readonly #life: number

  constructor(air: Air, half = 0.15) {
    const { tier } = air.ctx.quality
    this.#life = tier === 'low' ? 14 : 38
    this.#ring = new Ring(ROOM[tier], 16)
    for (let i = 0; i < this.#ring.count; i++) this.#ring.data[i * 16 + 3] = -1e4
    const from = (attribute as any)('head', 'vec4')
    const to = (attribute as any)('tail', 'vec4')
    const sides = (attribute as any)('sides', 'vec4')
    const mark = (attribute as any)('mark', 'vec4')
    const spot = varyingProperty('vec4', 'trackSpot') as any
    const kind = varyingProperty('vec3', 'trackKind') as any
    const aside = varyingProperty('vec3', 'trackSide') as any
    const material = veil(air.ctx, false, 'scale')
    material.polygonOffset = true
    material.polygonOffsetFactor = -2
    material.polygonOffsetUnits = -6
    material.positionNode = (Fn as any)(() => {
      const t = positionLocal.y.mul(0.5).add(0.5).toVar()
      const s = positionLocal.x
      const side = mix(sides.xy, sides.zw, t).toVar()
      const middle = mix(from.xyz, to.xyz, t)
      const flat = middle.xz.add(side.mul(s).mul(half * 1.75)).toVar()
      const age = (uTime as any).sub(from.w).div(this.#life)
      const alive = step(age, 1).mul(step(-500, from.w))
      const ground = air.heightAt(flat)
      const y = max(ground, middle.y.sub(0.05)).add(0.022)
      spot.assign(vec4(s, mix(mark.x, mark.y, t), mix(mark.z, to.w, t), smoothstep(1, 0.45, age).mul(alive)))
      kind.assign(vec3(mark.w, from.w, t))
      aside.assign(vec3(side.x, 0, side.y))
      return mix(vec3(0, -900, 0), vec3(flat.x, y, flat.y), alive)
    })()
    material.colorNode = (Fn as any)(() => {
      const s = spot.x.mul(1.75).toVar()
      const run = spot.y
      const deep = spot.z.mul(spot.w).mul(smoothstep(95, 45, length(positionWorld.sub(cameraPosition)))).toVar()
      Discard(deep.lessThan(0.01))
      const rough = (texture as any)(air.maps.noise, positionWorld.xz.mul(1.15)).rg.sub(0.5).toVar()
      const edge = s.add(rough.x.mul(0.32)).toVar()
      const inside = smoothstep(1.03, 0.9, abs(edge)).toVar()
      const berm = smoothstep(0.92, 1.08, abs(edge)).mul(smoothstep(1.72, 1.2, abs(edge))).toVar()
      const lugs = fract(run.mul(7.2).add(abs(s).mul(0.62))).toVar()
      const bar = smoothstep(0.12, 0.24, lugs).mul(smoothstep(0.7, 0.58, lugs)).mul(smoothstep(0.06, 0.16, abs(abs(s).sub(0.04)))).toVar()
      const slopeAlong = smoothstep(0.12, 0.24, lugs).mul(smoothstep(0.3, 0.22, lugs)).sub(smoothstep(0.54, 0.62, lugs).mul(smoothstep(0.74, 0.66, lugs))).mul(inside).mul(0.6)
      const wall = smoothstep(0.62, 0.98, abs(edge)).mul(smoothstep(1.1, 0.98, abs(edge))).mul(edge.sign()).mul(-1.15)
      const outer = smoothstep(1.02, 1.15, abs(edge)).mul(smoothstep(1.7, 1.3, abs(edge))).mul(edge.sign()).mul(0.75)
      const across = normalize(aside)
      const along = normalize(cross(vec3(0, 1, 0), across))
      const up = air.maps.normalAt(positionWorld.xz).toVar()
      const bent = normalize(up.sub(across.mul(wall.add(outer).add(rough.y.mul(0.5).mul(inside.add(berm)))).mul(deep)).add(along.mul(slopeAlong).mul(deep))).toVar()
      const sun = (air.maps.sunlight as any)()
      const key = (uSunColor as any).mul(sun).toVar()
      const sky = air.dome().mul(Math.PI).toVar()
      const before = key.mul(max(dot(up, uSunDirection), 0)).add(sky).max(0.0001).toVar()
      const occluded = inside.mul(0.2).add(bar.mul(inside).mul(0.1)).mul(deep).oneMinus()
      const after = key.mul(max(dot(bent, uSunDirection), 0)).mul(inside.mul(deep).mul(smoothstep(0.7, 0.15, uSunDirection.y)).mul(0.42).oneMinus()).add(sky.mul(occluded).mul(bent.y.mul(0.35).add(0.65)))
      const packed = mix(mix(vec3(0.9, 0.94, 1), vec3(0.8, 0.77, 0.72), step(0.5, kind.x)), mix(vec3(0.62, 0.6, 0.57), vec3(0.6, 0.55, 0.5), step(2.5, kind.x)), step(1.5, kind.x))
      const tint = mix(vec3(1), packed, inside.mul(deep)).mul(berm.mul(deep).mul(0.1).add(1))
      const amount = max(inside, berm).toVar()
      return vec4(mix(vec3(1), after.div(before).mul(tint), amount.mul(smoothstep(0, 0.12, deep))), 1)
    })()
    const parts = { head: this.#ring.part(4, 0), tail: this.#ring.part(4, 4), sides: this.#ring.part(4, 8), mark: this.#ring.part(4, 12) }
    this.mesh = staged(cards(this.#ring.count, parts as any, 3), material, 'tracks', -25)
    this.mesh.geometry.deleteAttribute('seed')
  }

  update(car: CarState, time: number) {
    for (let i = 0; i < 4; i++) {
      const wheel = car.wheels[i]
      const trail = this.#trails[i]
      const depth = wheel.contact && car.submerged < 0.12 ? (DEPTH[wheel.surface] ?? 0) : 0
      const { x, y, z } = wheel.contactPoint
      if (!depth) {
        trail.open = false
        continue
      }
      if (!trail.open) {
        trail.open = true
        trail.depth = 0
        trail.x = x
        trail.y = y
        trail.z = z
        trail.sx = 0
        trail.sz = 0
        continue
      }
      const dx = x - trail.x
      const dz = z - trail.z
      const gap = Math.hypot(dx, dz)
      if (gap < STEP) continue
      if (gap > 4) {
        trail.open = false
        continue
      }
      const sx = -dz / gap
      const sz = dx / gap
      const fromX = trail.sx || trail.sz ? trail.sx : sx
      const fromZ = trail.sx || trail.sz ? trail.sz : sz
      const strength = depth * (0.8 + Math.min(0.35, wheel.slip * 0.6))
      const at = this.#ring.next()
      const { data } = this.#ring
      data[at] = trail.x
      data[at + 1] = trail.y
      data[at + 2] = trail.z
      data[at + 3] = time
      data[at + 4] = x
      data[at + 5] = y
      data[at + 6] = z
      data[at + 7] = strength
      data[at + 8] = fromX
      data[at + 9] = fromZ
      data[at + 10] = sx
      data[at + 11] = sz
      data[at + 12] = trail.run
      data[at + 13] = trail.run + gap
      data[at + 14] = trail.depth
      data[at + 15] = SOFT[wheel.surface] ?? 3
      trail.x = x
      trail.y = y
      trail.z = z
      trail.sx = sx
      trail.sz = sz
      trail.depth = strength
      trail.run = (trail.run + gap) % 512
      this.#last = time
    }
    this.#ring.flush()
    this.mesh.visible = time - this.#last < this.#life
  }
}

