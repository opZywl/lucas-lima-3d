import * as THREE from 'three/webgpu'
import { Fn, attribute, clamp, exp, float, max, mix, positionLocal, positionWorld, sin, smoothstep, varyingProperty, vec3, vec4 } from 'three/tsl'
import { shared, uTime } from '../core/uniforms.ts'
import type { CarState, Ground } from '../types'

const ROWS = 84
const SPANS = [-1, -0.86, -0.68, -0.42, 0, 0.42, 0.68, 0.86, 1]
const LIFE = 3.8
const EVERY = 0.05
const BOW = 2.35
const FLOATS = 8

interface Kit {
  lace: (xz: any, cover: any) => any
  white: () => any
  rise: (xz: any, level: any) => any
}

export class Wake {
  readonly mesh: THREE.Mesh
  #run = shared(0)
  #rows = new Float32Array(ROWS * FLOATS)
  #data: Float32Array
  #buffer: THREE.InterleavedBuffer
  #count = 0
  #since = 0
  #ground: Ground

  constructor(ground: Ground, kit: Kit) {
    this.#ground = ground
    const across = SPANS.length
    const positions = new Float32Array(ROWS * across * 3)
    const index: number[] = []
    for (let row = 0; row < ROWS; row++) {
      for (let i = 0; i < across; i++) {
        positions[(row * across + i) * 3] = SPANS[i]
        if (row === ROWS - 1 || i === across - 1) continue
        const at = row * across + i
        index.push(at, at + across, at + 1, at + 1, at + across, at + across + 1)
      }
    }
    this.#data = new Float32Array(ROWS * across * FLOATS)
    this.#buffer = new THREE.InterleavedBuffer(this.#data, FLOATS)
    this.#buffer.setUsage(THREE.DynamicDrawUsage)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('trail', new THREE.InterleavedBufferAttribute(this.#buffer, 4, 0))
    geometry.setAttribute('aim', new THREE.InterleavedBufferAttribute(this.#buffer, 4, 4))
    geometry.setIndex(index)
    this.mesh = new THREE.Mesh(geometry, this.#material(kit))
    this.mesh.name = 'wake'
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = -18
    this.mesh.visible = false
  }

  #material({ lace, white, rise }: Kit) {
    const trail = (attribute as any)('trail', 'vec4')
    const aim = (attribute as any)('aim', 'vec4')
    const place = varyingProperty('vec4', 'wakePlace') as any
    const shape = varyingProperty('vec2', 'wakeShape') as any
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })
    material.positionNode = (Fn as any)(() => {
      const age = uTime.sub(trail.w)
      const far = this.#run.sub(aim.w)
      const spread = max(far.add(max(age, 0).mul(0.9)), 0)
      const wide = clamp(spread, 0, 2.6).mul(0.5).add(0.62).add(max(spread.sub(2.6), 0).mul(0.13)).toVar()
      const out = positionLocal.x.mul(wide.add(0.8)).toVar()
      const flat = trail.xy.add(aim.xy.mul(out)).toVar()
      place.assign(vec4(out, wide, age, far))
      shape.assign(aim.zw)
      return vec3(flat.x, trail.z.add(rise(flat, trail.z)).add(0.05), flat.y)
    })()
    const shaded = (Fn as any)(() => {
      const xz = positionWorld.xz
      const out = place.x.abs().toVar()
      const wide = place.y
      const age = clamp(place.z.div(LIFE), 0, 1).toVar()
      const far = place.w
      const power = shape.x
      const run = shape.y
      const curl = sin(run.mul(1.35)).mul(0.13).add(sin(run.mul(0.47).add(1.3)).mul(0.16)).mul(smoothstep(2, 9, far))
      const line = (at: any, thick: any) => smoothstep(thick, thick.mul(0.6), out.sub(at).abs())
      const thick = mix(float(0.46), float(0.2), age).mul(power).max(0.001)
      const left = age.oneMinus().toVar()
      const cover = smoothstep(0, 0.75, left).mul(1.05)
      const arms = line(wide.add(curl), thick)
      const inner = line(wide.mul(0.58).sub(curl.mul(0.8)), thick.mul(0.6)).mul(smoothstep(7, 13, far))
      const wash = smoothstep(age.mul(1.9).add(1.15), 0.15, out).mul(smoothstep(3.7, 5, far)).mul(exp(age.mul(-3.1))).mul(power).mul(1.15)
      const torn = lace(xz, clamp(max(wash, max(arms, inner).mul(cover)), 0, 1))
      const crisp = max(arms, inner).mul(smoothstep(0.1, 0.55, left.sub(torn.oneMinus().mul(0.42))))
      const alpha = clamp(max(crisp, torn.mul(smoothstep(0, 0.12, max(wash, arms)))), 0, 1).mul(smoothstep(0, 0.12, left)).mul(smoothstep(0, 0.3, power))
      return vec4(white(), alpha)
    })()
    material.colorNode = shaded.rgb
    material.opacityNode = shaded.a
    return material
  }

