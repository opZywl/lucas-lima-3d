import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicNodeMaterial, Sphere, Vector3, Vector4 } from 'three/webgpu'
import * as tsl from 'three/tsl'
import { shared, uTime } from '../../core/uniforms.ts'
import type { Bead } from '../../happenings/rules/tracing.ts'
import { THIN, tint } from './tones.ts'

const { Fn, abs, attribute, cos, float, fract, max, mix, select, sin, smoothstep, varyingProperty, vec3, vec4 } = tsl as any

export const ROOM = 96
const VERTS = 5
const STRIPS = [[0, 1], [1, 2], [3, 4]]
const HALF = 0.95
const WALL = 1.5
const OVER = 0.2
const GROW = 0.45
const PALE = tint('#d9c4ff')

export class Glyph {
  readonly mesh: Mesh
  readonly centre = shared(new Vector4())
  readonly basis = shared(new Vector4(1, 0, 0, 1))
  readonly dials = shared(new Vector4(0, 0, 0, 1))
  readonly tone = shared(new Vector3(1, 1, 1))
  readonly #place = new BufferAttribute(new Float32Array(ROOM * VERTS * 3), 3)
  readonly #plan = new BufferAttribute(new Float32Array(ROOM * VERTS * 4), 4)
  readonly #way = new BufferAttribute(new Float32Array(ROOM * VERTS * 3), 3)
  readonly #lit = new BufferAttribute(new Float32Array(ROOM * VERTS).fill(-1), 1)
  #count = 0

