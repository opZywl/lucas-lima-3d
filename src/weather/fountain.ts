import * as THREE from 'three/webgpu'
import { Discard, Fn, attribute, cameraPosition, clamp, cross, dot, float, floor, fract, length, max, mix, mod, normalize, positionLocal, positionWorld, pow, reflect, screenUV, sin, smoothstep, step, texture, uv, varyingProperty, vec2, vec3, vec4 } from './tsl'
import { backdropColor } from '../core/backdrop'
import { uDelta, uSunColor, uSunDirection, uTime } from '../core/uniforms'
import { cards, moving, now, past, seeded, seedOf, smeared, spaced, staged, uBreeze, veil, viewRight, viewUp, type Air } from './air'

const JETS = 26
const ROOM = 4
const DROPS = { low: 24, medium: 60, high: 110, ultra: 160 }
const GRAVITY = 9.81

export interface FountainSpec {
  at: THREE.Vector3
  height: number
  radius: number
  basin: number
}

export class Fountains {
  readonly jets: THREE.Mesh
  readonly drops: THREE.Mesh
  #roots = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * JETS * 4), 4)
  #thrusts = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * JETS * 4), 4)
  #begins: THREE.InstancedBufferAttribute
  #heads: THREE.InstancedBufferAttribute
  #each: number
  #count = 0
  #middle: THREE.Vector3[] = []
  #random = seeded(311)

  constructor(air: Air, strands: THREE.Texture, bits: THREE.Texture) {
    this.#each = DROPS[air.ctx.quality.tier]
    this.#begins = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * this.#each * 4), 4)
    this.#heads = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * this.#each * 4), 4)
    this.jets = this.#makeJets(air, strands)
    this.drops = this.#makeDrops(air, bits)
  }

