import { Matrix4 } from 'three/webgpu'
import type { BiomeId } from '../types.ts'
import { TEMPO, type Beat } from './beat.ts'
import { boneOf } from './bones.ts'
import { hinge, type Rig, type Spot } from './rig.ts'
import { Spring, clamp } from './springs.ts'
import type { Sway } from './sway.ts'

const PIVOTS: Record<BiomeId, Spot[]> = {
  lucas: [[0, 2.135, 0.86], [0, 2.1, 0.36], [0, 2.135, 0.86], [0, 2.135, 0.86]],
  natal: [[0, 0.985, -1.86], [-0.3, 2.135, 0.62], [0.33, 2.135, 0.72], [0.3, 2.595, 0.74]],
  praia: [[-0.34, 2.575, 0.42], [0.1, 2.495, 0.5], [0.5, 2.135, 1.02], [0.36, 2.135, 0.2]],
  serra: [[0, 2.135, 0.12], [-0.38, 2.135, 0.86], [0.38, 2.135, 0.92], [0, 2.135, 0.5]],
  mistico: [[0, 2.135, 0.4], [-0.36, 2.135, 0.86], [0.36, 2.135, 0.9], [0.3, 2.135, 0.1]]
}
const LIMP: Record<BiomeId, number[]> = { lucas: [0.35, 0.9, 0, 0], natal: [1.3, 1.15, 0.5, 0.85], praia: [0.55, 0.7, 0.75, 0.4], serra: [0.55, 0.35, 0.9, 0], mistico: [0.5, 0.8, 0.6, 1.1] }
const HORNS: Spot[] = [[-0.62, 2.03, -0.3], [0.62, 2.03, -0.3]]
const LOADS = Array.from({ length: 4 }, (_, i) => boneOf(`load_${i}`))
const BEAT = boneOf('beat')
const HORN = [boneOf('horn_l'), boneOf('horn_r')]
const deep = new Matrix4()

export class Stow {
  #x = PIVOTS.lucas.map((_, i) => new Spring(2.6 + i * 0.35, 0.12))
  #z = PIVOTS.lucas.map((_, i) => new Spring(2.4 + i * 0.4, 0.12))
  #hop = PIVOTS.lucas.map((_, i) => new Spring(3.6 + i * 0.5, 0.16))
  #ears = [new Spring(3.4, 0.1), new Spring(3.1, 0.1)]
  #matrix = new Matrix4()

  step(rig: Rig, now: Beat, roof: Matrix4, id: BiomeId, sizes: number[], sway: Sway) {
    const { dt, push, time, calm } = now
    const matrix = this.#matrix
    const limp = LIMP[id]
    for (let i = 0; i < 4; i++) {
      const x = this.#x[i]
      const z = this.#z[i]
      const hop = this.#hop[i]
      x.speed += clamp(push.z, -3, 3) * 0.62
      z.speed += clamp(push.x, -3, 3) * 0.62
      hop.speed += clamp(push.y, -3, 5) * 0.55
      const loose = limp[i]
      const lean = x.step(0, dt) * loose
      const roll = z.step(0, dt) * loose
      const press = clamp(hop.step(0, dt) * (0.4 + loose * 0.5), -0.24, 0.26)
      const size = Math.max(0, sizes[i])
      const nose = id === 'natal' && i === 0
      const base = nose ? now.body : roof
      hinge(matrix, base, PIVOTS[id][i], clamp(lean, -0.3, 0.3), 0, clamp(roll, -0.3, 0.3), size * (1 + press * 0.5), size * (1 - press))
      if (size < 0.004) rig.hide(LOADS[i])
      else rig.put(LOADS[i], matrix)
      if (id === 'lucas' && i === 0) this.#speakers(rig, now, size)
      if (id === 'lucas' && i === 1) {
        rig.read(LOADS[1], matrix)
        if (size < 0.004) for (let k = 0; k < 4; k++) rig.hide(boneOf(`banner_${k}`))
        else sway.banner(rig, now, matrix, Math.min(1.1, size))
      }
    }
    if (id !== 'natal') return
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1
      const ear = this.#ears[i]
      ear.speed += clamp(push.y, -3, 5) * 0.95 + clamp(push.x, -3, 3) * side * 0.4
      const flop = ear.step(Math.sin(time * 1.3 + i) * 0.02 * calm, dt)
      const size = Math.max(0.0001, sizes[1])
      rig.put(HORN[i], hinge(matrix, roof, HORNS[i], clamp(this.#x[1].value * 0.6, -0.3, 0.3), 0, clamp(-side * flop * 0.8, -0.45, 0.45), size))
    }
  }

  #speakers(rig: Rig, now: Beat, size: number) {
    const beat = (now.time * TEMPO) % 1
    const thump = Math.exp(-beat * 6) * 0.17 * (now.calm < 1 ? 0.2 : 1)
    const matrix = rig.read(LOADS[0], this.#matrix)
    if (size < 0.004) rig.hide(BEAT)
    else rig.put(BEAT, matrix.multiply(deep.makeScale(1, 1, 1 + thump).setPosition(0, 0, -PIVOTS.lucas[0][2] * thump)))
  }

  reset() {
    for (const spring of [...this.#x, ...this.#z, ...this.#hop, ...this.#ears]) spring.reset()
  }
}
