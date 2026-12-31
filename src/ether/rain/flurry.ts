import * as THREE from 'three/webgpu'
import * as tsl from 'three/tsl'
import { shared, uTime } from '../../core/uniforms.ts'
import type { Tier } from '../../types.ts'
import { seeded } from '../../wings/math.ts'
import { airy, tint } from '../dials.ts'

const { Fn, abs, attribute, cameraPosition, cross, exp, float, length, max, mix, mod, normalize, sin, smoothstep, varyingProperty, vec3, vec4 } = tsl as any

const BOX = [92, 44, 92] as const
const ROOM = 420
const HEAD = 3
const TALL = 13
const SHARE: Record<Tier, number> = { low: 0.34, medium: 0.6, high: 0.85, ultra: 1 }

export class Flurry {
  readonly mesh: THREE.Mesh
  readonly glow = shared(0) as any
  #geometry = new THREE.InstancedBufferGeometry()

  constructor() {
    const geometry = this.#geometry
    const dice = seeded(4127)
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
    geometry.setAttribute('grain', new THREE.InstancedBufferAttribute(Float32Array.from({ length: ROOM * 4 }, dice), 4))
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    geometry.instanceCount = ROOM
    this.mesh = new THREE.Mesh(geometry, this.#light())
    this.mesh.name = 'ether flurry'
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = 4
  }

  #light() {
    const { material, lit } = airy('ether flurry', false)
    const corner = attribute('position', 'vec3') as any
    const seen = varyingProperty('vec2', 'v_flurry') as any
    material.positionNode = Fn(() => {
      const grain = attribute('grain', 'vec4') as any
      const eye = cameraPosition as any
      const box = vec3(...BOX)
      const turn = uTime.mul(grain.w.mul(0.5).add(0.5)).add(grain.x.mul(40))
      const drift = vec3(sin(turn).mul(1.3), uTime.mul(grain.w.mul(0.9).add(1.5)).negate(), sin(turn.mul(0.83).add(1.7)).mul(1.3))
      const rel = mod(grain.xyz.mul(box).add(drift).sub(eye).add(box.mul(0.5)), box).sub(box.mul(0.5)).toVar()
      const far = length(rel).toVar()
      const way = rel.div(far.max(0.01)).toVar()
      const right = normalize(cross(way, vec3(0, 1, 0)))
      const rim = smoothstep(BOX[0] * 0.49, BOX[0] * 0.34, max(abs(rel.x), abs(rel.z))).mul(smoothstep(BOX[1] * 0.49, BOX[1] * 0.36, abs(rel.y)))
      const near = smoothstep(2, 7, far)
      const size = max(grain.y.mul(0.05).add(0.06), far.mul(grain.y.mul(0.0022).add(0.003))).mul(rim).mul(near).mul(smoothstep(0, 0.4, this.glow)).toVar()
      seen.assign(vec4(sin(turn.mul(1.9)).mul(0.22).add(0.78).mul(this.glow), grain.z, 0, 0).xy)
      return eye.add(rel).add(right.mul(corner.x.mul(size).mul(HEAD))).add(vec3(sin(turn).mul(-0.06), 1, 0).mul(corner.y.add(1).mul(0.5).mul(TALL + HEAD).sub(HEAD).mul(size)))
    })() as any
    material.colorNode = Fn(() => {
      const x = corner.x.mul(HEAD).toVar()
      const y = corner.y.add(1).mul(0.5).mul(TALL + HEAD).sub(HEAD).toVar()
      const ax = abs(x).toVar()
      const ay = abs(y).toVar()
      const core = exp(x.mul(x).add(y.mul(y)).mul(-1.5))
      const ray = exp(ax.mul(-4)).mul(ay.div(HEAD).oneMinus().max(0).pow(2)).add(exp(ay.mul(-4)).mul(ax.div(HEAD).oneMinus().max(0).pow(2)))
      const left = y.div(TALL).oneMinus().clamp(0, 1).toVar()
      const tail = exp(x.mul(x).mul(-3.2)).mul(smoothstep(-0.4, 0.6, y)).mul(left.mul(left)).mul(0.42)
      return lit(mix(tint('#ffe7b4'), tint('#9fd6ff'), smoothstep(0.35, 0.65, seen.y)).mul(core.mul(1.3).add(ray.mul(float(0.7))).add(tail)).mul(seen.x).toVar())
    })() as any
    return material
  }

  tune(tier: Tier, calm: boolean) {
    this.#geometry.instanceCount = Math.round(ROOM * SHARE[tier] * (calm ? 0.4 : 1))
  }
}
