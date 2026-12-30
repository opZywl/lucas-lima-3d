import { Mesh } from 'three/webgpu'
import lair from '../../shared/lair.json' with { type: 'json' }
import type { Texts } from '../content/texts/texts.ts'
import { rest } from '../core/rest.ts'
import { MIDDLE, TURN, inward } from './plan.ts'

type Line = { text: string; at: [number, number, number]; size: number; width: number; color: string; glow: number }

const PLANK = { size: 0.5, width: 3.4, color: '#fff1cf', glow: 0.55 }
const LIT = { size: 0.46, width: 2.5, color: '#f2fff8', glow: 0.8 }
const BOARDS: { name: string; seat: typeof lair.sign; sight: number; lines: Line[] }[] = [
  {
    name: 'skull peak letters',
    seat: lair.sign,
    sight: 150,
    lines: [
      { text: 'GOING UP.||SUBA POR', at: [0, 3.07, -0.105], ...PLANK },
      { text: 'AT YOUR||SUA CONTA', at: [0, 2.42, -0.105], ...PLANK },
      { text: 'OWN RISK.||E RISCO.', at: [0, 1.78, -0.105], ...PLANK }
    ]
  },
  {
    name: 'way out letters',
    seat: lair.exit,
    sight: 70,
    lines: [
      { text: 'EMERGENCY||SAÍDA DE', at: [0.62, 2.43, -0.135], ...LIT },
      { text: 'EXIT.||EMERGÊNCIA.', at: [0.62, 1.86, -0.135], ...LIT }
    ]
  }
]

export class Boards {
  readonly meshes: Mesh[] = []

  static async create(texts: Texts) {
    const boards = new Boards()
    for (const { name, seat, lines } of BOARDS) {
      const signs = texts.signs(lines)
      await texts.prepare(signs, rest)
      const { geometry, material, follow } = texts.letter(signs, null)
      const mesh = new Mesh(geometry, material)
      const [u, v] = inward(seat.at[0], seat.at[2])
      mesh.name = name
      mesh.renderOrder = 3
      mesh.matrixAutoUpdate = false
      mesh.position.set(u, seat.at[1] - MIDDLE, v)
      mesh.rotation.set(0, seat.yaw - TURN, seat.roll, 'YXZ')
      mesh.updateMatrix()
      follow((next) => {
        const old = mesh.geometry
        mesh.geometry = next
        old.dispose()
      })
      boards.meshes.push(mesh)
    }
    return boards
  }

  show(x: number, z: number) {
    for (const [i, { seat, sight }] of BOARDS.entries()) this.meshes[i].visible = Math.hypot(x - seat.at[0], z - seat.at[2]) < sight
  }

  dispose() {
    for (const mesh of this.meshes) mesh.geometry.dispose()
  }
}
