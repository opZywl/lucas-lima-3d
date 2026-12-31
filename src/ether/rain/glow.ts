import * as THREE from 'three/webgpu'
import * as tsl from 'three/tsl'
import { shared, uTime } from '../../core/uniforms.ts'
import { airy, tint } from '../dials.ts'

const { Fn, If, abs, attribute, cameraPosition, cross, exp, float, length, max, mix, normalize, sin, smoothstep, step, varyingProperty, vec3, vec4 } = tsl as any

export const TRAIL = 1

const HALO = 0
const THREAD = 1
const POOL = 2
const LINK = 3
const KINDS = [HALO, THREAD, POOL, LINK]
const PARTS = ['seat', 'look', 'link'] as const

const quads = () => {
  const corners = KINDS.flatMap((kind) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([x, y]) => [x, y, kind]))
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(corners), 3))
  geometry.setIndex(KINDS.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((k) => k + i * 4)))
  return geometry
}

export class Glow {
  readonly mesh: THREE.Mesh
  readonly lively = shared(1) as any
  #data: Float32Array[]
  #parts: THREE.InstancedBufferAttribute[]

  constructor(room: number) {
    const geometry = quads()
    this.#data = PARTS.map(() => new Float32Array(room * 4))
    this.#parts = this.#data.map((data, i) => {
      const part = new THREE.InstancedBufferAttribute(data, 4)
      part.setUsage(THREE.DynamicDrawUsage)
      geometry.setAttribute(PARTS[i], part)
      return part
    })
    geometry.instanceCount = room
    this.mesh = new THREE.Mesh(geometry, this.#light())
    this.mesh.name = 'ether rain glow'
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = 5
  }

  #light() {
    const { material, lit } = airy('ether rain', false)
    const corner = attribute('position', 'vec3') as any
    const seen = varyingProperty('vec4', 'v_rain') as any
    material.positionNode = Fn(() => {
      const seat = attribute('seat', 'vec4').toVar()
      const look = attribute('look', 'vec4').toVar()
      const link = attribute('link', 'vec4').toVar()
      const kind = corner.z
      const eye = cameraPosition as any
      const at = seat.xyz.toVar()
      const away = at.sub(eye).toVar()
      const far = length(away).toVar()
      const way = away.div(far.max(0.01)).toVar()
      const right = normalize(cross(way, vec3(0, 1, 0))).toVar()
      const p = at.toVar()
      seen.assign(vec4(kind, 0, look.w, 0))
      If(kind.lessThan(HALO + 0.5), () => {
        const breath = sin(uTime.mul(2.3).add(look.z)).mul(0.1).mul(this.lively).add(1)
        const reach = max(float(2.3), far.mul(0.034)).mul(seat.w).mul(breath)
        p.addAssign(right.mul(corner.x.mul(reach)).add(cross(right, way).mul(corner.y.mul(reach))).sub(way.mul(0.5)))
        seen.y.assign(seat.w.min(1))
      })
        .ElseIf(kind.lessThan(THREAD + 0.5), () => {
          const top = at.y.sub(seat.w.mul(0.5))
          const long = top.sub(look.x).max(0).toVar()
          const wide = max(float(0.06), far.mul(0.002)).mul(step(0.02, look.y))
          p.assign(vec3(at.x, look.x.add(long.mul(corner.y.mul(0.5).add(0.5))), at.z).add(right.mul(corner.x.mul(wide))))
          seen.y.assign(look.y.mul(smoothstep(0.5, 3.5, long)))
        })
        .ElseIf(kind.lessThan(POOL + 0.5), () => {
          const wide = step(0.02, look.y).mul(1.9)
          p.assign(vec3(at.x, look.x.add(0.3), at.z).add(right.mul(corner.x.mul(wide))).add(vec3(0, corner.y.mul(wide).mul(0.3), 0)).sub(way.mul(0.4)))
          seen.y.assign(look.y)
        })
        .Else(() => {
          const trail = step(TRAIL + 0.001, link.w).toVar()
          const on = link.w.sub(trail.mul(TRAIL)).toVar()
          const run = corner.x.mul(0.5).add(0.5).toVar()
          const along = link.xyz.sub(at).toVar()
          const mid = at.add(along.mul(mix(run.mul(0.76).add(0.12), run, trail))).toVar()
          const side = normalize(cross(along.add(vec3(0.0001, 0, 0)), mid.sub(eye)))
          const wide = mix(max(float(0.085), far.mul(0.0032)), max(float(0.3), far.mul(0.0085)).mul(run.mul(-0.62).add(1)), trail)
          p.assign(mid.add(side.mul(corner.y.mul(wide).mul(step(0.02, on)))))
          seen.y.assign(on)
          seen.w.assign(trail)
        })
      return p
    })() as any
    material.colorNode = Fn(() => {
      const at = corner.xy
      const kind = seen.x
      const tone = vec3(0).toVar()
      const gold = tint('#ffe3a0')
      const ice = tint('#a9dcff')
      const hue = mix(gold, ice, seen.z).toVar()
      const r = length(at).toVar()
      If(kind.lessThan(HALO + 0.5), () => {
        const ax = abs(at.x).toVar()
        const ay = abs(at.y).toVar()
        const ray = exp(ax.mul(-24)).mul(ay.oneMinus().max(0).pow(2.2)).add(exp(ay.mul(-24)).mul(ax.oneMinus().max(0).pow(2.2)).mul(0.8))
        const soft = exp(r.mul(r).mul(-9)).mul(0.62).add(exp(r.mul(r).mul(-60)).mul(1.2))
        tone.assign(hue.mul(soft.add(ray.mul(0.9))).mul(smoothstep(1, 0.75, r)))
      })
        .ElseIf(kind.lessThan(THREAD + 0.5), () => {
          const across = exp(at.x.mul(at.x).mul(-4.5))
          const climb = at.y.mul(0.5).add(0.5)
          tone.assign(hue.mul(across).mul(climb.mul(0.55).add(0.2)))
        })
        .ElseIf(kind.lessThan(POOL + 0.5), () => {
          const ring = r.sub(0.72).mul(9)
          tone.assign(hue.mul(exp(r.mul(r).mul(-5)).mul(0.6).add(exp(ring.mul(ring).negate()).mul(0.55))).mul(smoothstep(1, 0.8, r)))
        })
        .Else(() => {
          const across = at.y.mul(at.y).toVar()
          const line = exp(across.mul(-7)).mul(smoothstep(1, 0.86, abs(at.x))).mul(0.85)
          const left = at.x.mul(-0.5).add(0.5).toVar()
          const tail = exp(across.mul(-5)).mul(left.mul(left)).mul(0.62).add(exp(across.mul(-60)).mul(left).mul(0.5))
          tone.assign(mix(hue, vec3(1, 1, 1), 0.35).mul(mix(line, tail, seen.w)))
        })
      return lit(tone.mul(seen.y).toVar())
    })() as any
    return material
  }

  set(i: number, x: number, y: number, z: number, size: number, floor: number, shade: number, phase: number, cool: number) {
    const [seat, look] = this.#data
    const k = i * 4
    seat[k] = x
    seat[k + 1] = y
    seat[k + 2] = z
    seat[k + 3] = size
    look[k] = floor
    look[k + 1] = shade
    look[k + 2] = phase
    look[k + 3] = cool
  }

  join(i: number, x: number, y: number, z: number, on: number) {
    const link = this.#data[2]
    const k = i * 4
    link[k] = x
    link[k + 1] = y
    link[k + 2] = z
    link[k + 3] = on
  }

  hide(i: number) {
    this.#data[0][i * 4 + 3] = 0
    this.#data[1][i * 4 + 1] = 0
    this.#data[2][i * 4 + 3] = 0
  }

  flush() {
    for (const part of this.#parts) part.needsUpdate = true
  }
}
