import * as THREE from 'three/webgpu'
import { Discard, Fn, attribute, cameraPosition, clamp, cos, dot, exp, floor, length, max, min, mix, mod, normalize, positionLocal, sin, smoothstep, step, texture, transformNormalToView, uv, varyingProperty, vec2, vec3, vec4 } from './tsl'
import { cards, moving, now, past, seedOf, staged, turned, uBreeze, viewRight, viewUp, type Air } from './air'
import { alive, pop, puffy } from './puffy'
import { Ring } from './ring'
import { GRID, SHAPE } from './shapes'

const PUFFS = { low: 44, medium: 84, high: 120, ultra: 160 }
const BITS = { low: 150, medium: 300, high: 440, ultra: 600 }
const GLOWING = 16
const FLAT = 32
const ALONG = 64
const TUMBLING = new Set<number>([SHAPE.paper, SHAPE.strip, SHAPE.leaf, SHAPE.petal, SHAPE.chip, SHAPE.blade])

export interface Shot {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  wait: number
  life: number
  from: number
  to: number
  drag: number
  fall: number
  r: number
  g: number
  b: number
  cell: number
  glow: number
}

export const blankShot = (): Shot => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wait: 0, life: 1, from: 0.1, to: 0.5, drag: 1, fall: 0, r: 1, g: 1, b: 1, cell: 0, glow: 0 })

export class Burst {
  readonly puffs: THREE.Mesh
  readonly bits: THREE.Mesh
  #clouds: Ring
  #grains: Ring
  #cloudy = -1
  #grainy = -1

  constructor(air: Air, shapes: THREE.Texture) {
    const { tier } = air.ctx.quality
    this.#clouds = new Ring(PUFFS[tier], 16)
    this.#grains = new Ring(BITS[tier], 16)
    for (const ring of [this.#clouds, this.#grains]) for (let i = 0; i < ring.count; i++) ring.data[i * 16 + 3] = -1e4
    this.puffs = this.#makePuffs(air)
    this.bits = this.#makeBits(air, shapes)
  }

  #parts(ring: Ring) {
    return { origin: ring.part(4, 0), launch: ring.part(4, 4), form: ring.part(4, 8), tone: ring.part(4, 12) }
  }

  #nodes() {
    const origin = (attribute as any)('origin', 'vec4')
    const launch = (attribute as any)('launch', 'vec4')
    const form = (attribute as any)('form', 'vec4')
    const tone = (attribute as any)('tone', 'vec4')
    const ageAt = (time: any) => time.sub(origin.w).div(launch.w)
    const path = (time: any, windy: number) => {
      const t = max(time.sub(origin.w), 0).toVar()
      const slid = exp(t.mul(form.z).negate()).oneMinus().div(form.z).toVar()
      const hung = t.sub(slid).toVar()
      return origin.xyz.add(launch.xyz.mul(slid)).sub(vec3(0, form.w.mul(hung).div(form.z), 0)).add((uBreeze as any).mul(hung).mul(windy))
    }
    const rushAt = (time: any) => {
      const kept = exp(max(time.sub(origin.w), 0).mul(form.z).negate()).toVar()
      return launch.xyz.mul(kept).sub(vec3(0, form.w.mul(kept.oneMinus()).div(form.z), 0))
    }
    return { origin, launch, form, tone, ageAt, path, rushAt }
  }

