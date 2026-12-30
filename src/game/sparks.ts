import * as THREE from 'three/webgpu'
import { Fn, abs, atan, attribute, cameraPosition, clamp, cos, dot, exp, float, fract, fwidth, length, max, mix, normalize, normalLocal, positionGeometry, positionWorld, sin, smoothstep, step, uv, varyingProperty, vec3, vec4 } from 'three/tsl'
import type { Ctx } from '../core/context'
import { uNight } from '../core/uniforms'
import { moving, now, past } from '../weather/air'
import { glyphGeometry } from './glyph'

export interface SparkSpot {
  id: string
  x: number
  y: number
  z: number
}

const LONG_AGO = -1000
const NEVER = 1e6
const REACH = 2.7
const LIFT = 1.2
const HEIGHT = 1.35
const FAT = 1.42
const TAU = Math.PI * 2
const ROUND = 2.9
const CLOSE = 34
const FAR = 240
const STRIDE = 3

const tint = (hex: string) => {
  const { r, g, b } = new THREE.Color(hex)
  return vec3(r, g, b)
}
const GOLD = '#ffc21f'

interface Troop {
  mesh: THREE.InstancedMesh
  seat: THREE.InstancedBufferAttribute
  pick: THREE.InstancedBufferAttribute
}

export class Sparks {
  readonly group = new THREE.Group()
  readonly spots: SparkSpot[]
  readonly taken = new Set<string>()
  #seats: Float32Array
  #picks: Float32Array
  #near: Troop | null = null
  #far: Troop | null = null
  #beams: Troop | null = null
  #eye = new THREE.Vector3(Infinity, 0, 0)