  clear() {
    this.#count = 0
    this.mesh.visible = false
  }

  update(car: CarState, time: number, dt: number) {
    const { position, velocity, forward, speed } = car
    const level = this.#ground.water(position.x, position.z)
    const awake = car.afloat === true && !car.airborne && level > -1e5 && speed > 1.2
    const rows = this.#rows
    this.#since += dt
    if (awake) {
      const way = velocity.x * forward.x + velocity.z * forward.z < 0 ? -1 : 1
      const x = position.x + forward.x * BOW * way
      const z = position.z + forward.z * BOW * way
      const power = Math.min(1, Math.max(0, (speed - 1.2) / 6))
      const gap = this.#count ? Math.hypot(x - rows[0], z - rows[1]) : Infinity
      if (gap > 12 || time - rows[3] > 0.6) this.#cut(x, z, level, time)
      else if (this.#since > EVERY && (this.#count < 2 || Math.hypot(x - rows[FLOATS], z - rows[FLOATS + 1]) > 0.1)) {
        this.#since = 0
        this.#push()
      }
      const flat = Math.hypot(velocity.x, velocity.z) || 1
      this.#run.value += gap > 12 ? 0 : speed * dt
      this.#write(0, x, z, level, time, -velocity.z / flat, velocity.x / flat, power)
    }
    let last = 0
    for (let row = 0; row < this.#count; row++) if (time - rows[row * FLOATS + 3] < LIFE) last = row + 1
    this.#count = last
    this.mesh.visible = last > 1
    if (last > 1) this.#send()
  }

  #push() {
    this.#rows.copyWithin(FLOATS, 0, (ROWS - 1) * FLOATS)
    this.#count = Math.min(ROWS, this.#count + 1)
  }

  #cut(x: number, z: number, level: number, time: number) {
    if (this.#count) {
      this.#push()
      this.#rows[6] = 0
      this.#push()
      this.#write(0, x, z, level, time, 1, 0, 0)
    }
    this.#push()
    this.#since = 0
  }

  #write(row: number, x: number, z: number, level: number, time: number, sx: number, sz: number, power: number) {
    const at = row * FLOATS
    const rows = this.#rows
    rows[at] = x
    rows[at + 1] = z
    rows[at + 2] = level
    rows[at + 3] = time
    rows[at + 4] = sx
    rows[at + 5] = sz
    rows[at + 6] = power
    rows[at + 7] = this.#run.value
  }

  #send() {
    const across = SPANS.length
    const data = this.#data
    for (let row = 0; row < ROWS; row++) {
      const from = Math.min(row, this.#count - 1) * FLOATS
      for (let i = 0; i < across; i++) {
        const to = (row * across + i) * FLOATS
        for (let k = 0; k < FLOATS; k++) data[to + k] = this.#rows[from + k]
      }
    }
    this.#buffer.needsUpdate = true
  }

  dispose() {
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
  }
}