  #makePuffs(air: Air) {
    const { form, tone, ageAt, path } = this.#nodes()
    const seed = seedOf()
    const material = puffy('puff', (time) => {
      const age = ageAt(time).toVar()
      const at = path(time, 0.5).toVar()
      const girth = mix(form.x, form.y, clamp(age, 0, 1).max(0).pow(0.5)).mul(pop(age)).mul(alive(age)).toVar()
      at.y.assign(max(at.y, air.heightAt(at.xz).add(girth.mul(0.62))))
      const size = girth.mul(smoothstep(girth.mul(0.7), girth.mul(1.7).add(0.5), length(at.sub(cameraPosition))))
      return { at, size, tone: tone.rgb, glow: tone.w, turn: seed.x.mul(6.28).add(age.mul(seed.y.sub(0.5)).mul(2.4)) }
    })
    const mesh = staged(cards(this.#clouds.count, this.#parts(this.#clouds) as any, 71), material, 'puffs', 0)
    mesh.receiveShadow = true
    return mesh
  }

  #makeBits(air: Air, shapes: THREE.Texture) {
    const { origin, form, tone, ageAt, path, rushAt } = this.#nodes()
    const seed = seedOf()
    const dye = varyingProperty('vec4', 'bitDye') as any
    const cell = varyingProperty('vec2', 'bitCell') as any
    const lean = varyingProperty('vec3', 'bitLean') as any
    const stand = (time: any, keep: boolean) => {
      const age = ageAt(time).toVar()
      const t = max(time.sub(origin.w), 0).toVar()
      const code = floor(tone.w).toVar()
      const along = step(ALONG - 0.5, code).toVar()
      code.subAssign(along.mul(ALONG))
      const flat = step(FLAT - 0.5, code).toVar()
      code.subAssign(flat.mul(FLAT))
      const glowing = step(GLOWING - 0.5, code).toVar()
      code.subAssign(glowing.mul(GLOWING))
      const at = path(time, 0.35).toVar()
      at.addAssign(vec3(sin(t.mul(3.7).add(seed.x.mul(30))), 0, cos(t.mul(3.1).add(seed.y.mul(30)))).mul(min(t, 1).mul(flat).mul(0.16)))
      const floorAt = max(air.heightAt(at.xz), origin.y.sub(1.6)).add(0.03).toVar()
      const under = at.y.sub(floorAt).toVar()
      at.y.assign(floorAt.add(mix(min(under.negate().mul(0.24), 0.3), under, step(0, under))))
      const away = length(at.sub(cameraPosition)).toVar()
      const size = max(mix(form.x, form.y, clamp(age, 0, 1)), away.mul(0.0016)).mul(smoothstep(0, 0.07, age)).mul(smoothstep(1, 0.62, age)).mul(alive(age)).mul(smoothstep(0.4, 1.3, away)).toVar()
      const flip = cos(seed.z.mul(6.28).add(t.mul(seed.w.mul(7).add(5)))).toVar()
      const free = turned(vec2(positionLocal.x.mul(mix(1, flip, flat)), positionLocal.y), seed.x.mul(6.28).add(t.mul(seed.y.sub(0.5)).mul(10))).toVar()
      const rush = rushAt(time).toVar()
      const line = vec2(dot(rush, viewRight()), dot(rush, viewUp())).toVar()
      const speed = length(line).max(0.001).toVar()
      line.divAssign(speed)
      const long = min(speed.mul(0.06), 1.1).add(1).toVar()
      const led = line.mul(positionLocal.y.mul(long).negate()).add(vec2(line.y, line.x.negate()).mul(positionLocal.x.div(long.sqrt())))
      const offset = mix(free, led, along).mul(size)
      if (keep) {
        const heat = mix(tone.rgb.mul(mix(1, mix(0.68, 1, step(0, flip)), flat)), tone.rgb, glowing)
        dye.assign(vec4(heat, mix(0.24, tone.w.sub(floor(tone.w)).mul(12), glowing)))
        cell.assign(vec2((mod as any)(code, GRID), floor(code.div(GRID))))
        lean.assign(normalize(normalize((cameraPosition as any).sub(at)).mul(0.6).add(vec3(0, 0.8, 0))))
      }
      return at.add(viewRight().mul(offset.x)).add(viewUp().mul(offset.y))
    }
    const material: any = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 })
    material.positionNode = moving(() => stand(now, true), () => stand(past, false))
    material.colorNode = (Fn as any)(() => {
      const field = (texture as any)(shapes, cell.add(clamp(uv(), 0.02, 0.98)).div(GRID)).r.toVar()
      Discard(field.lessThan(0.5))
      return vec4(dye.rgb.mul(smoothstep(0.55, 0.64, field).mul(0.24).add(0.76)), 1)
    })()
    material.normalNode = transformNormalToView(lean).normalize()
    material.emissiveNode = dye.rgb.mul(dye.a)
    material.side = THREE.DoubleSide
    const mesh = staged(cards(this.#grains.count, this.#parts(this.#grains) as any, 73), material, 'bits', 0)
    mesh.receiveShadow = true
    return mesh
  }

  #write(ring: Ring, shot: Shot, time: number, code: number) {
    const at = ring.next()
    const { data } = ring
    data[at] = shot.x
    data[at + 1] = shot.y
    data[at + 2] = shot.z
    data[at + 3] = time + shot.wait
    data[at + 4] = shot.vx
    data[at + 5] = shot.vy
    data[at + 6] = shot.vz
    data[at + 7] = shot.life
    data[at + 8] = shot.from
    data[at + 9] = shot.to
    data[at + 10] = Math.max(0.25, shot.drag)
    data[at + 11] = shot.fall
    data[at + 12] = shot.r
    data[at + 13] = shot.g
    data[at + 14] = shot.b
    data[at + 15] = code
  }

  puff(shot: Shot, time: number) {
    this.#write(this.#clouds, shot, time, shot.glow)
    this.#cloudy = Math.max(this.#cloudy, time + shot.wait + shot.life)
  }

  bit(shot: Shot, time: number) {
    const { cell, glow } = shot
    const code = cell + (glow > 0 ? GLOWING + Math.min(0.99, glow / 12) : 0) + (TUMBLING.has(cell) ? FLAT : 0) + (cell === SHAPE.drop || (glow > 0 && cell === SHAPE.strip) ? ALONG : 0)
    this.#write(this.#grains, shot, time, code)
    this.#grainy = Math.max(this.#grainy, time + shot.wait + shot.life)
  }

  update(time: number) {
    this.#clouds.flush()
    this.#grains.flush()
    this.puffs.visible = time < this.#cloudy
    this.bits.visible = time < this.#grainy
  }
}
