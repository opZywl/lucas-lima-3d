import { BufferAttribute, BufferGeometry, Mesh, MeshBasicNodeMaterial, Vector4 } from 'three/webgpu'
import * as tsl from 'three/tsl'
import { shared, sharedArray } from '../../core/uniforms.ts'
import { THIN, tint } from '../draw/tones.ts'
import type { Pane } from './pane.ts'

const { Fn, If, abs, atan, attribute, cos, exp, float, fract, int, length, max, min, mix, sin, smoothstep, vec2, vec3, vec4 } = tsl as any

const RINGS = 6
const SPLATS = 2
const PROUD = { big: 0.05, small: 0.075 }
const GONE = -1e3
const TONES: Record<string, string> = { natal: '#9fe8ff', serra: '#ffb46a', praia: '#7fffd0', lucas: '#b48cff', fat: '#ff9a9a', thin: '#8fb4ff', flip: '#ffd98a', crack: '#c79bff' }
const PULSE = 1.15

export const toneOf = (pane: Pane) => TONES[pane.biome ?? pane.quirk!]

export class Glass {
  readonly mesh: Mesh
  #panes: readonly Pane[]
  #now = shared(0)
  #rings = Array.from({ length: RINGS }, () => new Vector4(0, 0, GONE, -1))
  #forces = Array.from({ length: RINGS }, () => new Vector4())
  #splats = Array.from({ length: SPLATS }, () => new Vector4(0, 0, GONE, -1))
  #moods: Vector4[]
  #ring = 0
  #splat = 0
  #beat = 0

