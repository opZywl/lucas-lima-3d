import { Mesh } from 'three/webgpu'
import lair from '../../shared/lair.json' with { type: 'json' }
import type { Texts } from '../content/texts/texts.ts'
import { rest } from '../core/rest.ts'
import { MIDDLE, TURN, inward } from './plan.ts'

const { at, yaw, roll } = lair.sign
const LINES = ['GOING UP.||SUBIDA.', 'AT YOUR||POR SUA', 'OWN RISK.||CONTA.']
const PLANKS = [3.07, 2.42, 1.78]
const SIGHT = 150

export async function lettering(texts: Texts) {
  const signs = texts.signs(LINES.map((text, i) => ({ text, at: [0, PLANKS[i], -0.105], size: 0.5, width: 3.4, color: '#fff1cf', glow: 0.55 })))
  await texts.prepare(signs, rest)
  const { geometry, material, follow } = texts.letter(signs, null)
  const mesh = new Mesh(geometry, material)
  const [u, v] = inward(at[0], at[2])
  mesh.name = 'skull peak letters'
  mesh.renderOrder = 3
  mesh.matrixAutoUpdate = false
  mesh.position.set(u, at[1] - MIDDLE, v)
  mesh.rotation.set(0, yaw - TURN, roll, 'YXZ')
  mesh.updateMatrix()
  follow((next) => {
    const old = mesh.geometry
    mesh.geometry = next
    old.dispose()
  })
  return mesh
}

export const legible = (x: number, z: number) => Math.hypot(x - at[0], z - at[2]) < SIGHT
