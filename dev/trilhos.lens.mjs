import './dragoes.hook.mjs'
import { readFileSync } from 'node:fs'
import { Euler, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three/webgpu'

globalThis.self ??= globalThis
const { regionOf } = await import('./fisica.glb.mjs')
const { createIsland, layout } = await import('./fisica.island.ts')
const { mesh, PACKS } = await import('./trilhos.mesh.mjs')
const { Veils } = await import('../src/camera/veil.ts')
const { Breath } = await import('../src/rails/breath.ts')
const { Line } = await import('../src/rails/line.ts')
const { drift, girth } = await import('../src/rails/plume.ts')
const { blankPose, middleOf, outside, poseOf } = await import('../src/rails/pose.ts')
const { TRAIN, Timetable } = await import('../src/rails/timetable.ts')
const { RideView } = await import('../src/rails/view.ts')

const root = new URL('../', import.meta.url)
const read = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'))
const FLAT = 2
const HALT = { x: 242.827, y: 27.72, z: -93.139, yaw: 1.566 }
const { physics, ground } = await createIsland()
const line = new Line(layout.rails[0].points)
const spot = () => ({ x: 0, y: 0, z: 0 })
export { ground, line, physics }

const veils = new Veils()
for (const [id, text] of Object.entries(read('src/camera/veils.json'))) veils.add(text, id.endsWith('+'))

export const crowns = []
const species = read('shared/vegetation.json').species
const grow = (from, name, x, y, z, scale) => {
  const { kind, height, crownRadius } = species[name] ?? {}
  if ((kind !== 'tree' && kind !== 'bush') || x < 110 || x > 390 || z < -140 || z > 180) return
  const cone = /fir|pine|spruce|cypress/.test(name)
  const low = kind === 'bush' ? 0 : cone ? 0.12 : 0.3
  crowns.push({ from, name, x, z, y: y + height * scale * (0.5 + low / 2), rx: crownRadius * scale * (cone ? 0.72 : 0.95), ry: height * scale * (0.5 - low / 2) })
}
const packs = PACKS.map((id) => [id, regionOf(id)])
const clear = packs.flatMap(([, data]) => data.clear ?? [])
const wild = readFileSync(new URL('public/assets/terrain/plants.bin', root))
const { size, species: kinds } = read('public/assets/terrain/plants.json')
let at = 0
for (const [name, count] of kinds)
  for (let i = 0; i < count; i++, at += 8) {
    const x = (wild.readUInt16LE(at) / 65535 - 0.5) * size
    const z = (wild.readUInt16LE(at + 2) / 65535 - 0.5) * size
    if (!clear.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < (r + 0.5) ** 2)) grow('wild', name, x, ground.height(x, z), z, wild[at + 5] / 128)
  }
for (const [id, data] of packs) for (const [name, list] of Object.entries(data.plants ?? {})) for (const [x, y, z, , scale = 1] of list) grow(id, name, x, y, z, scale)

export const cut = (a, b, { x, y, z, rx, ry }, slack = 0) => {
  const r = rx + slack
  const h = ry + slack
  const ax = (a.x - x) / r
  const ay = (a.y - y) / h
  const az = (a.z - z) / r
  const dx = (b.x - a.x) / r
  const dy = (b.y - a.y) / h
  const dz = (b.z - a.z) / r
  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy + az * dz) / Math.max(1e-9, dx * dx + dy * dy + dz * dz)))
  return (ax + dx * t) ** 2 + (ay + dy * t) ** 2 + (az + dz * t) ** 2 < 1
}

const cells = new Set()
for (let s = 0; s < line.long; s += 4) {
  const { x, z } = line.at(s, spot())
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) cells.add(`${Math.floor(x / 9) + i},${Math.floor(z / 9) + j}`)
}
export const scene = mesh((x, y, z) => cells.has(`${Math.floor(x / 9)},${Math.floor(z / 9)}`))

