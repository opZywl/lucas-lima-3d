import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three/webgpu'
import { DEG, TAU, dice, mix, type Plan } from './plan.ts'

const SUN = [0.507, 0.616, 0.604]
const RIBS = 16
const SWIRL = 46
const EYELET = 9
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1]
]

const dome = (s: number, turn: number) => {
  const a = (s * Math.PI) / 2
  const r = EYELET + (38.2 - EYELET) * Math.cos(a) ** 0.86
  const at = (turn + SWIRL * s ** 1.25) * DEG
  return [Math.cos(at) * r, 35.4 + 18.2 * Math.sin(a) ** 1.05, Math.sin(at) * r]
}

export interface Air {
  geometry: BufferGeometry
  outside: [number, number]
  inside: [number, number]
}

export function createAir(plan: Pick<Plan, 'pools' | 'geysers'>, share: number): Air {
  const seat: number[] = []
  const corner: number[] = []
  const quirk: number[] = []
  let count = 0
  const card = (x: number, y: number, z: number, kind: number, size: number, a: number, b: number, c: number, seed: number) => {
    for (const [u, v] of CORNERS) {
      seat.push(x, y, z)
      corner.push(u, v, kind, size)
      quirk.push(a, b, c, seed)
    }
    count++
  }
  const random = dice(9173)
  const fogs = Math.round(30 * Math.max(0.7, share))
  for (let i = 0; i < fogs; i++) {
    const a = ((i + random() * 0.5) / fogs) * TAU
    const r = 66 + (i % 3) * 11 + random() * 7
    const tall = 3.6 + random() * 4.2
    card(Math.cos(a) * r, tall * 0.62, Math.sin(a) * r, 3, 26 + random() * 16, 0, tall, 0, random())
  }
  for (let i = 0; i < 8; i++) card(0, 0, 0, 4, 1, i % 2 ? 2.7 : -2.7, 0, 0, Math.floor(i / 2) / 4)
  for (let i = 0; i < Math.round(52 * share); i++) card(0, 0, 0, 5, 0.12 + random() * 0.16, (random() * 2 - 1) * 6.4, -3.4 - random() * 3, -random() * 26 + 2, random())
  const outside: [number, number] = [0, count * 6]
  for (let i = 0; i < RIBS + 1; i++) {
    const last = i === RIBS
    const from = last ? [0, 53, 0] : dome(0.3, (360 / RIBS) * (i + 0.5) + 5)
    const facing = (from[0] * SUN[0] + from[2] * SUN[2]) / (Math.hypot(from[0], from[2]) || 1)
    if (!last && facing < 0.05) continue
    let t = 0
    let far = Math.hypot(from[0], from[2])
    while (t < 95) {
      t += 0.5
      const x = from[0] - SUN[0] * t
      const y = from[1] - SUN[1] * t
      const z = from[2] - SUN[2] * t
      far = Math.hypot(x, z)
      if (y < 0.2 || (far > 34.5 && t > 14)) break
    }
    card(from[0], from[1], from[2], 0, last ? 7.5 : mix(1.3, 2.3, facing), -SUN[0] * t, -SUN[1] * t, -SUN[2] * t, random())
  }
  for (let i = 0; i < Math.round(110 * share); i++) {
    const a = random() * TAU
    const r = Math.sqrt(random()) * 27
    const y = 16 + random() * 28
    card(Math.cos(a) * r, y, Math.sin(a) * r, 1, 0.13 + random() * 0.13, 0, y - 0.4, 0, random())
  }
  for (const [deg, r, size, y] of plan.pools) {
    for (let i = 0; i < 2; i++) {
      const a = random() * TAU
      card(Math.cos(deg * DEG) * r + Math.cos(a) * size * 0.4, y + 0.3, Math.sin(deg * DEG) * r + Math.sin(a) * size * 0.4, 2, 1.7 + random(), 0.09 + random() * 0.05, 3.4, 0, random())
    }
  }
  const [foot] = plan.pools
  for (let i = 0; i < 7; i++) {
    const a = (foot[0] - 4 + random() * 8) * DEG
    const r = foot[1] + 1.6 + random() * 1.8
    card(Math.cos(a) * r, foot[3] + 0.3, Math.sin(a) * r, 2, 2.2 + random() * 1.4, 0.3 + random() * 0.16, 3, 0, random())
  }
  for (const [x, z] of plan.geysers) for (let i = 0; i < 2; i++) card(x, 0.2, z, 2, 1.8, 0.14 + random() * 0.06, 5, 0, random())
  const index: number[] = []
  for (let i = 0; i < count; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(seat), 3))
  geometry.setAttribute('corner', new BufferAttribute(new Float32Array(corner), 4))
  geometry.setAttribute('quirk', new BufferAttribute(new Float32Array(quirk), 4))
  geometry.setIndex(new BufferAttribute(new Uint16Array(index), 1))
  geometry.boundingSphere = new Sphere(new Vector3(0, 25, 0), 190)
  return { geometry, outside, inside: [outside[1], count * 6 - outside[1]] }
}
