import * as THREE from 'three/webgpu'
import { Fn, attribute, cameraPosition, cos, dot, float, length, max, mix, normalize, normalLocal, positionGeometry, positionWorld, pow, sin, smoothstep, uv, varying, vec3, vec4 } from 'three/tsl'
import type { Ctx } from '../core/context'
import { uNight, uTime } from '../core/uniforms'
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
const LIFT = 1.15
const HEIGHT = 1.15

export class Sparks {
  readonly group = new THREE.Group()
  readonly spots: SparkSpot[]
  readonly taken = new Set<string>()
  #picks: THREE.InstancedBufferAttribute

  constructor(ctx: Ctx, spots: SparkSpot[], taken: Iterable<string>) {
    this.spots = spots
    this.group.name = 'sparks'
    const known = new Set(spots.map((spot) => spot.id))
    for (const id of taken) if (known.has(id)) this.taken.add(id)
    const seats = new Float32Array(spots.length * 4)
    const picks = new Float32Array(spots.length)
    spots.forEach((spot, i) => {
      seats.set([spot.x, Math.max(spot.y, ctx.ground.height(spot.x, spot.z) - 0.1) + LIFT, spot.z, (i * 0.618) % 1], i * 4)
      picks[i] = this.taken.has(spot.id) ? LONG_AGO : NEVER
    })
    const seat = new THREE.InstancedBufferAttribute(seats, 4)
    this.#picks = new THREE.InstancedBufferAttribute(picks, 1)
    this.#picks.setUsage(THREE.DynamicDrawUsage)
    if (!spots.length) return
    this.#add(glyphGeometry(HEIGHT), this.#glyph(), seat, 'glyphs')
    this.#add(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), this.#beam(), seat, 'beams')
  }

  #add(geometry: THREE.BufferGeometry, material: THREE.Material, seat: THREE.InstancedBufferAttribute, name: string) {
    geometry.setAttribute('sparkSeat', seat)
    geometry.setAttribute('sparkPick', this.#picks)
    const mesh = new THREE.InstancedMesh(geometry, material, this.spots.length)
    const still = new THREE.Matrix4()
    for (let i = 0; i < this.spots.length; i++) mesh.setMatrixAt(i, still)
    mesh.name = name
    mesh.frustumCulled = false
    this.group.add(mesh)
  }

  #glyph() {
    const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.32, metalness: 0 })
    material.name = 'spark'
    const seat: any = attribute('sparkSeat', 'vec4')
    const age: any = uTime.sub(attribute('sparkPick', 'float'))
    const gone = smoothstep(0.05, 0.75, age)
    const spin = uTime.mul(1.35).add(seat.w.mul(6.283)).add(smoothstep(0, 0.75, age).mul(11))
    const size = float(1).add(smoothstep(0, 0.16, age).mul(0.45)).mul(gone.oneMinus())
    const turn = (v: any) => vec3(v.x.mul(cos(spin)).add(v.z.mul(sin(spin))), v.y, v.z.mul(cos(spin)).sub(v.x.mul(sin(spin))))
    const bob = sin(uTime.mul(1.9).add(seat.w.mul(19))).mul(0.11).add(gone.mul(1.7))
    material.positionNode = turn(positionGeometry.mul(size)).add(seat.xyz).add(vec3(0, bob, 0))
    const normal = varying(turn(normalLocal))
    material.colorNode = vec3(0.95)
    material.emissiveNode = (Fn as any)(() => {
      const view = normalize(cameraPosition.sub(positionWorld))
      const rim = pow(float(1).sub(max(dot(normalize(normal), view), 0)), 2)
      const flash = smoothstep(0, 0.1, age).mul(gone.oneMinus())
      return vec3(0.96, 0.98, 1).mul(mix(float(1.1), float(0.55), uNight).add(rim.mul(1.3)).add(flash.mul(4)))
    })()
    return material
  }

  #beam() {
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })
    material.name = 'spark beam'
    const seat: any = attribute('sparkSeat', 'vec4')
    const gone = smoothstep(0, 0.4, uTime.sub(attribute('sparkPick', 'float')))
    const away = cameraPosition.sub(seat.xyz)
    const reach = length(away.xz)
    const side = normalize(vec3(away.z, 0, away.x.negate()))
    const shape = positionGeometry
    material.positionNode = seat.xyz.add(side.mul(shape.x.mul(0.9))).add(vec3(0, shape.y.mul(gone.oneMinus()).mul(7).sub(0.9), 0))
    const near = varying(smoothstep(70, 34, reach).mul(smoothstep(3, 9, reach)))
    material.colorNode = (Fn as any)(() => {
      const at = uv()
      const across = at.x.sub(0.5).mul(2)
      const core = pow(float(1).sub(across.abs()), 3)
      const fade = pow(at.y.oneMinus(), 2.2).mul(smoothstep(0, 0.1, at.y))
      const drift = sin(at.y.mul(22).sub(uTime.mul(1.6)).add(seat.w.mul(12))).mul(0.18).add(0.82)
      return vec4(vec3(0.92, 0.96, 1).mul(core.mul(fade).mul(drift).mul(near).mul(mix(float(0.75), float(0.3), uNight))), 1)
    })()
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
    ;(this.#picks.array as Float32Array)[index] = uTime.value
    this.#picks.needsUpdate = true
  }

  forget() {
    this.taken.clear()
    ;(this.#picks.array as Float32Array).fill(NEVER)
    this.#picks.needsUpdate = true
  }
}