export const sail = ({ aspect = 16 / 9, start = null, heading = -1, seconds = null, shot = 0, fps = 30, land = null, leave = null, still = false, smoke = false, lap = 0 } = {}) => {
  const camera = new PerspectiveCamera(50, aspect, 0.1, 1000)
  const table = new Timetable(line)
  const train = { poses: TRAIN.map(blankPose), speed: 0, at: (i, p, out) => out.copy(outside(train.poses[i], p.x, p.y, p.z, spot())) }
  const car = { position: new Vector3(HALT.x, HALT.y, HALT.z), yaw: HALT.yaw + (heading > 0 ? 0 : Math.PI) }
  const chase = (eye, look) => {
    const far = 8.4 * (1 + (1 / Math.min(1, Math.max(0.62, aspect)) - 1) * 0.6)
    eye.set(car.position.x + Math.sin(car.yaw) * far, car.position.y + 3.9, car.position.z + Math.cos(car.yaw) * far)
    look.set(car.position.x - Math.sin(car.yaw), car.position.y + 1.5, car.position.z - Math.cos(car.yaw))
  }
  const rig = {
    view: 'chase', still, veils, eye: new Vector3(), target: new Vector3(), glide() {},
    snap() {
      chase(rig.eye, rig.target)
      camera.position.copy(rig.eye)
      camera.lookAt(rig.target)
      camera.updateMatrixWorld()
    }
  }
  const input = { lookX: 0, lookY: 0, zoom: 1 }
  const breath = smoke && new Breath(train, line)
  const mood = { speed: 0, push: 0, express: 0, night: 1 }
  let puffs = []
  let now = 0
  const view = new RideView({ rig, input, physics, engine: { ctx: { camera, ground, car } } }, train, line)
  view.shot = shot
  if (breath) {
    train.frames = TRAIN.map(() => new Matrix4())
    breath.soft = 1
    breath.foresee = smoke === 'blind' ? null : (sight) => view.forecast(sight)
    breath.show = () => ({ spark() {}, puff: (x, y, z, size, { vx, vy, vz, life }) => puffs.push({ x, y, z, size, vx, vy, vz, life, born: now }) })
  }
  const stand = () => {
    for (let i = 0; i < TRAIN.length; i++) poseOf(line, table.s, table.speed, i, train.poses[i])
    train.speed = table.speed
    train.frames?.forEach((frame, i) => frame.compose(new Vector3().copy(train.poses[i]), new Quaternion().setFromEuler(new Euler(0, train.poses[i].yaw, 0)), new Vector3(1, 1, 1)))
  }
  table.lap = lap
  table.time = 4
  table.advance(0)
  if (start !== null) table.put(line.wrap(start + middleOf(FLAT)))
  stand()
  if (start !== null) {
    outside(train.poses[FLAT], 0, 1.1, 0, car.position)
    car.yaw = train.poses[FLAT].yaw
  }
  rig.snap()
  view.start()
  const out = []
  const seat = spot()
  let fly = null
  let stood = 0
  let down = Infinity
  for (let t = 0; t < (seconds ?? table.round()); t += 1 / fps) {
    if (land !== null && down === Infinity) {
      stood = table.waiting && t > 3 ? stood + 1 / fps : 0
      if (stood >= land) down = t
    }
    if (t < down) table.advance(1 / fps)
    stand()
    const pose = train.poses[FLAT]
    const k = start === null ? Math.min(1, t / 2.6) : 1
    outside(pose, 0, 1.1, 0, seat)
    if (t >= down) {
      if (t === down) view.land(HALT)
      const j = Math.min(1, (t - down) / 2.6)
      car.position.set(seat.x + (HALT.x - seat.x) * j, seat.y + (HALT.y - seat.y) * j + Math.sin(Math.PI * j) * 2.3, seat.z + (HALT.z - seat.z) * j)
      car.yaw = HALT.yaw
      if (j >= 1 && view.on) view.stop()
    } else if (leave !== null && t >= leave) {
      if (view.on) {
        view.stop()
        fly = { ...car.position, t, v: table.speed }
      }
      const d = Math.min(1.6, t - fly.t)
      const c = Math.cos(car.yaw)
      const n = Math.sin(car.yaw)
      const x = fly.x - n * fly.v * d + c * 6 * d
      const z = fly.z - c * fly.v * d - n * 6 * d
      car.position.set(x, Math.max(ground.water(x, z), ground.height(x, z), fly.y + 7 * d - 12 * d * d), z)
    } else {
      car.position.set(HALT.x + (seat.x - HALT.x) * k, HALT.y + (seat.y - HALT.y) * k + Math.sin(Math.PI * k) * (start === null ? 2.3 : 0), HALT.z + (seat.z - HALT.z) * k)
      if (k >= 1) car.yaw = pose.yaw
    }
    if (!view.on) rig.snap()
    view.update(1 / fps, table.s)
    if (breath) {
      now = t
      mood.push += (Math.max(-1.3, Math.min(1, ((table.speed - mood.speed) * fps) / 0.95)) - mood.push) * (1 - Math.exp(-8 / fps))
      mood.speed = table.speed
      breath.update(table.s, mood, 1 / fps, camera.position, camera.position.distanceTo(train.poses[0]))
      puffs = puffs.filter(({ born, life }) => t - born < life)
    }
    const loose = k < 1 || !view.on || t >= down
    const { x, y, z } = car.position
    const clouds = puffs.map((puff) => {
      const gone = drift(t - puff.born)
      const cloud = { x: puff.x + puff.vx * gone, y: puff.y + puff.vy * gone, z: puff.z + puff.vz * gone }
      const r = girth(puff.size, (t - puff.born) / puff.life)
      const k = Math.max(0, Math.min(1, (camera.position.distanceTo(cloud) - r - 0.8) / 2.2))
      return { ...cloud, r: r * k * k * (3 - 2 * k) }
    })
    out.push({ clouds, t, s: line.wrap(table.s - middleOf(FLAT)), v: table.speed, eye: camera.position.clone(), look: camera.getWorldDirection(new Vector3()), fov: camera.fov, pose: loose ? { x, y: y - 1.1, z, yaw: car.yaw, pitch: 0, roll: 0 } : { ...pose } })
  }
  return { out, camera }
}

