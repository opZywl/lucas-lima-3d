import './dragoes.hook.mjs'
const { Canvas, MOODS, Shadow, hex, sheet } = await import('./dragoes.raster.mjs')
const { links, paint, skin, troupe } = await import('./mata.film.mjs')
const { Quad } = await import('../src/gloam/skin/quad.ts')
const { WOLF } = await import('../src/gloam/wolf/build.ts')
const { Face } = await import('../src/gloam/wolf/face.ts')
const { seeded } = await import('../src/wings/math.ts')

const TOP = 3.2
const lumps = (a, k) => 1 + 0.16 * Math.sin(a * 3 + k * 1.7) + 0.09 * Math.sin(a * 7 - k * 2.3) + 0.05 * Math.sin(a * 13 + k)

function rock(canvas) {
  const rings = [[0, TOP], [1.7, TOP + 0.02], [2.9, TOP - 0.12], [3.7, TOP - 0.9], [4.3, TOP - 2.1], [5.4, TOP - 3.2], [7.5, -0.6]]
  const spot = ([r, y], a, k) => [Math.cos(a) * r * lumps(a, k) * 1.15, y + 0.12 * Math.sin(a * 5 + k * 3) * (r > 2 ? 1 : 0), Math.sin(a) * r * lumps(a, k)]
  const n = 26
  const face = (a, b, c) => {
    const u = b.map((v, i) => v - a[i])
    const w = c.map((v, i) => v - a[i])
    const m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
    canvas.triangle(Float32Array.from([...a, ...b, ...c]), Float32Array.from([...m, ...m, ...m]), hex('#2c2f5c'), [1, 1, 1], 0)
  }
  for (let k = 0; k < rings.length - 1; k++)
    for (let i = 0; i < n; i++) {
      const [a0, a1] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2]
      const [a, b, c, d] = [spot(rings[k], a0, k), spot(rings[k], a1, k), spot(rings[k + 1], a1, k + 1), spot(rings[k + 1], a0, k + 1)]
      face(a, b, c)
      face(a, c, d)
    }
}

function moon(canvas, eye, look, size, off = [0, 0]) {
  const f = look.map((v, i) => v - eye[i])
  const long = Math.hypot(...f)
  const d = f.map((v) => v / long)
  const r = [-d[2], 0, d[0]].map((v, _, a) => v / Math.hypot(...a))
  const u = [r[1] * d[2] - r[2] * d[1], r[2] * d[0] - r[0] * d[2], r[0] * d[1] - r[1] * d[0]]
  const at = eye.map((v, i) => v + d[i] * 90 + r[i] * off[0] + u[i] * off[1])
  const spot = (a, k) => at.map((v, i) => v + (r[i] * Math.cos(a) + u[i] * Math.sin(a)) * size * k)
  for (let i = 0; i < 64; i++) {
    const [a, b] = [(i / 64) * Math.PI * 2, ((i + 1) / 64) * Math.PI * 2]
    const m = d.map((v) => -v)
    canvas.triangle(Float32Array.from([...at, ...spot(b, 1), ...spot(a, 1)]), Float32Array.from([...m, ...m, ...m]), hex('#e8f0ff'), [1, 1, 1], 1.1, 1)
  }
}

export function pose(set, { ground = () => 0, seconds = 3, yaw = 0 } = {}) {
  const quad = new Quad(troupe.wolf.cast, WOLF, ground)
  const face = new Face(quad, seeded(4))
  quad.place(0, 0, yaw)
  const tail = [1, 2, 3, 4, 5].map((k) => quad.bones.at(`tail${k}`))
  for (let t = 0; t < seconds; t += 1 / 60) {
    set(quad, face, t)
    quad.trunk(1 / 60)
    const { drop = 0, side = 0 } = set
    tail.forEach((bone, k) => quad.bones.spin(bone, side * 0.2, (quad.brush ?? 0) * [0.7, 0.5, 0.3, 0.1, -0.1][k], 0))
    face.step(1 / 60)
    quad.bones.solve(3)
    quad.legs(1 / 60)
  }
  return { quad, face }
}

const STAND = (quad, face) => { face.face(0.12, 0); face.rise = -0.12; face.hackle = 0.3; face.ears = 0.7; quad.chest = -0.04; quad.hips = 0 }
const HOWL = (quad, face) => { face.face(0.05, 1.25); face.rise = 0.42; face.jaw = 0.32; face.ears = -0.75; face.lid = 0.85; face.hackle = 0.25; quad.brush = -0.4 }
const GROWL = (quad, face) => { face.face(0.0, 0.1); face.rise = -0.34; face.snarl = 1; face.jaw = 0.34; face.ears = -1; face.hackle = 1; quad.chest = -0.42; quad.hips = -0.2; quad.brush = 0.9; quad.stiff = 12 }
const CALM = (quad, face) => { face.face(0, 0.02); face.rise = 0.2; face.hackle = 0.12; face.ears = 0.8 }

