import fs from 'node:fs'
import './dragoes.hook.mjs'
const { woods, ground } = await import('./mata.mapa.mjs')
const { openTroupe } = await import('../src/gloam/pack.ts')
const { Wolf } = await import('../src/gloam/wolf/wolf.ts')
const { seeded } = await import('../src/wings/math.ts')
const dir = process.env.GLOAM ?? 'public/assets/gloam'
const read = (name) => fs.readFileSync(`${dir}/${name.split('/').pop()}`)
export const troupe = await openTroupe({ json: async (n) => JSON.parse(read(n)), binary: async (n) => { const r = read(n); return r.buffer.slice(r.byteOffset, r.byteOffset + r.byteLength) } })
export const forest = await woods()
export { ground }
export function setup(seed = 3) {
  const heard = []
  const wolf = new Wolf(troupe.wolf.cast, forest, ground, { sound: (name, x, y, z) => heard.push(name), smoke() {}, breath() {}, dust() {}, heed() {} }, seeded(seed))
  const car = { x: 252, y: 26, z: -80, speed: 0, still: 0, hush: 99, here: true, fx: 0, fz: -1, s: 0, off: 0, along: 1, depth: -40, lens: { x: 0, y: 0, z: 0 } }
  return { wolf, car, heard }
}
const p = { x: 0, z: 0, yaw: 0 }
export function drive(car, s, dt, dir = 1) {
  forest.road.at(Math.max(0, Math.min(forest.road.length, s)), p)
  car.speed = Math.hypot(p.x - car.x, p.z - car.z) / dt
  if (car.speed > 0.05) { car.fx = (p.x - car.x) / (car.speed * dt); car.fz = (p.z - car.z) / (car.speed * dt) }
  car.x = p.x
  car.z = p.z
  car.y = ground(p.x, p.z) + 0.6
  car.lens.x = car.x - car.fx * 7.6
  car.lens.y = car.y + 3.6
  car.lens.z = car.z - car.fz * 7.6
  car.still = car.speed < 0.6 ? car.still + dt : 0
  car.hush += dt
  const near = forest.road.near(car.x, car.z)
  car.s = near.s
  car.off = near.off
  if (car.speed > 0.6) car.along = dir
  car.depth = forest.inside(car.x, car.z)
}

const lerpTo = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k)

function land(canvas, hex, x, z, size, step, tone) {
  const n = Math.round(size / step)
  const y = (i, j) => ground(x + (i - n / 2) * step, z + (j - n / 2) * step)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const p = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([a, b]) => [x + (a - n / 2) * step, y(a, b), z + (b - n / 2) * step])
    for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) {
      const [q, r, t] = [p[a], p[b], p[c]]
      const u = r.map((v, k) => v - q[k])
      const w = t.map((v, k) => v - q[k])
      const m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
      const long = Math.hypot(...m)
      const flat = m.map((v) => v / long)
      const road = Math.abs(forest.road.near((q[0] + t[0]) / 2, (q[2] + t[2]) / 2).off) < 2.4
      canvas.triangle(Float32Array.from([...q, ...r, ...t]), Float32Array.from([...flat, ...flat, ...flat]), road ? tone.road : (i + j) % 2 ? tone.a : tone.b, [1, 1, 1], 0)
    }
  }
}

function box(canvas, tone, x, y, z, fx, fz, half) {
  const at = (a, b, c) => [x + fx * c * half[2] - fz * a * half[0], y + b * half[1], z + fz * c * half[2] + fx * a * half[0]]
  for (const [axis, sign] of [[0, 1], [0, -1], [1, 1], [2, 1], [2, -1]]) {
    const [u, w] = [(axis + 1) % 3, (axis + 2) % 3]
    const corner = (a, b) => { const v = [0, 0, 0]; v[axis] = sign; v[u] = a * sign; v[w] = b; return at(...v) }
    const [a, b, c, d] = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]
    const e = b.map((v, i) => v - a[i])
    const f = c.map((v, i) => v - a[i])
    let m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
    const middle = a.map((v, i) => (v + c[i]) / 2 - [x, y, z][i])
    const good = m[0] * middle[0] + m[1] * middle[1] + m[2] * middle[2] > 0
    const long = Math.hypot(...m) * (good ? 1 : -1)
    m = m.map((v) => v / long)
    const normal = Float32Array.from([...m, ...m, ...m])
    for (const [p, q, r] of good ? [[a, b, c], [a, c, d]] : [[a, c, b], [a, d, c]]) canvas.triangle(Float32Array.from([...p, ...q, ...r]), normal, tone, [1, 1, 1], 0.05)
  }
}