const BODY = []
for (const x of [-0.9, 0.9]) for (const y of [1.6, 2.9]) for (const z of [-1.9, 1.9]) BODY.push([x, y, z])

export const judge = ({ out, camera }) => {
  let old = null
  const p = spot()
  const probe = new Vector3()
  return out.map((one) => {
    const { eye, pose, look, fov } = one
    const e = [eye.x, eye.y, eye.z]
    const row = { ...one, through: null, close: scene.close(e, 0.75), hidden: 0, by: null, front: 0, what: null, leaf: 0, jump: 0, fog: 0, mist: 0 }
    const inside = (to) => one.clouds.some(({ x, y, z, r }) => r > 0.02 && cut(eye, to, { x, y, z, rx: r, ry: r }))
    if (old) {
      const way = [eye.x - old.x, eye.y - old.y, eye.z - old.z]
      row.jump = Math.hypot(...way)
      if (row.jump > 0.01) row.through = scene.ray([old.x, old.y, old.z], way.map((v) => v / row.jump), row.jump)?.name ?? null
    }
    const near = crowns.filter(({ x, z, rx }) => Math.hypot(x - eye.x, z - eye.z) < 26 + rx)
    for (const [x, y, z] of BODY) {
      outside(pose, x, y, z, p)
      const way = [p.x - e[0], p.y - e[1], p.z - e[2]]
      const far = Math.hypot(...way)
      const hit = scene.ray(e, way.map((v) => v / far), far - 0.3)
      if (hit) {
        row.hidden++
        row.by = hit.name
      }
      if (near.some((crown) => cut(eye, p, crown))) row.leaf++
      if (inside(p)) row.fog++
    }
    camera.fov = fov
    camera.position.copy(eye)
    camera.lookAt(probe.copy(eye).add(look))
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    let rays = 0
    for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) {
      probe.set(i / 3.4, j / 2.4, 0.5).unproject(camera).sub(eye).normalize()
      rays++
      if (inside({ x: eye.x + probe.x * 60, y: eye.y + probe.y * 60, z: eye.z + probe.z * 60 })) row.mist++
      const hit = scene.ray(e, [probe.x, probe.y, probe.z], 2.4)
      const leaf = !hit && near.some((crown) => cut(eye, { x: eye.x + probe.x * 2.4, y: eye.y + probe.y * 2.4, z: eye.z + probe.z * 2.4 }, crown))
      if (!hit && !leaf) continue
      row.front++
      row.what = hit ? hit.name : 'leaves'
    }
    row.front /= rays
    row.mist /= rays
    outside(pose, 0, 2.2, 0, p)
    probe.set(p.x, p.y, p.z).project(camera)
    row.at = [(probe.x + 1) * 50, (1 - probe.y) * 50]
    old = eye
    return row
  })
}

const FLAGS = [
  ['goes through', (r) => r.through],
  ['touches', (r) => r.close && r.close.far < 0.45 && r.close.name],
  ['car hidden by', (r) => r.hidden >= 7 && r.by],
  ['car behind leaves', (r) => r.leaf >= 6 && 'leaves'],
  ['lens full of', (r) => r.front > 0.3 && r.what],
  ['car behind smoke', (r) => r.fog >= 4 && 'smoke'],
  ['lens full of smoke', (r) => r.mist > 0.4 && 'smoke'],
  ['car out of frame', (r) => (r.at[0] < 8 || r.at[0] > 92 || r.at[1] < 14 || r.at[1] > 95) && 'edge']
]

export const faults = (rows) => {
  const done = []
  for (const [kind, test] of FLAGS) {
    let one = null
    for (const row of rows) {
      const who = test(row)
      if (!who) continue
      if (one && row.t - one.t1 < 0.25) {
        one.t1 = row.t
        one.s1 = row.s
        one.who.add(who)
      } else done.push((one = { kind, s0: row.s, s1: row.s, t0: row.t, t1: row.t, who: new Set([who]) }))
    }
  }
  return done.map(({ kind, s0, s1, t0, t1, who }) => ({ kind, from: +s0.toFixed(0), to: +s1.toFixed(0), at: +t0.toFixed(1), seconds: +(t1 - t0).toFixed(2), who: [...who].slice(0, 4) }))
}