  constructor() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', this.#place)
    geometry.setAttribute('plan', this.#plan)
    geometry.setAttribute('way', this.#way)
    geometry.setAttribute('lit', this.#lit)
    geometry.setIndex(new BufferAttribute(new Uint16Array(ROOM * STRIPS.length * 6), 1))
    this.#lit.setUsage(DynamicDrawUsage)
    geometry.boundingSphere = new Sphere(new Vector3(), 1e5)
    this.mesh = new Mesh(geometry, this.#material())
    this.mesh.name = 'lesson'
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = 5
  }

  set reveal(value: number) {
    this.dials.value.x = value
  }

  set stand(value: number) {
    this.dials.value.y = value
  }

  set burst(value: number) {
    this.dials.value.z = value
  }

  set clock(value: number) {
    this.dials.value.w = value
  }

  draw(beads: readonly Bead[], centre: { x: number; y: number; z: number }, yaw: number, [r, g, b]: readonly [number, number, number]) {
    this.centre.value.set(centre.x, centre.y, centre.z, beads.reduce((tall, { up }) => Math.max(tall, up), 0) + 1.4)
    this.basis.value.set(-Math.cos(yaw), Math.sin(yaw), Math.sin(yaw), Math.cos(yaw))
    this.tone.value.set(r, g, b)
    this.dials.value.set(0, 0, 0, 0)
    const [place, plan, way, lit] = [this.#place, this.#plan, this.#way, this.#lit].map(({ array }) => array as Float32Array)
    const index = this.mesh.geometry.index!
    lit.fill(-1)
    this.#count = 0
    beads.forEach((bead, i) => {
      const before = beads[i - 1]?.stroke === bead.stroke ? beads[i - 1] : bead
      const after = beads[i + 1]?.stroke === bead.stroke ? beads[i + 1] : bead
      const long = Math.hypot(after.side - before.side, after.up - before.up) || 1
      const [sx, sy] = [(-(after.up - before.up) / long) * HALF, ((after.side - before.side) / long) * HALF]
      const { x: rx, y: rz, z: ax, w: az } = this.basis.value
      for (let k = 0; k < VERTS; k++) {
        const across = k < 3 ? k - 1 : 0
        const high = k === 4 ? 1 : 0
        const at = i * VERTS + k
        const [u, v] = [bead.side + sx * across, bead.up + sy * across]
        place.set([bead.x + (rx * sx + ax * sy) * across, bead.y + OVER, bead.z + (rz * sx + az * sy) * across], at * 3)
        plan.set([u, v, high, k < 3 ? 0 : 1], at * 4)
        way.set([bead.along, across, i / Math.max(1, beads.length - 1)], at * 3)
      }
      if (after === bead) return
      const [from, to] = [i * VERTS, (i + 1) * VERTS]
      for (const [p, q] of STRIPS) {
        index.array.set([from + p, to + p, to + q, from + p, to + q, from + q], this.#count)
        this.#count += 6
      }
    })
    this.mesh.geometry.setDrawRange(0, this.#count)
    for (const part of [this.#place, this.#plan, this.#way, this.#lit, index]) part.needsUpdate = true
  }

  light(times: ArrayLike<number>, count: number) {
    const lit = this.#lit.array as Float32Array
    for (let i = 0; i < count; i++) for (let k = 0; k < VERTS; k++) lit[i * VERTS + k] = times[i]
    this.#lit.needsUpdate = true
  }

  #material() {
    const { centre, basis, dials, tone } = this
    const place = attribute('position', 'vec3')
    const plan = attribute('plan', 'vec4')
    const way = attribute('way', 'vec3')
    const lit = attribute('lit', 'float')
    const look = varyingProperty('vec4', 'v_glyph_look')
    const mark = varyingProperty('vec3', 'v_glyph_mark')
    const [reveal, stand, burst, now] = [dials.x, dials.y, dials.z, dials.w]
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, fog: false })
    material.name = 'lesson'
    material.forceSinglePass = true
    material.positionNode = Fn(() => {
      const right = vec3(basis.x, 0, basis.y)
      const ahead = vec3(basis.z, 0, basis.w)
      const grown = smoothstep(0, GROW, now.sub(lit)).mul(select(lit.greaterThanEqual(0), 1, 0)).toVar()
      const wall = plan.z.mul(mix(0.12, 1, grown)).mul(WALL).toVar()
      const angle = stand.clamp(0, 1).mul(Math.PI / 2).toVar()
      const [s, c] = [sin(angle).toVar(), cos(angle).toVar()]
      const spin = stand.sub(1).max(0).mul(Math.PI * 2).toVar()
      const [ts, tc] = [sin(spin).toVar(), cos(spin).toVar()]
      const size = burst.mul(0.5).add(1).toVar()
      const [u, v] = [plan.x.mul(size).toVar(), plan.y.mul(size).toVar()]
      const up = v.mul(s).add(s.mul(centre.w)).add(wall.mul(c)).add(burst.mul(3))
      const deep = v.mul(c).sub(wall.mul(s))
      const lifted = centre.xyz.add(right.mul(u.mul(tc).sub(deep.mul(ts)))).add(ahead.mul(u.mul(ts).add(deep.mul(tc)))).add(vec3(0, up, 0))
      look.assign(vec4(way.x, way.y, plan.w, plan.z))
      mark.assign(vec3(grown, way.z, select(lit.greaterThanEqual(0), now.sub(lit), 9)))
      return mix(place.add(vec3(0, wall, 0)), lifted, smoothstep(0, 0.12, stand))
    })()
    material.colorNode = Fn(() => {
      const [along, across, kind, high] = [look.x, look.y, look.z, look.w]
      const [grown, turn, age] = [mark.x, mark.y, mark.z]
      const seen = smoothstep(0.03, 0, turn.sub(reveal)).toVar()
      const flow = fract(along.div(3.2).sub(uTime.mul(0.9))).toVar()
      const dash = smoothstep(0, 0.12, flow).mul(smoothstep(0.62, 0.5, flow)).toVar()
      const away = abs(across).toVar()
      const body = smoothstep(1, 0.72, away)
      const core = smoothstep(0.5, 0.1, away)
      const flash = smoothstep(0.7, 0, age).mul(1.6).toVar()
      const pale = vec3(...PALE).mul(dash.mul(0.95).add(0.16)).mul(body)
      const full = tone.mul(body.mul(1.15)).add(vec3(1).mul(core.mul(0.75))).mul(flash.add(1))
      const floorLight = mix(pale, full, grown)
      const veil = high.oneMinus().max(0).pow(1.7).mul(grown).mul(tone.mul(0.95).add(0.1)).mul(flash.add(0.75))
      const nib = smoothstep(0.05, 0, abs(turn.sub(reveal))).mul(smoothstep(1.02, 0.96, reveal)).mul(3)
      const glow = select(kind.lessThan(0.5), floorLight.add(nib), veil).mul(seen).mul(burst.oneMinus().max(0)).mul(max(float(1), stand.clamp(0, 1).mul(1.5)))
      return vec4(glow.div(THIN), THIN)
    })()
    return material
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as MeshBasicNodeMaterial).dispose()
  }
}
