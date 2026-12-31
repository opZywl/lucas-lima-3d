import { AdditiveBlending, BufferAttribute, BufferGeometry, DataTexture, DoubleSide, FloatType, Mesh, MeshBasicNodeMaterial, NearestFilter, RGBAFormat, Sphere, Vector3 } from 'three/webgpu'
import * as tsl from 'three/tsl'
import type { WheelState } from '../../types.ts'
import { THIN, type Tint } from './tones.ts'

const { Fn, If, attribute, cameraPosition, float, int, ivec2, max, min, mix, normalize, select, sin, smoothstep, textureLoad, uniform, varyingProperty, vec3, vec4 } = tsl as any

const LONG = 184
const LANES = 2
const ROWS = 4
const LOOK = 2
const MORE = 3
const GAP = 0.5
const QUICK = 0.022
const NEVER = -99

export interface Burn {
  tone: Tint
  flame: number
  wide: number
  life: number
  glitter: number
}

export class Trail {
  readonly mesh: Mesh
  #data = new Float32Array(LONG * ROWS * 4)
  #texture: DataTexture
  #head = 0
  #now = uniform(0)
  #first = uniform(0)
  #laying = false
  #until = 0
  #walked = 0
  #last = new Vector3()

  constructor() {
    this.#clear()
    const place: number[] = []
    const index: number[] = []
    for (let lane = 0; lane < LANES; lane++) {
      for (let part = 0; part < 2; part++) {
        const first = place.length / 3
        for (let i = 0; i < LONG; i++) place.push(i, lane, part * 2, i, lane, part * 2 + 1)
        for (let i = 0; i < LONG - 1; i++) {
          const a = first + i * 2
          index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
        }
      }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(place), 3))
    geometry.setIndex(index)
    geometry.boundingSphere = new Sphere(new Vector3(), 1e5)
    this.#texture = new DataTexture(this.#data, LONG, ROWS, RGBAFormat, FloatType)
    this.#texture.minFilter = this.#texture.magFilter = NearestFilter
    this.#texture.needsUpdate = true
    this.mesh = new Mesh(geometry, this.#material())
    this.mesh.name = 'wand trail'
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = 4
  }

  get live() {
    return this.#now.value < this.#until
  }

