import { readFileSync } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { Quaternion, Vector3 } from 'three/webgpu'
import './santuario.hook.mjs'
import { readTrees } from './balao.ceiling.mjs'
const { openRig } = await import('./lair.rig.ts')
const { draw, hex, land, open, tall, Shadow } = await import('./lair.raster.mjs')
const { Lens } = await import('../src/shores/lens.ts')
const { LIFT } = await import('../src/shores/rules/exits.ts')
const { Climb } = await import('../src/shores/rules/climb.ts')
const { Flight, HOOK } = await import('../src/shores/rules/flight.ts')
const { clearPeak } = await import('../src/lair/woods.ts')

const root = path.resolve(import.meta.dirname, '..')
const args = process.argv.slice(2)
const take = (name, fallback) => { const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1] }

const solid = (parts) => {
  const [p, n, tone, index] = [[], [], [], []]
  for (const { points, faces, color } of parts)
    for (const face of faces) {
      const [a, b, c] = face.map((i) => points[i])
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
      const m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      const long = Math.hypot(...m) || 1
      const from = p.length / 3
      for (const q of [a, b, c]) { p.push(...q); n.push(...m.map((x) => x / long)); tone.push(...hex(color)) }
      index.push(from, from + 1, from + 2)
    }
  return { p, n, tone, index }
}
const box = (x, y, z, w, h, l, color) => {
  const points = []
  for (const k of [0, 1, 2, 3, 4, 5, 6, 7]) points.push([x + (k & 1 ? w : -w) / 2, y + (k & 2 ? h : -h) / 2, z + (k & 4 ? l : -l) / 2])
  return { points, color, faces: [[0, 2, 1], [1, 2, 3], [4, 5, 6], [5, 7, 6], [0, 1, 4], [1, 5, 4], [2, 6, 3], [3, 6, 7], [0, 4, 2], [2, 4, 6], [1, 3, 5], [3, 7, 5]] }
}
const lathe = (profile, seg, colors, lift = 0) => {
  const out = []
  for (let k = 0; k < seg; k++) for (let j = 0; j + 1 < profile.length; j++) {
    const at = (r, y, q) => [Math.cos((q / seg) * 6.2832) * r, y + lift, Math.sin((q / seg) * 6.2832) * r]
    const points = [at(...profile[j], k), at(...profile[j], k + 1), at(...profile[j + 1], k), at(...profile[j + 1], k + 1)]
    out.push({ points, faces: [[0, 2, 1], [1, 2, 3]], color: colors[(k >> 1) % colors.length] })
  }
  return out
}
const JEEP = solid([box(0, 0.75, 0, 1.9, 0.8, 3.9, '#efe6da'), box(0, 1.45, 0.35, 1.7, 0.7, 2.2, '#3a2a86'), box(0, 1.9, 0.35, 1.8, 0.16, 2.4, '#efe6da'), box(0, 1.05, 2.1, 0.8, 0.8, 0.3, '#5b34c9'), ...[-1, 1].flatMap((s) => [-1.25, 1.25].map((z) => box(s * 0.95, 0.42, z, 0.4, 0.84, 0.84, '#241c4a')))])
const AIR = solid([...lathe([[1.02, 0], [1.3, 0.32], [2, 1.05], [2.95, 2.05], [3.72, 3.2], [4.18, 4.4], [4.3, 5.5], [4.1, 6.55], [3.55, 7.55], [2.65, 8.35], [1.55, 8.9], [0, 9.16]], 28, [take('cor', '#c8143a'), '#f4ead8'], 5.4), ...lathe([[0.6, 0], [1, 0.8], [0.7, 1.4]], 12, ['#8a4f2a'], 3.6)])
const put = ({ p, n, tone, index }, position, turn) => {
  const [q, m] = [new Float32Array(p.length), new Float32Array(n.length)]
  const v = new Vector3()
  for (let i = 0; i < p.length; i += 3) {
    v.set(p[i], p[i + 1], p[i + 2]).applyQuaternion(turn).add(position).toArray(q, i)
    v.set(n[i], n[i + 1], n[i + 2]).applyQuaternion(turn).toArray(m, i)
  }
  return { p: q, n: m, tone: Float32Array.from(tone), shade: new Float32Array(p.length / 3).fill(1), glow: new Float32Array(p.length), index: Uint32Array.from(index) }
}