  constructor(panes: readonly Pane[]) {
    this.#panes = panes
    this.#moods = panes.map(() => new Vector4())
    const place: number[] = []
    const face: number[] = []
    const size: number[] = []
    const dye: number[] = []
    const index: number[] = []
    panes.forEach((pane, i) => {
      const { at, wide, tall, deep, nx, nz } = pane
      const proud = deep > 0 ? PROUD.big : PROUD.small
      const tone = tint(toneOf(pane))
      const first = place.length / 3
      for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
        const x = (u * wide) / 2
        place.push(at[0] - nz * x + nx * proud, at[1] + v * tall, at[2] + nx * x + nz * proud)
        face.push(-x, v * tall, i)
        size.push(wide / 2, tall)
        dye.push(...tone)
      }
      index.push(first, first + 2, first + 1, first, first + 3, first + 2)
    })
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(place), 3))
    geometry.setAttribute('face', new BufferAttribute(new Float32Array(face), 3))
    geometry.setAttribute('size', new BufferAttribute(new Float32Array(size), 2))
    geometry.setAttribute('dye', new BufferAttribute(new Float32Array(dye), 3))
    geometry.setIndex(index)
    geometry.computeBoundingSphere()
    this.mesh = new Mesh(geometry, this.#material(panes.findIndex(({ quirk }) => quirk === 'crack')))
    this.mesh.name = 'mirror glass'
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = 3
  }

  ripple(index: number, u: number, v: number, force: number) {
    this.#rings[this.#ring].set(u, v, this.#now.value, index)
    this.#forces[this.#ring].x = force
    this.#ring = (this.#ring + 1) % RINGS
  }

  splash(index: number, u: number, v: number) {
    this.#splats[this.#splat].set(u, v, this.#now.value, index)
    this.#splat = (this.#splat + 1) % SPLATS
    this.ripple(index, u, v, 0.7)
  }

  charge(index: number, wanted: number, dt: number) {
    const mood = this.#moods[index]
    mood.x += (wanted - mood.x) * Math.min(1, dt * 4)
  }

  greet(index: number, x: number, y: number, z: number, dt: number, near: number) {
    this.#beat -= dt * (0.6 + near)
    if (this.#beat > 0) return
    this.#beat = PULSE
    const pane = this.#panes[index]
    const u = pane.aside(x, z)
    if (Math.abs(u) < pane.wide / 2) this.ripple(index, u, y - pane.at[1], 0.25 + 0.4 * near)
  }

  update(dt: number) {
    this.#now.value += dt
  }

  #material(cracked: number) {
    const material: any = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
    const [rings, forces, splats, moods] = [this.#rings, this.#forces, this.#splats, this.#moods].map((list) => sharedArray(list)) as any[]
    const now = this.#now as any
    const face = attribute('face', 'vec3')
    const size = attribute('size', 'vec2')
    const tone = attribute('dye', 'vec3')
    const which = face.z
    const on = (id: any) => id.sub(which).abs().lessThan(0.5)
    material.outputNode = Fn(() => {
      const p = face.xy.toVar()
      const edge = min(size.x.sub(abs(p.x)), min(p.y, size.y.sub(p.y))).max(0).toVar()
      const wave = float(0).toVar()
      const push = vec2(0).toVar()
      for (let i = 0; i < RINGS; i++) {
        const ring = rings.element(int(i)).toVar()
        const age = now.sub(ring.z).toVar()
        If(on(ring.w).and(age.lessThan(2.4)), () => {
          const way = p.sub(ring.xy).toVar()
          const far = length(way).max(0.02).toVar()
          const front = age.mul(4.2).add(0.12)
          const force = forces.element(int(i)).x.mul(exp(age.mul(-1.9)))
          const band = exp(far.sub(front).mul(3.4).pow2().negate()).toVar()
          const after = exp(far.sub(front.mul(0.55)).mul(3.8).pow2().negate()).mul(0.6)
          wave.addAssign(band.add(after).mul(force))
          push.addAssign(way.div(far).mul(band.sub(after)).mul(force))
        })
      }
      const q = p.add(push.mul(0.7)).toVar()
      const t = now
      const a = sin(q.x.mul(1.9).add(sin(q.y.mul(1.25).add(t.mul(0.7))).mul(1.1)).add(t.mul(0.5)).add(which.mul(1.7)))
      const b = sin(q.y.mul(1.55).sub(sin(q.x.mul(1.15).sub(t.mul(0.5))).mul(1.3)).sub(t.mul(0.4)))
      const caustic = a.add(b).mul(0.5).abs().oneMinus().max(0).pow(9).mul(0.16)
      const slant = q.x.mul(0.55).add(q.y.mul(0.83)).toVar()
      const sweep = fract(t.mul(0.09).add(which.mul(0.21))).mul(26).sub(8).toVar()
      const glint = smoothstep(0.62, 0.5, abs(slant.sub(sweep))).add(smoothstep(0.17, 0.09, abs(slant.sub(sweep).sub(1.05)))).mul(0.13)
      const mood = moods.element(int(which.add(0.5))).x
      const rim = exp(edge.mul(-6.5)).mul(0.55).add(smoothstep(0.07, 0.02, edge).mul(0.7)).mul(mood.mul(1.3).add(0.75))
      const light = tone.mul(rim.add(caustic).add(wave.mul(1.5))).add(vec3(1).mul(glint.add(wave.pow2().mul(0.8)))).toVar()
      if (cracked >= 0)
        If(on(float(cracked)), () => {
          const way = p.sub(vec2(0.13, 1.24)).toVar()
          const far = length(way).max(0.02).toVar()
          const turn = atan(way.y, way.x).add(sin(far.mul(7.5)).mul(0.13)).mul(7 / (Math.PI * 2)).toVar()
          const ray = abs(fract(turn).sub(0.5)).mul(far).mul((Math.PI * 2) / 7)
          const web = abs(fract(far.mul(2.6).add(cos(turn.mul(6.28)).mul(0.12))).sub(0.5)).div(2.6)
          const crack = max(smoothstep(0.013, 0.004, ray), smoothstep(0.009, 0.003, web).mul(smoothstep(0.95, 0.5, far)))
          light.addAssign(crack.mul(vec3(0.9, 0.86, 1)))
        })
      const snow = float(0).toVar()
      for (let i = 0; i < SPLATS; i++) {
        const splat = splats.element(int(i)).toVar()
        const age = now.sub(splat.z).toVar()
        If(on(splat.w).and(age.lessThan(5)), () => {
          const way = p.sub(splat.xy).add(vec2(0, age.sub(0.5).max(0).mul(0.16))).toVar()
          const turn = atan(way.y, way.x)
          const lobes = sin(turn.mul(5)).mul(0.16).add(sin(turn.mul(9).add(2)).mul(0.1)).add(1)
          const wide = smoothstep(0, 0.09, age).mul(0.46).mul(smoothstep(5, 2.6, age))
          snow.assign(max(snow, smoothstep(0.03, -0.02, length(way.mul(vec2(1, 0.88))).sub(wide.mul(lobes)))))
        })
      }
      const cover = max(snow.mul(0.96), THIN).toVar()
      return vec4(mix(light, vec3(0.95, 0.98, 1.05), snow).div(cover), cover)
    })()
    return material
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as MeshBasicNodeMaterial).dispose()
  }
}
