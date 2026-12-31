import './dragoes.hook.mjs'
import fs from 'node:fs'
const { Canvas, MOODS, Shadow, hex, sheet } = await import('./dragoes.raster.mjs')
const { openTroupe } = await import('../src/gloam/pack.ts')
const { Dog } = await import('../src/gloam/dog/dog.ts')
const { seeded } = await import('../src/wings/math.ts')

const read = (name) => fs.readFileSync(process.env.GLOAM && name.startsWith('gloam/') ? `${process.env.GLOAM}/${name.slice(6)}` : `public/assets/${name}`)
export const shelf = {
  json: async (name) => JSON.parse(read(name)),
  binary: async (name) => {
    const raw = read(name)
    return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
  }
}
const unit = (v) => v.map((x) => x / Math.hypot(...v))
MOODS.mata = { sun: unit([0.5, 0.62, -0.42]), light: hex('#b9ccff', 0.62), low: hex('#3a2a90', 0.5), high: hex('#5f74d8', 0.5), crease: hex('#4a2f9a'), top: hex('#0a0f3a'), line: hex('#2a2f78'), sea: hex('#20407c'), haze: hex('#2a2f70'), thin: 0.003, clear: 0.3 }

const enliven = (r, g, b) => {
  const grey = Math.max(0.0004, r * 0.2126 + g * 0.7152 + b * 0.0722)
  const lifted = grey ** 0.82
  return [r, g, b].map((c) => Math.min(0.96, Math.max(0, lifted + ((c * lifted) / grey - lifted) * 1.3)))
}

export function skin(hide, bones, root, level = 0) {
  const { position, normal, tie, index, cuts } = hide
  const m = new Float32Array(bones.count * 12)
  bones.write(m)
  const c = Math.cos(root.yaw)
  const s = Math.sin(root.yaw)
  const [first, count] = cuts[level]
  const n = position.length / 3
  const p = new Float32Array(n * 3)
  const q = new Float32Array(n * 3)
  let low = Infinity
  let high = 0
  for (let i = first; i < first + count; i++) {
    low = Math.min(low, index[i])
    high = Math.max(high, index[i])
  }
  for (let i = low; i <= high; i++) {
    const a = tie[i * 4] * 12
    const b = tie[i * 4 + 1] * 12
    const w = tie[i * 4 + 2]
    const x = position[i * 3]
    const y = position[i * 3 + 1]
    const z = position[i * 3 + 2]
    const nx = normal[i * 3]
    const ny = normal[i * 3 + 1]
    const nz = normal[i * 3 + 2]
    const o = [0, 0, 0]
    const d = [0, 0, 0]
    for (let r = 0; r < 3; r++) {
      const k = r * 4
      const m0 = m[a + k] * w + m[b + k] * (1 - w)
      const m1 = m[a + k + 1] * w + m[b + k + 1] * (1 - w)
      const m2 = m[a + k + 2] * w + m[b + k + 2] * (1 - w)
      const m3 = m[a + k + 3] * w + m[b + k + 3] * (1 - w)
      o[r] = m0 * x + m1 * y + m2 * z + m3
      d[r] = m0 * nx + m1 * ny + m2 * nz
    }
    p[i * 3] = root.x + o[0] * c + o[2] * s
    p[i * 3 + 1] = root.y + o[1]
    p[i * 3 + 2] = root.z - o[0] * s + o[2] * c
    q[i * 3] = d[0] * c + d[2] * s
    q[i * 3 + 1] = d[1]
    q[i * 3 + 2] = -d[0] * s + d[2] * c
  }
  return { p, q, first, count }
}

