import * as THREE from 'three/webgpu'
import { Discard, Fn, attribute, cameraPosition, cos, cross, float, floor, fract, length, max, mix, mod, normalize, positionLocal, pow, sin, smoothstep, step, texture, uv, varyingProperty, vec2, vec3, vec4 } from './tsl'
import { uDelta, uTime } from '../core/uniforms'
import { cards, moving, now, past, seedOf, smeared, spaced, staged, uBreeze, uCalm, uGold, uSteady, veil, type Air } from './air'

const ROOM = 96
const CARDS = 7
const EMBERS = { low: 5, medium: 10, high: 16, ultra: 22 }
const FRAMES = 64
const COLUMNS = 8

const strip = (rows: number) => {
  const positions: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  for (let i = 0; i <= rows; i++) {
    const t = i / rows
    positions.push(-0.5, t, 0, 0.5, t, 0)
    uvs.push(0, 1 - t, 1, 1 - t)
    if (i < rows) index.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2)
  }
  return { positions, uvs, index }
}

export class Fire {
  readonly flames: THREE.Mesh
  readonly embers: THREE.Mesh
  #places: THREE.InstancedBufferAttribute
  #looks: THREE.InstancedBufferAttribute
  #sources: THREE.InstancedBufferAttribute
  #sparks: number
  #cards = 0
  #fires = 0

  constructor(air: Air, sheet: THREE.Texture, bits: THREE.Texture) {
    this.#sparks = EMBERS[air.ctx.quality.tier]
    const total = ROOM * CARDS
    this.#places = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4)
    this.#looks = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4)
    this.#sources = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * this.#sparks * 4), 4)
    this.flames = this.#makeFlames(air, sheet)
    this.embers = this.#makeEmbers(air, bits)
  }

