import { AdditiveBlending, BufferAttribute, BufferGeometry, DataTexture, DoubleSide, FloatType, Mesh, MeshBasicNodeMaterial, NearestFilter, RGBAFormat, Sphere, Vector3, Vector4 } from 'three/webgpu'
import * as tsl from 'three/tsl'
import { sharedArray } from '../../core/uniforms.ts'
import { atlas, SIGNS, STEPS, type SignId } from './signs.ts'
import { rainbow, THIN, type Tint } from './tones.ts'

const { Fn, If, attribute, cameraPosition, cos, cross, float, int, ivec2, length, mix, normalize, select, sin, smoothstep, textureLoad, varyingProperty, vec3, vec4 } = tsl as any

const SLOTS = 4
const ROWS = 5
const SPAN = 0.42
const DRAWN = 0.3
const FLOWN = 0.26
const LINGER = 0.55

export interface Stroke {
  sign: SignId
  x: number
  y: number
  z: number
  size: number
  tone: Tint
  rainbow?: boolean
  delay?: number
}

interface Slot {
  live: boolean
  age: number
  born: boolean
  aim: { x: number; y: number; z: number } | null
  dials: Vector4[]
}

export class Ribbon {
  readonly mesh: Mesh
  static readonly HIT = DRAWN + 0.04 + FLOWN
  #slots: Slot[]
  #paths: DataTexture

  constructor() {
    this.#slots = Array.from({ length: SLOTS }, () => ({ live: false, age: 0, born: false, aim: null, dials: Array.from({ length: ROWS }, () => new Vector4()) }))
    const place: number[] = []
    const index: number[] = []
    for (let slot = 0; slot < SLOTS; slot++) {
      const first = place.length / 3
      for (let i = 0; i < STEPS; i++) place.push(i, -1, slot, i, 1, slot)
      for (let i = 0; i < STEPS - 1; i++) {
        const a = first + i * 2
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(place), 3))
    geometry.setIndex(index)
    geometry.boundingSphere = new Sphere(new Vector3(), 1e5)
    this.#paths = new DataTexture(atlas(), STEPS, SIGNS.length, RGBAFormat, FloatType)
    this.#paths.minFilter = this.#paths.magFilter = NearestFilter
    this.#paths.needsUpdate = true
    this.mesh = new Mesh(geometry, this.#material())
    this.mesh.name = 'wand signs'
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = 6
  }

  get busy() {
    return this.#slots.some(({ live }) => live)
  }

  draw({ sign, x, y, z, size, tone, rainbow: many = false, delay = 0 }: Stroke, eye: { x: number; z: number }, aim: { x: number; y: number; z: number } | null) {
    let slot = this.#slots[0]
    for (const one of this.#slots) {
      if (!one.live) {
        slot = one
        break
      }
      if (one.age > slot.age) slot = one
    }
    const [at, frame, , dye, span] = slot.dials
    const dx = eye.x - x
    const dz = eye.z - z
    const long = Math.hypot(dx, dz) || 1
    slot.live = true
    slot.age = -delay
    slot.aim = aim
    at.set(x, y, z, size)
    frame.set(dz / long, -dx / long, SIGNS.indexOf(sign), many ? 1 : 0)
    dye.set(tone[0], tone[1], tone[2], 0)
    span.set(0, 0, 0, 0)
    this.#lead(slot)
  }

  #lead({ aim, dials: [at, , ring] }: Slot) {
    if (aim) ring.set(aim.x, aim.y, aim.z, ring.w)
    else ring.set(at.x, at.y, at.z, ring.w)
  }

  update(dt: number) {
    let any = false
    for (const slot of this.#slots) {
      if (!slot.live) continue
      slot.age += dt
      const { age, dials } = slot
      const [, , ring, dye, span] = dials
      if (age > DRAWN + 0.04 + FLOWN + LINGER) {
        slot.live = false
        dye.w = 0
        continue
      }
      any = true
      this.#lead(slot)
      const drawn = Math.min(1, Math.max(0, age / DRAWN))
      const flown = Math.min(1, Math.max(0, (age - DRAWN - 0.04) / FLOWN))
      const after = Math.max(0, age - DRAWN - 0.04 - FLOWN) / LINGER
      span.set(1 - (1 - drawn) ** 1.6 + 0.001, 0, flown * flown * (3 - 2 * flown), age)
      ring.w = 2.5 + 1.5 * (1 - (1 - after) ** 3)
      dye.w = after > 0 ? (1 - after) ** 1.5 : age < 0 ? 0 : 1
    }
    this.mesh.visible = any
  }