export function cut(hide, body, k) {
  const { index } = hide
  const n = body.count
  const out = { p: new Float32Array(n * 3), q: new Float32Array(n * 3), first: 0, count: n }
  const wear = { ...hide, index: Uint32Array.from({ length: n }, (_, i) => i) }
  for (const [name, wide] of [['position', 3], ['normal', 3], ['color', 4], ['tie', 4], ['lit', 2]]) {
    const to = (wear[name] = new Float32Array(n * wide))
    for (let i = 0; i < n; i++) for (let c = 0; c < wide; c++) to[i * wide + c] = hide[name][index[body.first + i] * wide + c]
  }
  for (let i = 0; i < n; i += 3) {
    const t = [0, 1, 2].map((c) => index[body.first + i + c] * 3)
    const [a, b, c] = t.map((o) => [body.p[o], body.p[o + 1], body.p[o + 2]])
    const u = b.map((v, j) => v - a[j])
    const w = c.map((v, j) => v - a[j])
    const m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
    const long = Math.hypot(...m) || 1
    t.forEach((o, c) => {
      for (let j = 0; j < 3; j++) {
        out.p[(i + c) * 3 + j] = body.p[o + j]
        out.q[(i + c) * 3 + j] = body.q[o + j] * (1 - k) + (m[j] / long) * k
      }
    })
  }
  return [wear, out]
}

async function shot(set, { eye, look, fov = 34, mood = 'mata', size = [660, 520], disc = 0, off, stone = true, eyes = 1.1, rim = 0.35, ember = 0.7, yaw = 0, facet = 0.75 }) {
  const { quad } = pose(set, { ground: () => (stone ? TOP : 0), yaw })
  const canvas = new Canvas(...size, MOODS[mood])
  canvas.sea = 0
  canvas.floor = hex('#24305a', 0.7)
  const body = skin(troupe.wolf.hide, quad.bones, quad)
  const shadow = new Shadow(MOODS[mood].sun, [0, quad.y + 2, 0], 8, 700)
  const { index } = troupe.wolf.hide
  for (let i = body.first; i < body.first + body.count; i += 3) shadow.triangle([0, 1, 2].flatMap((c) => [0, 1, 2].map((a) => body.p[index[i + c] * 3 + a])))
  canvas.shadow = shadow
  canvas.look(eye, look, fov)
  const own = facet ? cut(troupe.wolf.hide, body, facet) : [troupe.wolf.hide, body]
  if (disc) moon(canvas, eye, look, disc, off)
  if (stone) rock(canvas)
  paint(canvas, ...own, { eyes, ember, hot: [0.5, 0.78, 1], rim })
  return canvas.image()
}

MOODS.lua = { ...MOODS.mata, light: hex('#9db8ff', 0.7), sun: [0.1, 0.42, 0.9].map((v) => v / Math.hypot(0.1, 0.42, 0.9)), top: hex('#0b1350'), line: hex('#3c4fae'), thin: 0.0006 }

if (process.argv[1]?.replaceAll('\\', '/').endsWith('dev/mata.lobo.mjs')) {
  const [out = 'notes/mata/ver/lobo.jpg', which = 'lua,uivo,rosnar,calmo,lado,alto'] = process.argv.slice(2)
  const side = { eye: [-15, 3.4, -0.8], look: [0, 5.0, -0.2], fov: 32, disc: 21, off: [0, 3], mood: 'lua', eyes: 1.3 }
  const VIEWS = {
    lua: [STAND, side],
    uivo: [HOWL, { ...side, look: [0, 5.5, -0.4] }],
    ronda: [GROWL, side],
    rosnar: [GROWL, { eye: [0.5, 1.75, -7.6], look: [0, 2.05, -1.6], fov: 34, stone: false }],
    perto: [GROWL, { eye: [0.75, 2.2, -5.2], look: [0, 2.2, -2.6], fov: 34, stone: false }],
    calmo: [CALM, { eye: [0.4, 2.6, -8.0], look: [0, 2.3, -1.6], fov: 34, stone: false }],
    rosto: [CALM, { eye: [1.7, 3.1, -5.2], look: [0.05, 2.85, -2.6], fov: 32, stone: false }],
    lado: [STAND, { eye: [10.5, 2.4, -3.2], look: [0, 1.95, 0.2], fov: 36, stone: false }],
    alto: [STAND, { eye: [-6, 6, 8], look: [0, 1.9, 0.2], fov: 38, stone: false }]
  }
  const shots = []
  for (const name of which.split(',')) shots.push(await shot(...VIEWS[name]))
  await sheet(shots, Math.min(3, shots.length), out)
}