  #makeFlames(air: Air, sheet: THREE.Texture) {
    const geometry = new THREE.InstancedBufferGeometry()
    const { positions, uvs, index } = strip(6)
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geometry.setAttribute('place', this.#places)
    geometry.setAttribute('look', this.#looks)
    geometry.setIndex(index)
    geometry.instanceCount = 0
    const place = (attribute as any)('place', 'vec4')
    const look = (attribute as any)('look', 'vec4')
    const traits = varyingProperty('vec4', 'flameTraits') as any
    const bent = (time: any) => {
      const h = positionLocal.y
      const eye = cameraPosition as any
      const towards = normalize(vec3(eye.x.sub(place.x), 0, eye.z.sub(place.z))).toVar()
      const right = cross(vec3(0, 1, 0), towards).toVar()
      const flip = step(0.5, fract(look.z.mul(7.31))).mul(2).sub(1)
      const pulse = sin(time.mul(5.3).add(look.z.mul(40))).mul(0.05).add(sin(time.mul(8.9).add(look.z.mul(70))).mul(0.035)).mul(uCalm).add(1).toVar()
      const tall = place.w.mul(mix(float(1), pulse, h))
      const wide = look.x.mul(positionLocal.x).mul(flip)
      const lean = (uBreeze as any).mul(h.mul(h)).mul(place.w).mul(0.16)
      const lick = right.mul(sin(time.mul(3.7).add(look.z.mul(30)).sub(h.mul(3.4))).mul(h).mul(place.w).mul(0.05).mul(uCalm))
      return place.xyz.add(right.mul(wide)).add(vec3(0, h.mul(tall), 0)).add(lean).add(lick)
    }
    const material = veil(air.ctx, false)
    material.positionNode = moving(
      () => {
        const away = length((cameraPosition as any).sub(place.xyz))
        const pace = mix(float(31), float(25), look.y).mul(mix(float(0.7), float(1), uCalm))
        traits.assign(vec4((mod as any)((uTime as any).mul(pace).add(look.z.mul(FRAMES)), FRAMES), look.y, look.w.mul(smoothstep(place.w.mul(0.45), place.w.mul(0.95), away)), place.w))
        return bent(now)
      },
      () => bent(past)
    )
    material.colorNode = (Fn as any)(() => {
      const frame = traits.x
      const read = (index: any) => {
        const k = (mod as any)(floor(index), FRAMES).toVar()
        const cell = vec2((mod as any)(k, COLUMNS), floor(k.div(COLUMNS)))
        const at = cell.add(uv().mul(0.985).add(0.0075)).div(vec2(COLUMNS * 2, COLUMNS))
        return (texture as any)(sheet, at.add(vec2(traits.y.mul(0.5), 0)))
      }
      const flame = mix(read(frame), read(frame.add(1)), fract(frame)).toVar()
      const light = flame.r.mul(flame.r).toVar()
      const heat = flame.b.toVar()
      const cover = flame.g.mul(spaced(traits.w.mul(0.12).add(0.03))).toVar()
      Discard(cover.lessThan(0.012))
      const deep = vec3(0.62, 0.035, (uGold as any).mul(-0.03))
      const orange = vec3(1.35, 0.2, (uGold as any).mul(-0.11))
      const gold = vec3(2.1, 0.72, (uGold as any).mul(-0.16))
      const pale = vec3(3.1, 1.75, 0.02)
      const tone = mix(mix(mix(deep, orange, smoothstep(0.08, 0.4, heat)), gold, smoothstep(0.36, 0.74, heat)), pale, smoothstep(0.7, 1.02, heat))
      const body = tone.mul(light.mul(0.62).add(light.mul(light))).mul(traits.z).mul(uSteady)
      const edge = smoothstep(0.02, 0.2, cover)
      return vec4(body.mul(edge), cover.mul(0.9).mul(traits.z.min(1)))
    })()
    return staged(geometry, material, 'flames', 4)
  }

  #makeEmbers(air: Air, bits: THREE.Texture) {
    const source = (attribute as any)('source', 'vec4')
    const seed = seedOf()
    const tone = varyingProperty('vec4', 'emberTone') as any
    const life = seed.x.mul(1.5).add(1.3)
    const turn = (time: any) => fract(time.div(life).add(seed.y))
    const path = (time: any) => {
      const age = turn(time).toVar()
      const lap = floor(time.div(life).add(seed.y))
      const luck = (k: number) => (fract as any)(sin(lap.mul(17.13).add(seed.z.mul(91.7)).add(k)).mul(24634.63))
      const size = source.w
      const angle = luck(1).mul(6.283)
      const start = vec3(cos(angle), 0, sin(angle)).mul(luck(2).mul(0.32).mul(size))
      const speed = size.sqrt().mul(luck(3).mul(1.3).add(1.25))
      const s = age.mul(life).toVar()
      const rise = speed.mul(s).mul(age.mul(-0.3).add(1))
      const whirl = age.mul(size.mul(0.5).add(0.22))
      const swing = vec3(sin(s.mul(5.1).add(luck(4).mul(40))), sin(s.mul(6.7).add(luck(5).mul(30))).mul(0.4), cos(s.mul(4.3).add(luck(6).mul(50)))).mul(whirl)
      return source.xyz.add(start).add(vec3(0, rise.add(size.mul(0.35)), 0)).add(swing).add((uBreeze as any).mul(s.mul(age)).mul(0.75))
    }
    const spread = (at: any, velocity: any) => {
      const away = length(at.sub(cameraPosition)).toVar()
      const size = max(seed.w.mul(0.007).add(0.0055), away.mul(0.0011)).mul(smoothstep(75, 45, away)).mul(smoothstep(1, 0.7, turn(now)))
      return smeared(at, positionLocal, size.mul(2.6), float(0), velocity)
    }
    const material = veil(air.ctx, false)
    material.positionNode = moving(
      () => {
        const at = path(now).toVar()
        const before = path(past).toVar()
        const jumped = step(turn(now), turn(past))
        const velocity = mix(at.sub(before).div(max(uDelta, 0.001)), vec3(0), jumped).toVar()
        const age = turn(now)
        const blink = sin(now.mul(seed.w.mul(17).add(9)).add(seed.x.mul(60))).mul(0.35).mul(uCalm).add(0.75)
        const heat = smoothstep(1, 0, age).toVar()
        tone.assign(vec4(mix(vec3(1.9, 0.2, -0.12), vec3(5.6, 1.9, -0.3), heat).mul(uSteady), blink.mul(smoothstep(0, 0.06, age)).mul(pow(heat, 0.7))))
        return spread(at, velocity)
      },
      () => {
        const before = path(past).toVar()
        return spread(before, vec3(0))
      }
    )
    material.colorNode = (Fn as any)(() => {
      const look = (texture as any)(bits, vec2(2, 3).add(uv()).div(4)).toVar()
      const shine = look.g.mul(1.5).add(pow(look.r, 3).mul(0.08)).mul(tone.a).toVar()
      Discard(shine.lessThan(0.01))
      return vec4(tone.rgb.mul(shine), 0)
    })()
    const mesh = staged(cards(ROOM * this.#sparks, { source: this.#sources }, 59), material, 'embers', 5)
    ;(mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = 0
    return mesh
  }

  add(at: THREE.Vector3, size: number, phase: number) {
    if (this.#fires >= ROOM) return
    const big = size > 0.95 ? 1 : 0
    const amount = size < 0.5 ? 2 : size < 0.95 ? 3 : CARDS
    for (let i = 0; i < amount; i++) {
      const slot = this.#cards++
      const turn = phase * 6.28 + i * 2.4
      const ring = i === 0 ? 0 : size * (big ? 0.24 : 0.1) * Math.sqrt(i / amount)
      const grow = i === 0 ? 1 : big ? 0.62 + ((i * 0.37 + phase) % 1) * 0.34 : 0.8
      const height = size * (big ? 1.95 : 2.75) * grow
      const width = height * (big ? 0.72 : 0.5)
      this.#places.setXYZW(slot, at.x + Math.cos(turn) * ring, at.y - size * 0.05, at.z + Math.sin(turn) * ring, height)
      this.#looks.setXYZW(slot, width, big, (phase + i * 0.293) % 1, i === 0 ? 1 : 0.72)
    }
    const first = this.#fires * this.#sparks
    for (let i = 0; i < this.#sparks; i++) this.#sources.setXYZW(first + i, at.x, at.y, at.z, size)
    this.#fires++
    this.#places.needsUpdate = this.#looks.needsUpdate = this.#sources.needsUpdate = true
    ;(this.flames.geometry as THREE.InstancedBufferGeometry).instanceCount = this.#cards
    ;(this.embers.geometry as THREE.InstancedBufferGeometry).instanceCount = this.#fires * this.#sparks
  }

  update() {
    this.flames.visible = this.embers.visible = this.#fires > 0
  }
}