  #material() {
    const uniforms = sharedArray(this.#slots.flatMap(({ dials }) => dials)) as any
    const corner = attribute('position', 'vec3')
    const glow = varyingProperty('vec4', 'v_sign_glow')
    const edge = varyingProperty('float', 'v_sign_edge')
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, fog: false })
    material.name = 'wand signs'
    material.forceSinglePass = true
    material.positionNode = Fn(() => {
      const base = int(corner.z.add(0.5)).mul(ROWS).toVar()
      const read = (n: number) => uniforms.element(base.add(n)).toVar()
      const [at, frame, ring, dye, span] = [0, 1, 2, 3, 4].map(read)
      const s = corner.x.div(STEPS - 1).toVar()
      const spot = vec3(at.xyz).toVar()
      glow.assign(vec4(0))
      edge.assign(corner.y)
      If(dye.w.greaterThan(0.001), () => {
        const mark = textureLoad(this.#paths, ivec2(int(corner.x.add(0.5)), int(frame.z.add(0.5)))).toVar()
        const right = vec3(frame.x, 0, frame.y).toVar()
        const flat = at.xyz.add(right.mul(mark.x.mul(at.w))).add(vec3(0, mark.y.mul(at.w), 0)).toVar()
        const turn = s.mul(Math.PI * 2).add(span.w.mul(2.6)).toVar()
        const round = vec3(cos(turn), 0, sin(turn)).toVar()
        const m = smoothstep(0, 1, span.z.mul(1 + SPAN).sub(s.oneMinus().mul(SPAN)).clamp(0, 1)).toVar()
        const wave = sin(turn.mul(3).add(span.w.mul(9))).mul(0.06)
        spot.assign(mix(flat, ring.xyz.add(round.mul(ring.w)).add(vec3(0, wave, 0)), m).add(vec3(0, sin(m.mul(Math.PI)).mul(0.7), 0)))
        const along = normalize(mix(right.mul(mark.z).add(vec3(0, mark.w, 0)), vec3(round.z.negate(), 0, round.x), m)).toVar()
        const view = normalize(cameraPosition.sub(spot)).toVar()
        const side = normalize(cross(along, view)).toVar()
        const nib = mark.z.mul(0.707).add(mark.w.mul(0.707)).abs().mul(0.6).add(0.5)
        const ends = smoothstep(0, 0.05, span.x.sub(s)).mul(smoothstep(-0.02, 0.05, s)).mul(smoothstep(1.02, 0.95, s))
        const thick = mix(nib.mul(at.w).mul(0.13).mul(ends), float(0.17), m).mul(length(cameraPosition.sub(spot)).div(14).clamp(0.8, 2.6))
        spot.addAssign(side.mul(corner.y.mul(thick)))
        const head = smoothstep(0.16, 0, span.x.sub(s)).mul(m.oneMinus())
        const tone = select(frame.w.greaterThan(0.5), rainbow(s.sub(span.w.mul(0.5))), dye.rgb)
        glow.assign(vec4(tone.mul(head.mul(2.4).add(1.5)), dye.w.mul(ends.mul(m.oneMinus()).add(m))))
      })
      return spot
    })()
    material.colorNode = Fn(() => {
      const away = edge.abs().toVar()
      const core = smoothstep(0.42, 0.05, away)
      const body = smoothstep(1, 0.15, away)
      const tone = glow.rgb.mul(body.mul(0.8)).add(vec3(1.5).mul(core)).mul(glow.w)
      return vec4(tone.div(THIN), THIN)
    })()
    return material
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as { dispose(): void }).dispose()
    this.#paths.dispose()
  }
}