export const forest = () => {
  const species = JSON.parse(readFileSync(path.join(root, 'shared/vegetation.json'))).species
  const rows = readTrees().filter(({ x, z }) => x > 60 && x < 330 && z > -430 && z < -200)
  const placed = { arvore: Float32Array.from(rows.flatMap(({ x, z, tall: high }) => [x, tall(x, z), z, 0, high, 1])) }
  const wide = new Map(rows.map((tree) => [`${tree.x.toFixed(2)} ${tree.z.toFixed(2)}`, tree.wide]))
  clearPeak(placed, { arvore: { kind: 'tree', height: 1 } })
  const parts = []
  const list = placed.arvore
  for (let i = 0; i < list.length; i += 6) {
    const [x, y, z, , high] = list.subarray(i, i + 5)
    const r = (wide.get(`${x.toFixed(2)} ${z.toFixed(2)}`) ?? 2.6) * 0.85
    parts.push(...lathe([[r, 1.2], [r * 0.62, high * 0.5], [0, high]], 6, ['#7fb8d8', '#5a94c0'], 0).map((one) => ({ ...one, points: one.points.map(([a, b, c]) => [a + x, b + y, c + z]) })))
  }
  const { p, n, tone, index } = solid(parts)
  return { p: Float32Array.from(p), n: Float32Array.from(n), tone: Float32Array.from(tone), shade: new Float32Array(p.length / 3).fill(0.9), glow: new Float32Array(p.length), index: Uint32Array.from(index) }
}

const up = take('voo', 'sobe') === 'sobe'
const times = take('em', '0.5,2.4,4,5.4,6.8,8,9,10,11,12.3,14,17').split(',').map(Number)
const rig = await openRig()
await rig.ready()
const { physics, ground, vehicle, camera } = rig
vehicle.body.setEnabled(false)
const car = { position: new Vector3(), quaternion: new Quaternion() }
const watch = { view: 'chase', still: args.includes('--calmo'), snap() {}, glide() {} }
const lens = new Lens({ rig: watch, physics, engine: { ctx: { camera, car, ground } } })
const route = new Climb(LIFT)
const from = route.at(up ? 0 : route.length, { x: 0, y: 0, z: 0 })
const yaw = (up ? LIFT.sea : LIFT.yaw) + Number(take('giro', 0))
const flight = new Flight(route, up, from, { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, watch.still)
car.position.copy(from)
camera.position.set(from.x + Math.sin(yaw) * 9, from.y + 4, from.z + Math.cos(yaw) * 9)
camera.lookAt(from.x, from.y + 1.8, from.z)
lens.start(flight)
const shots = []
const turn = { x: 0, y: 0, z: 0, w: 1 }
const back = Number(take('volta', 0))
let count = 0
while (flight.carry(1 / 60, car.position, turn)) {
  if (back && flight.time - HOOK > back && !flight.turned) flight.back(null)
  car.quaternion.set(turn.x, turn.y, turn.z, turn.w)
  physics.focus.x = car.position.x
  physics.focus.z = car.position.z
  if (count++ % 20 === 0) { physics.attend(1); physics.update(1 / 60) }
  lens.update(flight, 1 / 60)
  if (shots.length < times.length && flight.time >= times[shots.length]) {
    const look = camera.getWorldDirection(new Vector3())
    shots.push({ time: flight.time, eye: camera.position.toArray(), at: camera.position.clone().add(look).toArray(), fov: camera.fov, position: car.position.clone(), turn: car.quaternion.clone() })
  }
}
const mountain = args.includes('--longe') ? [open(path.join(root, 'blender/out/lair/far.mesh'))] : ['near', 'den'].map((name) => open(path.join(root, `blender/out/lair/${name}.mesh`)))
const field = land(3, [40, -460], [360, -180])
const woods = forest()
const shadow = new Shadow([...mountain, field])
const [W, H] = take('size', '640x360').split('x').map(Number)
const cols = Number(take('cols', 4))
const extra = take('mais', '') ? take('mais', '').split(',').map((name) => open(path.join(root, name))) : []
const layers = await Promise.all(shots.map(async (shot, i) => {
  const { bytes } = draw({ eye: shot.eye, at: shot.at, fov: shot.fov, pieces: [...mountain, ...extra, field, woods, put(JEEP, shot.position, shot.turn), put(AIR, shot.position, shot.turn)], shadow, size: [W, H], glow: Number(take('olhos', 1)) })
  return { input: await sharp(bytes, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer(), left: (i % cols) * (W + 4), top: Math.floor(i / cols) * (H + 4) }
}))
const out = path.join(root, take('out', 'notes/covil/filme.jpg'))
await sharp({ create: { width: cols * (W + 4), height: Math.ceil(shots.length / cols) * (H + 4), channels: 3, background: '#222' } }).composite(layers).jpeg({ quality: 90 }).toFile(out)
console.log(out, shots.map((s) => `${s.time.toFixed(1)}s eye ${s.eye.map((v) => v.toFixed(0))} fov ${s.fov.toFixed(0)}`).join('\n'))
process.exit(0)