const tri = new Float32Array(9)
const nor = new Float32Array(9)
const ao = new Float32Array(3)
export function paint(canvas, hide, { p, q, first, count }, { eyes = 0.8, ember = 0.4, hot: fire = [1, 0.26, 0.12], rim = 0, tint = null } = {}) {
  const { index, color, lit } = hide
  for (let t = first; t < first + count; t += 3) {
    const tone = [0, 0, 0]
    let glow = 0
    let hot = 0
    for (let k = 0; k < 3; k++) {
      const i = index[t + k]
      for (let a = 0; a < 3; a++) {
        tri[k * 3 + a] = p[i * 3 + a]
        nor[k * 3 + a] = q[i * 3 + a]
        tone[a] += color[i * 4 + a] / 3
      }
      ao[k] = color[i * 4 + 3]
      glow += lit[i * 2] / 3
      hot += lit[i * 2 + 1] / 3
    }
    const shown = tint ? tint(tone) : tone
    const own = enliven(...shown).map((v, a) => v + fire[a] * hot * ember * 0.4)
    canvas.triangle(tri, nor, own, ao, glow > 0.02 ? glow * eyes : hot > 0.8 ? ember * 2 : -rim)
  }
}

const cube = (canvas, x, y, z, w, h, d, tone) => {
  const v = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]].map(([a, b, c]) => [x + a * w, y + b * h, z + c * d])
  for (const [a, b, c, e, n] of [[0, 3, 2, 1, [0, 0, -1]], [4, 5, 6, 7, [0, 0, 1]], [0, 1, 5, 4, [0, -1, 0]], [3, 7, 6, 2, [0, 1, 0]], [0, 4, 7, 3, [-1, 0, 0]], [1, 2, 6, 5, [1, 0, 0]]]) {
    const normals = Float32Array.from([...n, ...n, ...n])
    canvas.triangle(Float32Array.from([...v[a], ...v[b], ...v[c]]), normals, tone, [1, 1, 1], 0)
    canvas.triangle(Float32Array.from([...v[a], ...v[c], ...v[e]]), normals, tone, [1, 1, 1], 0)
  }
}

export function links(canvas, chain, tone = hex('#8d86b8')) {
  const { at, count } = chain
  for (let i = 0; i < count - 1; i++) {
    const x = (at[i * 3] + at[i * 3 + 3]) / 2
    const y = (at[i * 3 + 1] + at[i * 3 + 4]) / 2
    const z = (at[i * 3 + 2] + at[i * 3 + 5]) / 2
    cube(canvas, x, y, z, 0.11, 0.11, 0.11, tone)
  }
}

export const troupe = await openTroupe(shelf)
export const DEN = { stone: { x: -8, y: 0.8, z: 0 }, bed: { x: -4, z: 0, yaw: -Math.PI / 2 }, gate: { x: -1, z: 0 }, center: { x: 0, z: 0 }, room: 16, reach: 14, rocks: [{ x: -8, z: 0, r: 1.3, low: false }], bowls: [], soil: () => 0, floor: () => 0 }

export function kennel({ den = DEN, seed = 5 } = {}) {
  const heard = []
  const rings = []
  let time = 0
  const out = {
    sound: (name, x, y, z, volume) => heard.push([+time.toFixed(2), name]),
    ring: (tag, x, y, z, dx, dy, dz, power) => rings.push({ tag, x, y, z, dx, dy, dz, power, time }),
    gust() {},
    dust() {},
    stars() {}
  }
  const dog = new Dog(troupe.dog.cast, den, out, seeded(seed))
  const car = { x: 60, y: 0, z: 0, speed: 0, still: 0, hush: 99, here: true }
  return { dog, car, heard, rings, tick: (dt) => { time += dt; dog.step(dt, car) }, get time() { return time } }
}