  #clear() {
    for (let i = 0; i < LONG * LANES; i++) this.#data[i * 4 + 3] = NEVER
  }

  #write(at: number, wheels: readonly WheelState[], burn: Burn, share: number) {
    const data = this.#data
    for (let lane = 0; lane < LANES; lane++) {
      const { x, y, z } = wheels[wheels.length - LANES + lane].contactPoint
      const o = (lane * LONG + at) * 4
      data[o] = x
      data[o + 1] = y
      data[o + 2] = z
      data[o + 3] = this.#now.value
    }
    const look = (LOOK * LONG + at) * 4
    data[look] = burn.tone[0]
    data[look + 1] = burn.tone[1]
    data[look + 2] = burn.tone[2]
    data[look + 3] = burn.wide * share
    const more = (MORE * LONG + at) * 4
    data[more] = burn.flame * share
    data[more + 1] = burn.life
    data[more + 2] = this.#walked
    data[more + 3] = burn.glitter
    this.#until = Math.max(this.#until, this.#now.value + burn.life)
    this.#texture.needsUpdate = true
  }

  #push() {
    this.#head = (this.#head + 1) % LONG
    this.#first.value = this.#head
  }

  lay(wheels: readonly WheelState[], burn: Burn | null, speed: number) {
    const [left, right] = [wheels[wheels.length - 2], wheels[wheels.length - 1]]
    const touching = burn !== null && (left.contact || right.contact)
    if (!touching) {
      this.#laying = false
      return
    }
    const x = (left.contactPoint.x + right.contactPoint.x) / 2
    const y = (left.contactPoint.y + right.contactPoint.y) / 2
    const z = (left.contactPoint.z + right.contactPoint.z) / 2
    const far = Math.hypot(x - this.#last.x, z - this.#last.z)
    if (!this.#laying || far > 12) {
      this.#laying = true
      this.#fade()
      this.#push()
      this.#write(this.#head, wheels, burn, 0)
      this.#push()
      this.#last.set(x, y, z)
    } else if (far > Math.max(GAP, speed * QUICK)) {
      this.#walked += far
      this.#write(this.#head, wheels, burn, 1)
      this.#push()
      this.#last.set(x, y, z)
    }
    this.#write(this.#head, wheels, burn, 1)
  }

  #fade() {
    const data = this.#data
    data[(LOOK * LONG + this.#head) * 4 + 3] = 0
    data[(MORE * LONG + this.#head) * 4] = 0
    this.#texture.needsUpdate = true
  }

  update(dt: number) {
    this.#now.value += dt
    this.mesh.visible = this.live
    if (this.live || this.#now.value < 600) return
    this.#now.value = this.#until = 0
    this.#clear()
  }

  #material() {
    const corner = attribute('position', 'vec3')
    const dye = varyingProperty('vec4', 'v_trail_dye')
    const spot = varyingProperty('vec4', 'v_trail_spot')
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, fog: false })
    material.name = 'wand trail'
    material.forceSinglePass = true
    const now = this.#now as any
    material.positionNode = Fn(() => {
      const cell = (back: any, row: any) => textureLoad(this.#texture, ivec2(int(this.#first).sub(int(back.add(0.5))).add(LONG).mod(LONG), row))
      const lane = int(corner.y.add(0.5)).toVar()
      const me = cell(corner.x, lane).toVar()
      const look = cell(corner.x, int(LOOK)).toVar()
      const more = cell(corner.x, int(MORE)).toVar()
      const age = now.sub(me.w).toVar()
      const k = age.div(more.y.max(0.1)).clamp(0, 1).toVar()
      const out = vec3(0, -900, 0).toVar()
      dye.assign(vec4(0))
      spot.assign(vec4(0))
      If(me.w.greaterThan(NEVER + 1).and(k.lessThan(0.999)), () => {
        const way = cell(max(corner.x.sub(1), 0), lane).xyz.sub(cell(min(corner.x.add(1), LONG - 1), lane).xyz).toVar()
        const flat = normalize(vec3(way.x, 0, way.z).add(vec3(1e-5, 0, 0))).toVar()
        const fade = smoothstep(1, 0.35, k).toVar()
        const ground = corner.z.lessThan(1.5)
        const side = corner.z.lessThan(0.5).select(float(-1), corner.z.lessThan(1.5).select(float(1), corner.z.lessThan(2.5).select(float(0), float(1)))).toVar()
        out.assign(me.xyz.add(vec3(0, 0.05, 0)))
        out.addAssign(normalize(cameraPosition.sub(me.xyz)).mul(0.14))
        const lick = sin(more.z.mul(2.3).sub(now.mul(13)).add(corner.y.mul(2))).mul(0.3).add(sin(more.z.mul(5.7).add(now.mul(17))).mul(0.2)).add(0.75)
        const high = more.x.mul(lick).mul(smoothstep(0, 0.1, k)).mul(smoothstep(0.62, 0.12, k))
        out.addAssign(ground.select(vec3(flat.z.negate(), 0, flat.x).mul(side.mul(look.w)), vec3(flat.x.mul(-0.35), 1, flat.z.mul(-0.35)).mul(side.mul(high))))
        const fresh = smoothstep(0.2, 0, k)
        dye.assign(vec4(look.rgb.mul(fresh.mul(1.4).add(1)), fade.mul(look.w.min(0.05).mul(20))))
        spot.assign(vec4(side, more.z, select(ground, float(0), float(1)), more.w))
      })
      return out
    })()
    material.colorNode = Fn(() => {
      const flat = smoothstep(1, 0.25, spot.x.abs())
      const heart = smoothstep(0.5, 0, spot.x.abs())
      const wave = sin(spot.y.mul(8.3).add(now.mul(5))).mul(sin(spot.y.mul(3.1).sub(now.mul(3.4)))).toVar()
      const glitter = smoothstep(0.78, 1, wave).mul(spot.w).mul(3)
      const ribbon = dye.rgb.mul(flat.mul(0.55).add(heart.mul(0.65)).mul(wave.mul(0.12).add(0.9)).add(glitter.mul(flat)))
      const tongue = smoothstep(1, 0.05, spot.x.add(sin(spot.y.mul(6.1).sub(now.mul(12))).mul(0.16).mul(spot.x)))
      const flame = mix(dye.rgb, vec3(1), smoothstep(0.35, 0, spot.x).mul(0.45)).mul(tongue).mul(0.95)
      return vec4(mix(ribbon, flame, spot.z).mul(dye.w).div(THIN), THIN)
    })()
    return material
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as { dispose(): void }).dispose()
    this.#texture.dispose()
  }
}