export async function track(speed, out, count) {
  const { Canvas, MOODS, Shadow, hex, sheet } = await import('./dragoes.raster.mjs')
  const { paint, skin } = await import('./mata.film.mjs')
  const { cut } = await import('./mata.lobo.mjs')
  const flat = new Wolf(troupe.wolf.cast, { ...forest, wild: { push: () => false } }, () => 0, { sound() {}, smoke() {}, breath() {}, dust() {}, heed() {} }, seeded(3))
  flat.appear(0, 0, 0)
  flat.told = true
  flat.begin('told')
  flat._told = (dt) => {
    flat.pose(speed < 2.2 ? 'stalk' : 'stand')
    flat.quad.drive(dt, speed, 0, 14, 2)
    flat.face.face(0, 0)
    flat.face.rise = speed < 2.2 ? -0.4 : -0.2
    flat.face.ears = speed > 6 ? -0.5 : 0.2
    flat.face.hackle = 0.3
  }
  const car = { x: 0, y: 0, z: -40, speed: 0, still: 0, hush: 99, here: true, fx: 0, fz: 1, s: 0, off: 0, along: 1, depth: 5, lens: { x: 0, y: 0, z: 0 } }
  for (let t = 0; t < 4; t += 1 / 60) flat.step(1 / 60, car)
  const gap = flat.quad.gait.period / count
  const shots = []
  const tone = [hex('#33507e'), hex('#28426e')]
  let worst = 0
  for (let k = 0; k < count; k++) {
    for (let t = 0; t < 4; t++) { flat.step(gap / 4, car); worst = Math.max(worst, flat.quad.reach) }
    const q = flat.quad
    const canvas = new Canvas(520, 360, MOODS.mata)
    canvas.sea = -50
    const body = skin(troupe.wolf.hide, q.bones, q)
    const shadow = new Shadow(MOODS.mata.sun, [q.x, 2, q.z], 7, 600)
    const { index } = troupe.wolf.hide
    for (let i = body.first; i < body.first + body.count; i += 3) shadow.triangle([0, 1, 2].flatMap((c) => [0, 1, 2].map((a) => body.p[index[i + c] * 3 + a])))
    canvas.shadow = shadow
    canvas.look([q.x + 9.6, 2.5, q.z - 0.8], [q.x, 1.55, q.z - 0.1], 40)
    const z0 = Math.floor(q.z / 2) * 2
    for (let j = -8; j < 8; j++) for (let i = -8; i < 8; i++) {
      const [x, z] = [i * 2, z0 + j * 2]
      const n = Float32Array.from([0, 1, 0, 0, 1, 0, 0, 1, 0])
      const t = tone[(i + Math.round(z / 2)) & 1]
      canvas.triangle(Float32Array.from([x, 0, z, x, 0, z + 2, x + 2, 0, z + 2]), n, t, [1, 1, 1], 0)
      canvas.triangle(Float32Array.from([x, 0, z, x + 2, 0, z + 2, x + 2, 0, z]), n, t, [1, 1, 1], 0)
    }
    paint(canvas, ...cut(troupe.wolf.hide, body, 0.75), { eyes: 1.2, ember: 0.4, hot: [0.5, 0.78, 1], rim: 0.55 })
    shots.push(await canvas.image())
  }
  await sheet(shots, 4, out)
  console.log(out, 'passada', flat.quad.gait.period.toFixed(2), 'marcha', flat.quad.gait.gear.toFixed(2), 'perna curta', worst.toFixed(2))
}