const SCENES = {
  charge: { long: 6.9, count: 20, from: 3.1, run: (k, t) => { k.car.x = 24; k.car.speed = t < 4 ? 8 : 0 }, eye: [9, 4.2, 9], look: [1, 2.4, 0] },
  curl: { long: 11, count: 12, from: 0, run: (k, t) => { if (t < 0.02) { k.car.x = 160; k.dog.begin('curl') } }, eye: [5, 6, 9], look: [-4, 1.6, 0] },
  sleep: { long: 8, count: 4, run: () => {}, eye: [7, 4, 7], look: [-2, 1.6, 0] },
  wake: { long: 5.5, count: 12, run: (k, t) => { k.car.x = 24; k.car.speed = t < 0.5 ? 8 : 0 }, eye: [9, 4.5, 6], look: [-3, 2.6, 0] },
  bark: { long: 5.9, count: 12, from: 3.7, run: (k, t) => { k.car.x = 22; k.car.speed = t < 7 ? 5 : 0 }, eye: [12, 4, 7], look: [-2, 3, 0] },
  high: { long: 34, count: 4, from: 20, run: (k, t) => { k.car.x = t < 2 ? 30 : 160; k.car.speed = t < 2 ? 8 : 0 }, eye: [0, 26, 12], look: [-1, 0, 0] },
  patrol: { long: 40, count: 24, from: 6, run: (k, t) => { k.car.x = t < 2 ? 30 : 160; k.car.speed = t < 2 ? 8 : 0 }, eye: [14, 9, 16], look: [0, 2, 0] },
  flop: { long: 22, count: 12, from: 12, run: (k, t) => { k.car.x = t < 3 ? 28 : 12; k.car.speed = t < 3 ? 6 : 0 }, eye: [12, 3.6, 5], look: [-1, 2, 0] },
  yawn: { long: 4, count: 12, run: (k, t) => { if (t < 0.02) { k.car.x = 160; k.dog.begin('yawn') } }, eye: [10, 4, 6], look: [-3, 2.6, 0] },
  itch: { long: 5.4, count: 12, run: (k, t) => { if (t < 0.02) { k.car.x = 160; k.dog.begin('itch') } }, eye: [8, 4, 9], look: [-3, 2.4, 0] },
  tilt: { long: 2.4, count: 8, run: (k, t) => { k.car.x = 14; if (t < 0.02) k.dog.begin('idle'); if (Math.abs(t - 0.3) < 0.01) k.dog.honk(k.car) }, eye: [9, 4, 1], look: [-2, 3.4, 0] },
  shake: { long: 2.2, count: 8, run: (k, t) => { if (t < 0.02) { k.car.x = 160; k.dog.begin('shake') } }, eye: [10, 4, 6], look: [-3, 2.6, 0] }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('dev/mata.film.mjs')) {
  const [name, out, mood = 'mata', wide = '420'] = process.argv.slice(2)
  const scene = SCENES[name]
  const k = kennel()
  const from = scene.from ?? 0
  const at = Array.from({ length: scene.count }, (_, i) => from + ((scene.long - from) * (i + 0.5)) / scene.count)
  const shots = []
  let frame = 0
  for (let t = 0; t < scene.long; t += 1 / 60, frame++) {
    scene.run(k, t)
    k.tick(1 / 60)
    if (at.length && t >= at[0]) {
      at.shift()
      const w = +wide
      const canvas = new Canvas(w, Math.round(w * 0.66), MOODS[mood])
      canvas.sea = 0
      canvas.floor = hex('#3a5a78', 0.7)
      const body = skin(troupe.dog.hide, k.dog.quad.bones, k.dog.quad)
      const shadow = new Shadow(MOODS[mood].sun, [k.dog.x, 2, k.dog.z], 9, 500)
      const { index } = troupe.dog.hide
      for (let i = body.first; i < body.first + body.count; i += 3) shadow.triangle([0, 1, 2].flatMap((c) => [0, 1, 2].map((a) => body.p[index[i + c] * 3 + a])))
      canvas.shadow = shadow
      const eye = typeof scene.eye === 'function' ? scene.eye(k) : scene.eye
      const look = typeof scene.look === 'function' ? scene.look(k) : scene.look
      canvas.look(eye, look, 42)
      paint(canvas, troupe.dog.hide, body)
      links(canvas, k.dog.chain)
      shots.push(await canvas.image())
      console.log(t.toFixed(2), k.dog.act, 'x', k.dog.x.toFixed(1), 'z', k.dog.z.toFixed(1), 'yaw', k.dog.quad.yaw.toFixed(2), 'reach', k.dog.quad.reach.toFixed(2), 'pull', k.dog.chain.pull.toFixed(3))
    }
  }
  console.log(k.heard.slice(0, 30).map(([t, n]) => `${t} ${n}`).join(' | '), 'rings', k.rings.length)
  await sheet(shots, scene.count > 12 ? 6 : 4, out)
}