  #makeJets(air: Air, strands: THREE.Texture) {
    const rows = 18
    const positions: number[] = []
    const uvs: number[] = []
    const index: number[] = []
    for (let i = 0; i <= rows; i++) {
      for (const s of [-1, 1]) {
        positions.push(s, i / rows, 0)
        uvs.push(s * 0.5 + 0.5, i / rows)
      }
      if (i < rows) index.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2)
    }
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geometry.setAttribute('root', this.#roots)
    geometry.setAttribute('thrust', this.#thrusts)
    geometry.setIndex(index)
    geometry.instanceCount = 0
    const root = (attribute as any)('root', 'vec4')
    const thrust = (attribute as any)('thrust', 'vec4')
    const flight = varyingProperty('vec4', 'jetFlight') as any
    const shade = varyingProperty('vec3', 'jetShade') as any
    const facing = varyingProperty('vec3', 'jetSide') as any
    const material = veil(air.ctx)
    material.positionNode = (Fn as any)(() => {
      const t = positionLocal.y.mul(thrust.w).toVar()
      const surge = sin((uTime as any).mul(1.7).add(root.w.mul(9))).mul(0.05).add(sin((uTime as any).mul(4.1).add(root.w.mul(23))).mul(0.025)).add(0.97).toVar()
      const velocity = thrust.xyz.mul(vec3(surge, surge.sqrt(), surge)).toVar()
      const at = root.xyz.add(velocity.mul(t)).sub(vec3(0, t.mul(t).mul(GRAVITY / 2), 0)).add((uBreeze as any).mul(t.mul(t)).mul(0.12)).toVar()
      const heading = normalize(velocity.sub(vec3(0, t.mul(GRAVITY), 0)))
      const view = normalize((cameraPosition as any).sub(at))
      const side = normalize(cross(heading, view)).toVar()
      const wide = mix(float(0.045), float(0.2), positionLocal.y.pow(1.3)).mul(root.w.mul(0.4).add(0.8))
      flight.assign(vec4(t, root.w, thrust.w, positionLocal.y))
      facing.assign(side)
      shade.assign(air.key(at).mul(0.17).add(air.ambient().mul(1.05)).add(air.lamps(at).mul(0.1)))
      return at.add(side.mul(positionLocal.x.mul(wide)))
    })()
    material.colorNode = (Fn as any)(() => {
      const t = flight.x
      const x = uv().x
      const run = t.sub(uTime).toVar()
      const strand = (texture as any)(strands, vec2(x.mul(0.16).add(flight.y.mul(3.7)), run.div(0.9).add(flight.y))).toVar()
      const strand2 = (texture as any)(strands, vec2(x.mul(0.3).add(flight.y.mul(7.1)), run.div(0.42))).toVar()
      const body = strand.r.mul(0.5).add(strand2.r.mul(0.3)).add(strand2.g.mul(0.5)).toVar()
      const rim = x.sub(0.5).abs().mul(2).toVar()
      const broken = smoothstep(0.25, 1, flight.w).toVar()
      const need = mix(float(-0.2), float(0.46), broken).add(rim.mul(rim).mul(0.62)).toVar()
      const alpha = smoothstep(need, need.add(0.3), body).mul(smoothstep(1, 0.72, rim)).mul(mix(float(0.94), float(0.7), broken)).mul(spaced(0.1)).toVar()
      Discard(alpha.lessThan(0.02))
      const view = normalize((cameraPosition as any).sub(positionWorld)).toVar()
      const ripple = strand2.r.sub(strand.r).mul(0.9)
      const normal = normalize(facing.mul(x.sub(0.5).mul(1.7).add(ripple)).add(view.mul(rim.mul(rim).oneMinus().max(0.05).sqrt()))).toVar()
      const shine = pow(max(dot(normal, normalize(view.add(uSunDirection))), 0), 60).mul(1.6)
      const mirrored = air.sky.radiance(normalize(reflect(view.negate(), normal).add(vec3(0, 0.12, 0))), 3)
      const fresnel = pow(max(dot(normal, view), 0).oneMinus(), 3).mul(0.62).add(0.07)
      const bend = vec2(dot(normal, viewRight()), dot(normal, viewUp()).negate()).mul(0.02)
      const behind = air.rich ? backdropColor(clamp(screenUV.add(bend), 0.001, 0.999)).mul(vec3(0.86, 0.95, 0.96)) : shade.mul(0.45)
      const clear = mix(behind, mirrored, fresnel)
      const frothy = smoothstep(mix(float(0.62), float(0.34), broken), mix(float(1.05), float(0.82), broken), body).mul(mix(float(0.55), float(0.92), broken))
      const colour = mix(clear, shade.mul(mix(float(0.7), float(1.15), clamp(body, 0, 1))), frothy).add((uSunColor as any).mul(shine).mul(air.sun(positionWorld)))
      return vec4(colour.mul(alpha), alpha)
    })()
    return staged(geometry, material, 'fountain', 2)
  }

  #makeDrops(air: Air, bits: THREE.Texture) {
    const begin = (attribute as any)('begin', 'vec4')
    const head = (attribute as any)('head', 'vec4')
    const seed = seedOf()
    const shade = varyingProperty('vec4', 'fountainShade') as any
    const cell = varyingProperty('float', 'fountainCell') as any
    const path = (time: any) => {
      const t = fract(time.div(head.w).add(begin.w)).mul(head.w).toVar()
      return begin.xyz.add(head.xyz.mul(t)).sub(vec3(0, t.mul(t).mul(GRAVITY / 2), 0)).add((uBreeze as any).mul(t.mul(t)).mul(0.2))
    }
    const spread = (at: any, velocity: any) => smeared(at, positionLocal, seed.x.mul(seed.x).mul(0.035).add(0.014), seed.y.mul(6.28), velocity)
    const material = veil(air.ctx, false)
    material.positionNode = moving(
      () => {
        const at = path(now).toVar()
        const velocity = at.sub(path(past)).div(max(uDelta, 0.001)).toVar()
        velocity.mulAssign(step(length(velocity), 16))
        const age = fract(now.div(head.w).add(begin.w))
        shade.assign(vec4(air.key(at).mul(0.26).add(air.ambient().mul(1.3)).add(air.lamps(at).mul(0.16)), smoothstep(0, 0.06, age).mul(smoothstep(1, 0.92, age))))
        cell.assign(floor(seed.z.mul(3.999)))
        return spread(at, velocity)
      },
      () => spread(path(past), vec3(0))
    )
    material.colorNode = (Fn as any)(() => {
      const kind = cell.add(0.5).floor()
      const look = (texture as any)(bits, vec2((mod as any)(kind, 4), 1).add(uv()).div(4)).toVar()
      const alpha = look.r.mul(shade.a).mul(0.8).toVar()
      Discard(alpha.lessThan(0.03))
      return vec4(shade.rgb.mul(look.g.mul(1.3).add(0.3)).mul(alpha), alpha)
    })()
    const mesh = staged(cards(ROOM * this.#each, { begin: this.#begins, head: this.#heads }, 97), material, 'fountain-drops', 5)
    ;(mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = 0
    return mesh
  }

  add({ at, height, radius, basin }: FountainSpec) {
    if (this.#count >= ROOM) return
    const random = this.#random
    const first = this.#count * JETS
    const up = Math.sqrt(2 * GRAVITY * height)
    for (let i = 0; i < JETS; i++) {
      const inner = i < 6
      const ring = inner ? i / 6 : (i - 6) / (JETS - 6)
      const turn = ring * Math.PI * 2 + (inner ? 0.3 : 0)
      const lift = inner ? up * (0.92 + random() * 0.12) : up * (i % 2 ? 0.62 : 0.74)
      const flight = (lift / GRAVITY) * 2 * 1.03
      const reach = inner ? radius * 0.14 * (0.4 + random()) : radius * (i % 2 ? 0.6 : 0.84)
      const start = inner ? 0.03 : 0.12
      this.#roots.setXYZW(first + i, at.x + Math.cos(turn) * start, at.y, at.z + Math.sin(turn) * start, random())
      this.#thrusts.setXYZW(first + i, (Math.cos(turn) * reach) / flight, lift, (Math.sin(turn) * reach) / flight, flight)
    }
    const base = this.#count * this.#each
    for (let i = 0; i < this.#each; i++) {
      const splash = i % 3 !== 0
      const turn = random() * Math.PI * 2
      if (splash) {
        const from = radius * (0.5 + random() * 0.42)
        const lift = 0.8 + random() * 1.5
        this.#begins.setXYZW(base + i, at.x + Math.cos(turn) * from, at.y - basin, at.z + Math.sin(turn) * from, random() * 10)
        this.#heads.setXYZW(base + i, Math.cos(turn) * (random() - 0.3) * 0.7, lift, Math.sin(turn) * (random() - 0.3) * 0.7, (lift / GRAVITY) * 2)
      } else {
        const lift = up * (0.55 + random() * 0.5)
        const flight = (lift / GRAVITY) * 2.05
        const out = (radius * (0.2 + random() * 0.75)) / flight
        this.#begins.setXYZW(base + i, at.x, at.y, at.z, random() * 10)
        this.#heads.setXYZW(base + i, Math.cos(turn) * out, lift, Math.sin(turn) * out, flight)
      }
    }
    this.#count++
    this.#middle.push(at.clone())
    for (const data of [this.#roots, this.#thrusts, this.#begins, this.#heads]) data.needsUpdate = true
    ;(this.jets.geometry as THREE.InstancedBufferGeometry).instanceCount = this.#count * JETS
    ;(this.drops.geometry as THREE.InstancedBufferGeometry).instanceCount = this.#count * this.#each
  }

  update(eye: THREE.Vector3) {
    let near = Infinity
    for (const middle of this.#middle) near = Math.min(near, eye.distanceTo(middle))
    this.jets.visible = near < 420
    this.drops.visible = near < 90
  }
}