export async function film(name, out, only) {
  const { Canvas, MOODS, Shadow, hex, sheet } = await import('./dragoes.raster.mjs')
  const { paint, skin } = await import('./mata.film.mjs')
  const { cut } = await import('./mata.lobo.mjs')
  const SCENES = {
    galope: { plan: '9x26', from: 0, when: (w) => w.act === 'shadow' && w.age > 2, count: 12, gap: 0.06, eye: 'side' },
    salto: { plan: '9x26', from: 0, when: (w) => w.act === 'cross' && w.leap.on, count: 12, gap: 0.1, eye: 'side' },
    farol: { plan: '9x26', from: 0, when: (w) => w.act === 'cross' && w.veil < 0.4, count: 16, gap: 0.16, eye: 'chase' },
    desce: { plan: '9x13,0x60', from: 0, when: (w) => w.act === 'come' && w.leap.on, count: 9, gap: 0.12, eye: 'side' },
    ronda: { plan: '9x13,0x60', from: 0, when: (w) => w.act === 'near', count: 12, gap: 2.2, eye: 'car' },
    cheira: { plan: '9x13,0x60', from: 0, when: (w) => w.act === 'smell', count: 9, gap: 0.9, eye: 'close' },
    foge: { plan: '9x13,0x60', from: 0, when: (w) => w.act === 'leave', count: 9, gap: 0.25, eye: 'car' },
    uivo: { plan: '9x26', from: 0, when: (w) => w.act === 'perch', count: 9, gap: 0.75, eye: 'low' }
  }
  const scene = SCENES[name]
  const { wolf, car } = setup(+(only ?? 3))
  const dt = 1 / 60
  let s = scene.from
  let next = Infinity
  const shots = []
  const tone = { a: hex('#27406a'), b: hex('#223a62'), road: hex('#6b5a58') }
  outer: for (const [speed, seconds] of scene.plan.split(',').map((v) => v.split('x').map(Number))) for (let k = 0; k < seconds * 60; k++) {
    s += speed * dt
    drive(car, s, dt, speed < 0 ? -1 : 1)
    wolf.step(dt, car)
    if (next === Infinity && wolf.here && scene.when(wolf)) next = 0
    if (next === Infinity) continue
    next -= dt
    if (next > 0) continue
    next = scene.gap
    const q = wolf.quad
    const canvas = new Canvas(520, 400, MOODS.mata)
    canvas.sea = -50
    const f = [-Math.sin(q.yaw), 0, -Math.cos(q.yaw)]
    const r = [Math.cos(q.yaw), 0, -Math.sin(q.yaw)]
    const at = [q.x, q.y + 1.8, q.z]
    const eye = scene.eye === 'chase' ? [car.x - car.fx * 7.5, car.y + 3.6, car.z - car.fz * 7.5] : scene.eye === 'side' ? at.map((v, i) => v + r[i] * 11 + f[i] * 1.5 + (i === 1 ? 1.2 : 0)) : scene.eye === 'low' ? [car.x, car.y + 3, car.z] : scene.eye === 'close' ? [car.x - car.fz * 5.5 + car.fx * 4, car.y + 2.2, car.z + car.fx * 5.5 + car.fz * 4] : [car.x - car.fx * 7, car.y + 4.2, car.z - car.fz * 7]
    const look = scene.eye === 'chase' ? [car.x + car.fx * 6, car.y + 1.9, car.z + car.fz * 6] : scene.eye === 'side' || scene.eye === 'low' ? at : scene.eye === 'close' ? [car.x + car.fx * 3.6, car.y + 1, car.z + car.fz * 3.6] : lerpTo([car.x, car.y + 1, car.z], at, 0.6)
    const body = skin(troupe.wolf.hide, q.bones, q)
    const shadow = new Shadow(MOODS.mata.sun, [q.x, q.y + 2, q.z], 8, 600)
    const { index } = troupe.wolf.hide
    for (let i = body.first; i < body.first + body.count; i += 3) shadow.triangle([0, 1, 2].flatMap((c) => [0, 1, 2].map((a) => body.p[index[i + c] * 3 + a])))
    canvas.shadow = shadow
    canvas.look(eye, look, scene.eye === 'low' ? 20 : scene.eye === 'chase' ? 52 : 40)
    if (scene.eye === 'chase') land(canvas, hex, car.x + car.fx * 14, car.z + car.fz * 14, 64, 1, tone)
    else land(canvas, hex, q.x, q.z, 44, 1, tone)
    box(canvas, hex('#c0392b'), car.x, car.y + 0.1, car.z, car.fx, car.fz, [0.95, 0.5, 1.9])
    if (wolf.veil < 0.8) paint(canvas, ...cut(troupe.wolf.hide, body, 0.75), { eyes: 1.2, ember: wolf.heat, hot: [0.5, 0.78, 1], rim: 0.4 })
    shots.push(await canvas.image())
    if (shots.length >= scene.count) break outer
  }
  if (!shots.length) return console.log('nada')
  await sheet(shots, name === 'galope' || name === 'salto' || name === 'ronda' || name === 'farol' ? 4 : 3, out)
  console.log(out, shots.length)
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('dev/mata.ronda.mjs')) {
  if (process.argv[2] === 'esteira') {
    await track(+process.argv[3], process.argv[4], +(process.argv[5] ?? 12))
    process.exit(0)
  }
  if (process.argv[2] === 'film') {
    await film(process.argv[3], process.argv[4], process.argv[5])
    process.exit(0)
  }
  const plan = (process.argv[2] ?? '10x40,0x45,10x30').split(',').map((v) => v.split('x').map(Number))
  const { wolf, car, heard } = setup(+(process.argv[3] ?? 3))
  const dt = 1 / 60
  let s = +(process.argv[4] ?? 0)
  let t = 0
  let was = ''
  let worst = { room: 9, slide: 0, reach: 0, jump: 0 }
  const paw = new Float32Array(12)
  let bx = 0, by = 0, bz = 0
  for (const [speed, seconds] of plan) for (let k = 0; k < seconds * 60; k++, t += dt) {
    s += speed * dt
    drive(car, s, dt, speed < 0 ? -1 : 1)
    wolf.step(dt, car)
    const q = wolf.quad
    const key = `${wolf.act}${wolf.hide ? ' some' : ''}${wolf.leap.on ? ' salto' : ''}`
    if (key !== was) console.log(t.toFixed(1).padStart(6), 'carro s', car.s.toFixed(0).padStart(4), car.speed.toFixed(0), '|', key.padEnd(14), 'lobo', q.x.toFixed(1), q.y.toFixed(1), q.z.toFixed(1), 'v', q.speed.toFixed(1), 'veu', wolf.veil.toFixed(2), 'dist', Math.hypot(q.x - car.x, q.z - car.z).toFixed(1), heard.splice(0).join(' '))
    was = key
    if (wolf.here && wolf.veil < 0.9) {
      const g = q.gait
      const move = Math.hypot(q.x - bx, q.y - by, q.z - bz)
      if (k && move < 3 && move > worst.jump) worst.jump = move
      if (!wolf.leap.on) {
        if (wolf.act !== 'perch') worst.room = Math.min(worst.room, forest.wild.room(q.x, q.z))
        worst.reach = Math.max(worst.reach, q.reach)
        if (process.env.PERNA && q.reach > 0.25) console.log('   perna', t.toFixed(2), key, 'v', q.speed.toFixed(1), 'falta', q.reach.toFixed(2), 'ar', [...g.air].map((v) => v.toFixed(2)).join(' '), 'dy', [0, 1, 2, 3].map((i) => (g.y[i] - q.y).toFixed(2)).join(' '), 'dist', [0, 1, 2, 3].map((i) => Math.hypot(g.x[i] - q.x, g.z[i] - q.z).toFixed(1)).join(' '), 'giro', q.spin.toFixed(1))
        for (let i = 0; i < 4; i++) if (g.air[i] === 0 && paw[i * 3 + 1] === g.y[i]) worst.slide = Math.max(worst.slide, Math.hypot(g.x[i] - paw[i * 3], g.z[i] - paw[i * 3 + 2]))
      }
      for (let i = 0; i < 4; i++) { paw[i * 3] = g.x[i]; paw[i * 3 + 1] = g.y[i]; paw[i * 3 + 2] = g.z[i] }
    }
    bx = q.x; by = q.y; bz = q.z
  }
  console.log(JSON.stringify(worst))
}
