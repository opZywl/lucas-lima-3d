import * as THREE from 'three/webgpu'
import * as tsl from 'three/tsl'
import { shared, uTime } from '../../core/uniforms.ts'
import { airy, tint } from '../dials.ts'
import { fixed } from '../flesh.ts'
import { inked } from './runes.ts'

const { Fn, abs, atan, attribute, cameraPosition, cos, exp, floor, fract, length, log2, max, mix, positionWorld, sin, smoothstep, step, vec2 } = tsl as any

const REACH = 4.7
const RIM = [4.25, 3.2] as const
const SIGNS = 14
const POINTS = 8
const CHORD = RIM[1] * Math.cos((Math.PI * 3) / POINTS)
const ABOVE = 0.07

export class Circle {
  readonly mesh: THREE.Mesh
  readonly dial = shared(new THREE.Vector3(0, 0, 1)) as any

  constructor(signs: THREE.Texture, home: THREE.Object3D) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0, 1].map((v) => v * REACH)), 3))
    geometry.setIndex([0, 1, 2, 2, 1, 3])
    this.mesh = fixed(new THREE.Mesh(geometry, this.#light(signs)), 'griffin circle', home)
    this.mesh.renderOrder = 2
  }

  #light(signs: THREE.Texture) {
    const { dial } = this
    const { material, lit } = airy('griffin circle', false)
    material.colorNode = Fn(() => {
      const at = (attribute('position', 'vec3') as any).xz.toVar()
      const far = length((positionWorld as any).sub(cameraPosition)).toVar()
      const r = length(at).toVar()
      const turn = atan(at.y, at.x).div(6.28319).add(0.5).toVar()
      const slow = uTime.mul(0.016).mul(dial.z)
      const thin = max(0.032, far.mul(0.0012)).toVar()
      const line = (d: any) => exp(d.div(thin).pow2().negate()).add(exp(abs(d).mul(-6.5)).mul(0.17))
      const drawn = smoothstep(-0.01, 0.012, dial.x.mul(1.03).sub(turn)).toVar()
      const written = inked(signs, log2(far.div(13)).max(0).toVar(), smoothstep(4, 60, far).mul(0.14).add(0.035).toVar())
      const q = fract(turn.add(slow)).mul(SIGNS).toVar()
      const id = floor(q).toVar()
      const uv = vec2(fract(q).sub(0.5).mul((6.28319 * 3.72) / SIGNS), r.sub(3.72)).toVar()
      const sign = floor(fract(sin(id.mul(12.9898)).mul(43758.5453)).mul(15.99))
      const glyph = written(sign, uv.div(0.74).add(0.5)).mul(step(abs(uv.x), 0.36)).mul(step(abs(uv.y), 0.36))
      const rims = line(r.sub(RIM[0])).add(line(r.sub(RIM[1])).mul(0.8)).add(glyph.mul(1.15)).mul(drawn)
      const star = [...Array(POINTS)].reduce((sum: any, _, k) => {
        const lean = slow.mul(-9).add((k * Math.PI * 2) / POINTS)
        return sum.add(line(at.x.mul(cos(lean)).add(at.y.mul(sin(lean))).sub(CHORD)))
      }, line(r.sub(CHORD * 1.01)).mul(0.9))
      const inner = star.mul(smoothstep(RIM[1] + 0.05, RIM[1] - 0.12, r)).mul(smoothstep(0.25, 1, dial.x)).mul(0.72)
      const pool = exp(r.mul(r).mul(-0.16)).mul(0.16).mul(dial.x)
      const breath = sin(uTime.mul(2.1)).mul(0.1).mul(dial.z).add(0.95)
      const tone = tint('#ffd36a', 1.3).mul(rims).add(mix(tint('#c3a6ff', 1.05), tint('#ffe2a0', 1.2), smoothstep(0.5, 3.2, r)).mul(inner.add(pool)))
      return lit(tone.mul(breath).mul(dial.y).mul(smoothstep(REACH, REACH - 0.3, r)).toVar())
    })() as any
    return material
  }

  show(x: number, y: number, z: number, charge: number, glow: number, lively: number) {
    const { mesh } = this
    mesh.visible = glow > 0.004
    if (!mesh.visible) return
    this.dial.value.set(charge, glow, lively)
    if (mesh.position.x === x && mesh.position.z === z && mesh.position.y === y + ABOVE) return
    mesh.position.set(x, y + ABOVE, z)
    mesh.updateMatrix()
  }
}
