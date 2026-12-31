import * as THREE from 'three/webgpu'
import * as tsl from 'three/tsl'
import { uTime } from '../core/uniforms.ts'
import { airy, carried, tint, type Dials } from './dials.ts'
import type { Pack } from './pack.ts'

const { Fn, attribute, cos, cross, length, mix, normalize, sin, smoothstep, texture, varyingProperty, vec2, vec3, vec4 } = tsl as any

type Spot = [number, number, number]

interface Sheet {
  path: Spot[]
  way: [Spot, Spot]
  long: number[]
  columns: number
  rows: number
}

const CREST: Spot[] = [[0, 33, -12.8], [0, 31.4, -12.2], [0, 29.4, -12.3], [0, 27.4, -12], [0, 26, -11.2], [0, 25, -10], [0, 24.3, -8], [0, 23.5, -4.4]]
const beside = (x: number) => CREST.map(([, y, z]): Spot => [x, y - Math.abs(x) * 0.3, z - Math.abs(x) * 0.35])

const SHEETS: Sheet[] = [
  { path: CREST, way: [[0, 0.75, 1], [0, 0.5, 1]], long: [4.4, 8.6, 10.4, 9.6, 6], columns: 30, rows: 9 },
  { path: beside(0.7), way: [[0.42, 0.2, 1], [0.5, 0.1, 1]], long: [3.4, 7, 8.8, 8.2, 5], columns: 26, rows: 8 },
  { path: beside(-0.7), way: [[-0.42, 0.2, 1], [-0.5, 0.1, 1]], long: [3.4, 7, 8.8, 8.2, 5], columns: 26, rows: 8 },
  { path: [[0, 22.1, 11.4], [0, 21.4, 12.6], [0, 20.4, 13.2]], way: [[0, 0.75, 1], [0, -0.75, 0.9]], long: [9, 13.5, 11], columns: 14, rows: 10 },
  { path: [[0.5, 21.7, 11.8], [0, 21.1, 12.8], [-0.5, 20.7, 13]], way: [[0.62, 0.1, 1], [-0.62, 0, 1]], long: [8, 11.5, 8], columns: 12, rows: 9 }
]

const read = (list: number[], t: number) => {
  const f = t * (list.length - 1)
  const i = Math.min(Math.floor(f), list.length - 2)
  return list[i] + (list[i + 1] - list[i]) * (f - i)
}

export function veilGeometry({ levels: [body], span }: Pack) {
  const [position, way, flow, skin, index]: number[][] = [[], [], [], [], []]
  const seat = (p: Spot) => {
    let best = Infinity
    let found = 0
    for (let i = 0; i < body.vertices; i++) {
      if (body.coat[i * 4] < 200 || body.coat[i * 4 + 1]) continue
      const far = Math.hypot(...p.map((v, k) => v - (body.position[i * 4 + k] * span) / 32767))
      if (far < best) [best, found] = [far, i]
    }
    return [0, 1, 2].map((k) => body.skin[found * 4 + k])
  }
  SHEETS.forEach(({ path, way: [head, foot], long, columns, rows }, sheet) => {
    const first = position.length / 3
    for (let c = 0; c <= columns; c++) {
      const u = c / columns
      const root = [0, 1, 2].map((k) => read(path.map((p) => p[k]), u)) as Spot
      const out = head.map((v, k) => v + (foot[k] - v) * u)
      const size = read(long, u) / Math.hypot(...out)
      const held = seat(root)
      for (let r = 0; r <= rows; r++) {
        position.push(...root)
        way.push(...out.map((v) => v * size))
        flow.push(u, r / rows, sheet / SHEETS.length, sheet > 2 ? 1 : 0)
        skin.push(...held, 0)
      }
    }
    for (let c = 0; c < columns; c++)
      for (let r = 0; r < rows; r++) {
        const a = first + c * (rows + 1) + r
        const b = a + rows + 1
        index.push(a, b, a + 1, a + 1, b, b + 1)
      }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('way', new THREE.BufferAttribute(new Float32Array(way), 3))
  geometry.setAttribute('flow', new THREE.BufferAttribute(new Float32Array(flow), 4))
  geometry.setAttribute('skin', new THREE.BufferAttribute(new Uint8Array(skin), 4, true))
  geometry.setIndex(index)
  return geometry
}

export function veilSkin(dials: Dials, noise: THREE.Texture, glass = false) {
  const flow = attribute('flow', 'vec4') as any
  const lean = varyingProperty('float', 'v_lean') as any
  const { material, lit } = airy('aurora', glass)
  material.positionNode = Fn(() => {
    const { point, way } = carried(dials)
    const [u, v] = [flow.x, flow.y]
    const out = way(attribute('way', 'vec3')).toVar()
    const long = length(out).toVar()
    const side = normalize(cross(out, vec3(0, 1, 0.001))).toVar()
    const k = v.mul(v).toVar()
    const phase = uTime.mul(1.35).sub(v.mul(4.1)).add(u.mul(5.2)).add(flow.z.mul(19)).toVar()
    const slow = uTime.mul(0.62).sub(v.mul(2.3)).sub(u.mul(3.4)).add(flow.z.mul(11)).toVar()
    const swing = sin(phase).mul(0.13).add(sin(slow).mul(0.11)).mul(long).mul(v).toVar()
    lean.assign(cos(phase).mul(0.5).add(cos(slow).mul(0.5)))
    return point(attribute('position', 'vec3'))
      .add(out.mul(v.sub(k.mul(0.2))))
      .add(vec3(0, 1, 0).mul(k.mul(long).mul(sin(slow.mul(0.8).add(1)).mul(0.09).add(0.05))))
      .add(side.mul(swing))
      .sub(dials.drift.mul(k.mul(0.5)))
  })() as any
  material.colorNode = Fn(() => {
    const [u, v, seed] = [flow.x, flow.y, flow.z]
    const rays = texture(noise, vec2(u.mul(mix(0.95, 0.5, flow.w)).add(seed.mul(3.7)), v.mul(0.05).add(uTime.mul(0.011)))).r
    const fine = texture(noise, vec2(u.mul(mix(2.6, 1.3, flow.w)).add(seed.mul(5.1)), v.mul(0.09).sub(uTime.mul(0.019)))).g.toVar()
    const streak = smoothstep(0.38, 0.66, rays.mul(0.6).add(fine.mul(0.4))).toVar()
    const fall = v.oneMinus().max(0).pow(0.95).mul(smoothstep(-0.05, 0.26, v)).mul(mix(0.82, 0.62, flow.w))
    const edge = smoothstep(0, 0.09, u).mul(smoothstep(1, 0.91, u))
    const fold = lean.abs().mul(0.75).add(0.45)
    const glow = fall.mul(streak.mul(1.05).add(0.22)).mul(edge).mul(fold).mul(dials.shine)
    const warm = smoothstep(0.14, 0.7, v.add(fine.sub(0.5).mul(0.6)))
    const tone = mix(tint('#6dffd2'), tint('#8f58ff', 1.7), warm).add(tint('#ff8fd8').mul(smoothstep(0.62, 0.95, v)).mul(0.7))
    return lit(tone.mul(glow).mul(1.2).toVar())
  })() as any
  return material
}