  constructor(ctx: Ctx, spots: SparkSpot[], taken: Iterable<string>) {
    this.spots = spots
    this.group.name = 'sparks'
    const known = new Set(spots.map((spot) => spot.id))
    for (const id of taken) if (known.has(id)) this.taken.add(id)
    const seats = (this.#seats = new Float32Array(spots.length * 4))
    const picks = (this.#picks = new Float32Array(spots.length))
    spots.forEach((spot, i) => {
      seats.set([spot.x, Math.max(spot.y, ctx.ground.height(spot.x, spot.z) - 0.1) + LIFT, spot.z, (i * 0.618) % 1], i * 4)
      picks[i] = this.taken.has(spot.id) ? LONG_AGO : NEVER
    })
    if (!spots.length) return
    const gold = this.#glyph()
    this.#near = this.#add(glyphGeometry(HEIGHT, FAT), gold, 'glyphs')
    this.#far = this.#add(glyphGeometry(HEIGHT, FAT, true), gold, 'glyphs far')
    this.#beams = this.#add(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), this.#beam(), 'beams')
  }

  #add(geometry: THREE.BufferGeometry, material: THREE.Material, name: string): Troop {
    const count = this.spots.length
    const seat = new THREE.InstancedBufferAttribute(this.#seats.slice(), 4)
    const pick = new THREE.InstancedBufferAttribute(this.#picks.slice(), 1)
    geometry.setAttribute('sparkSeat', seat.setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('sparkPick', pick.setUsage(THREE.DynamicDrawUsage))
    const mesh = new THREE.InstancedMesh(geometry, material, count)
    const still = new THREE.Matrix4()
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, still)
    mesh.name = name
    mesh.frustumCulled = false
    this.group.add(mesh)
    return { mesh, seat, pick }
  }

  #enlist(troop: Troop | null, from: number, to: number) {
    if (!troop) return
    const { mesh, seat, pick } = troop
    const { x, y, z } = this.#eye
    let count = 0
    for (let i = 0; i < this.spots.length; i++) {
      const at = i * 4
      const away = Math.hypot(this.#seats[at] - x, this.#seats[at + 1] - y, this.#seats[at + 2] - z)
      if (away < from || away >= to) continue
      for (let k = 0; k < 4; k++) seat.array[count * 4 + k] = this.#seats[at + k]
      pick.array[count++] = this.#picks[i]
    }
    mesh.count = count
    mesh.visible = count > 0
    seat.needsUpdate = pick.needsUpdate = true
  }

  update(eye: THREE.Vector3) {
    if (this.#eye.distanceToSquared(eye) < STRIDE * STRIDE) return
    this.#eye.copy(eye)
    this.#muster()
  }

  #muster() {
    this.#enlist(this.#near, 0, CLOSE)
    this.#enlist(this.#far, CLOSE, FAR + STRIDE)
    this.#enlist(this.#beams, 0, 90)
  }

  #glyph() {
    const material: any = new THREE.MeshStandardNodeMaterial({ roughness: 0.5, metalness: 0 })
    material.name = 'spark'
    const seat: any = attribute('sparkSeat', 'vec4')
    const pick: any = attribute('sparkPick', 'float')
    const facing = varyingProperty('vec3', 'sparkFacing') as any
    const flare = varyingProperty('float', 'sparkFlare') as any
    const stand = (time: any, keep: boolean) => {
      const age = time.sub(pick).toVar()
      const beat = fract(time.div(ROUND).add(seat.w)).toVar()
      const wind = clamp(beat.div(0.13), 0, 1).mul(Math.PI).sin().mul(-0.42)
      const k = clamp(beat.sub(0.12).div(0.62), 0, 1).toVar()
      const whirl = exp(k.mul(-6)).mul(cos(k.mul(9))).oneMinus().mul(TAU).mul(step(0.12, beat))
      const away = cameraPosition.sub(seat.xyz).toVar()
      const spin = atan(away.x, away.z).add(wind).add(whirl).add(smoothstep(0, 0.5, age).mul(13)).toVar()
      const leap = abs(sin(time.mul(2.5).add(seat.w.mul(19)))).toVar()
      const flat = max(float(1).sub(leap.div(0.3)), 0).pow2().toVar()
      const taken = step(0, age).toVar()
      const swell = mix(float(1), smoothstep(0, 0.17, age).mul(0.7).add(1).mul(smoothstep(0.17, 0.46, age).oneMinus()), taken).mul(smoothstep(FAR, FAR * 0.8, length(away)))
      const crouch = smoothstep(0, 0.05, age).mul(smoothstep(0.12, 0.05, age)).mul(0.4).mul(taken)
      const wide = swell.mul(flat.mul(0.12).add(1).add(crouch))
      const tall = swell.mul(flat.mul(-0.2).add(1).sub(crouch))
      const c = cos(spin).toVar()
      const s = sin(spin).toVar()
      const turn = (v: any) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)))
      if (keep) {
        facing.assign(turn(normalLocal))
        flare.assign(smoothstep(0, 0.1, age).mul(smoothstep(0.5, 0.2, age)).mul(taken))
      }
      return turn(positionGeometry.mul(vec3(wide, tall, wide))).add(seat.xyz).add(vec3(0, leap.mul(0.3).add(smoothstep(0.02, 0.5, age).mul(1.5).mul(taken)), 0))
    }
    material.positionNode = moving(() => stand(now, true), () => stand(past, false))
    material.colorNode = tint(GOLD)
    material.emissiveNode = (Fn as any)(() => {
      const view = normalize(cameraPosition.sub(positionWorld))
      const rim = max(float(1).sub(max(dot(normalize(facing), view), 0)), 0).pow(2.5)
      return mix(tint('#ff9d0a').mul(mix(float(0.18), float(0.42), uNight)), vec3(1), clamp(rim.mul(0.7).add(flare), 0, 1))
    })()
    return material
  }

  #beam() {
    const material: any = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })
    material.name = 'spark beam'
    const seat: any = attribute('sparkSeat', 'vec4')
    const near = varyingProperty('float', 'beamNear') as any
    const seed = varyingProperty('float', 'beamSeed') as any
    const stand = (time: any, keep: boolean) => {
      const gone = smoothstep(0, 0.3, time.sub(attribute('sparkPick', 'float') as any))
      const away = cameraPosition.sub(seat.xyz)
      const reach = length(away.xz)
      const side = normalize(vec3(away.z, 0, away.x.negate()))
      const shape = positionGeometry
      const slim = shape.y.mul(-0.55).add(1).mul(sin(time.mul(3).add(seat.w.mul(12)).sub(shape.y.mul(5))).mul(0.08).add(1)).mul(gone.oneMinus())
      if (keep) {
        near.assign(smoothstep(86, 60, reach).mul(smoothstep(6, 14, reach)))
        seed.assign(seat.w)
      }
      return seat.xyz.add(side.mul(shape.x.mul(slim).mul(1.05))).add(vec3(0, shape.y.mul(6.4).sub(0.95), 0))
    }
    material.positionNode = moving(() => stand(now, true), () => stand(past, false))
    const shade = (Fn as any)(() => {
      const at = uv().toVar()
      const across = abs(at.x.sub(0.5)).mul(2).toVar()
      const wide = max(fwidth(across), 0.01)
      const body = smoothstep(float(0.92), float(0.92).sub(wide), across)
      const rise = fract(at.y.mul(2.2).sub(now.mul(0.5)).add(seed)).toVar()
      const band = step(0.55, rise)
      const core = smoothstep(float(0.5), float(0.5).sub(wide), across) as any
      const fade = (smoothstep(1, 0.25, at.y) as any).mul(smoothstep(0, 0.05, at.y))
      return (vec4 as any)(mix(tint('#ffd45c'), vec3(1), core.mul(0.6)), body.mul(fade).mul(band.mul(0.16).add(0.2)).mul(core.mul(0.6).add(0.7)).mul(near))
    })().toVar()
    material.colorNode = shade.rgb
    material.opacityNode = shade.a
    return material
  }

  reach(x: number, y: number, z: number): SparkSpot | null {
    for (const spot of this.spots) {
      const dx = spot.x - x
      const dz = spot.z - z
      if (dx * dx + dz * dz < REACH * REACH && Math.abs(spot.y + 0.8 - y) < 2.6 && !this.taken.has(spot.id)) return spot
    }
    return null
  }

  take(spot: SparkSpot) {
    this.taken.add(spot.id)
    const index = this.spots.indexOf(spot)
    this.#picks[index] = now.value
    this.#muster()
  }

  forget() {
    this.taken.clear()
    this.#picks.fill(NEVER)
    this.#muster()
  }
}
