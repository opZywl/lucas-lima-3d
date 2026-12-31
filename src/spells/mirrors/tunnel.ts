import { Color, Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu'
import * as tsl from 'three/tsl'
import { shared } from '../../core/uniforms.ts'
import type { BiomeId } from '../../types.ts'

const { Fn, atan, exp, float, floor, fract, length, max, mix, positionGeometry, screenSize, screenUV, select, sin, smoothstep, vec2, vec3, vec4 } = tsl as any

const TONES: Record<BiomeId, [string, string, string]> = {
  natal: ['#2f6fd8', '#bdf3ff', '#ff5a6e'],
  praia: ['#12b8c4', '#ffe27a', '#ff8a5c'],
  serra: ['#d8582c', '#ffc861', '#7a3f8f'],
  lucas: ['#6a3fe0', '#f1e8ff', '#ff7eb0'],
  mistico: ['#4a2fb0', '#fff0c8', '#7fffd0']
}
const TOP = 9000

export class Tunnel {
  readonly mesh: Mesh
  #share = shared(0)
  #run = shared(0)
  #tones = [shared(new Color()), shared(new Color()), shared(new Color())]

  constructor() {
    this.mesh = new Mesh(new PlaneGeometry(2, 2), this.#material())
    this.mesh.name = 'mirror tunnel'
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = TOP
  }

  dress(biome: BiomeId) {
    TONES[biome].forEach((tone, i) => this.#tones[i].value.set(tone))
    this.#run.value = 0
  }

  show(share: number, dt: number) {
    this.#share.value = share
    this.#run.value += dt
    this.mesh.visible = share > 0.002
  }

  #material() {
    const material: any = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false })
    const [one, two, three] = this.#tones as any[]
    const run = this.#run as any
    const share = this.#share as any
    material.vertexNode = vec4(positionGeometry.xy, 0.5, 1)
    material.outputNode = Fn(() => {
      const p = screenUV.sub(0.5).mul(vec2(screenSize.x.div(screenSize.y), 1)).mul(2).toVar()
      const far = length(p).max(0.004).toVar()
      const turn = atan(p.y, p.x).toVar()
      const wobble = sin(turn.mul(5).add(run.mul(2.6))).mul(0.05).add(sin(turn.mul(3).sub(run.mul(1.7))).mul(0.05)).add(1)
      const deep = float(0.62).div(far.mul(wobble)).add(run.mul(2.9)).toVar()
      const step = floor(deep)
      const soft = smoothstep(0, 0.09, fract(deep))
      const pick = (n: any) => {
        const k = n.mod(3)
        return select(k.lessThan(0.5), one, select(k.lessThan(1.5), two, three))
      }
      const band = mix(pick(step.add(2)), pick(step), soft).toVar()
      const lane = turn.mul(22 / (Math.PI * 2)).add(run.mul(0.35)).toVar()
      const seed = fract(sin(floor(lane).mul(12.9898)).mul(43758.5453)).toVar()
      const dash = smoothstep(0.5, 0.36, fract(lane).sub(0.5).abs().mul(seed.mul(1.6).add(1.5))).mul(smoothstep(0.62, 0.78, fract(deep.mul(0.36).add(seed.mul(7)))))
      const heart = exp(far.mul(-3.6)).mul(1.5)
      const light = band.mul(smoothstep(0.02, 0.6, far).mul(0.55).add(0.5)).add(vec3(1, 0.97, 0.9).mul(max(dash.mul(0.75), heart)))
      const gate = share.oneMinus().mul(1.75).toVar()
      const cover = smoothstep(gate.sub(0.16), gate.add(0.02), far.mul(wobble)).mul(smoothstep(0, 0.08, share))
      const lip = smoothstep(0.2, 0, far.mul(wobble).sub(gate).abs()).mul(smoothstep(1, 0.9, share))
      return vec4(mix(light, vec3(1.25, 1.2, 1.1), lip.mul(0.8)), max(cover, lip.mul(smoothstep(0, 0.08, share)).mul(0.9)))
    })()
    return material
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as MeshBasicNodeMaterial).dispose()
  }
}
