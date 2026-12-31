import './dragoes.hook.mjs'
globalThis.self ??= globalThis
const { regionOf, triangles } = await import('./fisica.glb.mjs')
const { readTrees } = await import('./balao.ceiling.mjs')
const { Canvas, MOODS, hex, sheet } = await import('./dragoes.raster.mjs')
const { PAINTS } = await import('../src/core/palette.ts')
const { packs } = await import('./voo.air.mjs')
const { attitude, rotate } = await import('../src/wings/math.ts')
const { drapeOf, paintRug } = await import('./voo.pano.mjs')

const NIGHT = { ...MOODS.noite, top: hex('#141a66'), line: hex('#6a4fc0'), sea: hex('#2a3f9c'), haze: hex('#4a48b0'), thin: 0.0012 }
const MOON = [0.643 * Math.cos(0.349), Math.sin(0.349), 0.766 * Math.cos(0.349)]
const LAKE = 15.06
const FLOORS = { grass: '#3f9a6a', dirt: '#8a6a9a', stone: '#8f86c8', wood: '#a8734a', sand: '#c9b0c0', wetsand: '#a08ab0', mud: '#6a5a84', asphalt: '#5a5490', snow: '#cfd8ff', water: '#2a3f9c' }
const ONE = new Float32Array([1, 1, 1])

export function openSet(ground, { x: cx, z: cz, radius }) {
  const cells = new Map()
  const GRID = 24
  const push = (c, tone, glow = 0) => {
    const [ux, uy, uz, vx, vy, vz] = [c[3] - c[0], c[4] - c[1], c[5] - c[2], c[6] - c[0], c[7] - c[1], c[8] - c[2]]
    let [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    const size = Math.hypot(nx, ny, nz) || 1
    nx /= size
    ny /= size
    nz /= size
    const key = Math.floor(c[0] / GRID) * 1000 + Math.floor(c[2] / GRID)
    let list = cells.get(key)
    if (!list) cells.set(key, (list = []))
    list.push([Float32Array.from(c), Float32Array.of(nx, ny, nz, nx, ny, nz, nx, ny, nz), tone, glow])
  }
  const near = (x, z) => Math.hypot(x - cx, z - cz) < radius
  const dyes = new Map()
  const dye = (material) => {
    const name = material.split('.')[0]
    if (!dyes.has(name)) {
      const paint = PAINTS[name] ?? PAINTS[name.replace(/_\d+$/, '')]
      const lit = /glow|light|lamp|window|flame|fire|neon|bulb/.test(name)
      const h = [...name].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7)
      dyes.set(name, [hex(paint?.[0] ?? (lit ? '#ffc46a' : ['#6a58b8', '#8a6fd0', '#4f5fc0', '#b0a0e0', '#5a7fc0'][h % 5])), lit ? 1.6 : 0])
    }
    return dyes.get(name)
  }
  for (const region of ['caminhos', ...packs]) triangles(region, regionOf(region).instances ?? {}, (kind, name, material) => dye(material), (c, [tone, glow]) => near(c[0], c[2]) && push(c, tone, glow))
  const cell = 5
  const h = (x, z) => ground.height(x, z)
  for (let x = cx - radius; x < cx + radius; x += cell) for (let z = cz - radius; z < cz + radius; z += cell) {
    if (!near(x, z) || Math.max(h(x, z), h(x + cell, z), h(x, z + cell), h(x + cell, z + cell)) < LAKE - 0.4) continue
    const tone = hex(FLOORS[ground.surface(x, z)] ?? FLOORS.grass)
    push([x, h(x, z), z, x, h(x, z + cell), z + cell, x + cell, h(x + cell, z + cell), z + cell], tone)
    push([x, h(x, z), z, x + cell, h(x + cell, z + cell), z + cell, x + cell, h(x + cell, z), z], tone)
  }
  const LEAVES = ['#2f7f86', '#3f5fb0', '#5a4fb8', '#2f8f6a'].map((v) => hex(v))
  for (const { x, z, tall, wide, trunk } of readTrees()) {
    if (!near(x, z)) continue
    const y = h(x, z)
    const tone = LEAVES[Math.abs(Math.round(x * 7 + z * 13)) % LEAVES.length]
    const ring = (r, up) => Array.from({ length: 6 }, (_, i) => [x + Math.cos((i / 6) * 6.283) * r, y + up, z + Math.sin((i / 6) * 6.283) * r])
    const [low, high, a, b] = [ring(trunk, 0), ring(trunk, tall * 0.4), ring(wide * 0.8, tall * 0.35), ring(wide, tall * 0.6)]
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6
      push([...low[i], ...high[j], ...low[j]], hex('#6a4a7a'))
      push([...low[i], ...high[i], ...high[j]], hex('#6a4a7a'))
      push([...a[i], ...b[j], ...a[j]], tone)
      push([...a[i], ...b[i], ...b[j]], tone)
      push([...b[i], x, y + tall, z, ...b[j]], tone)
      push([...a[j], x, y + tall * 0.33, z, ...a[i]], tone)
    }
  }
  return { cells, GRID }
}

export function paintSky(canvas) {
  const { width, height, color, camera } = canvas
  const e = camera.matrixWorld.elements
  const tall = Math.tan((camera.fov * Math.PI) / 360)
  const wide = tall * camera.aspect
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const v = (1 - (2 * (y + 0.5)) / height) * tall
    const u = ((2 * (x + 0.5)) / width - 1) * wide
    const d = [0, 1, 2].map((k) => e[k] * u + e[4 + k] * v - e[8 + k])
    const n = Math.hypot(...d)
    const c = (d[0] * MOON[0] + d[1] * MOON[1] + d[2] * MOON[2]) / n
    const angle = Math.acos(Math.min(1, c))
    if (angle > 0.4 || canvas.depth[y * width + x] < Infinity) continue
    const o = (y * width + x) * 3
    const glow = angle < 0.0785 ? 1 : 0.35 * Math.exp(-(angle - 0.0785) * 9)
    const tone = [1, 0.93, 0.78]
    for (let k = 0; k < 3; k++) color[o + k] = color[o + k] * (1 - glow) + tone[k] * glow
  }
}

export function paintSet(canvas, { cells, GRID }, eye, far = 420) {
  const { camera } = canvas
  const e = camera.matrixWorld.elements
  const [fx, fz] = [-e[8], -e[10]]
  const flat = Math.hypot(fx, fz) || 1
  for (const [key, list] of cells) {
    const kx = Math.round(key / 1000)
    const kz = key - kx * 1000
    const x = (kx + 0.5) * GRID - eye[0]
    const z = (kz + 0.5) * GRID - eye[2]
    const ahead = (x * fx + z * fz) / flat
    if (ahead < -GRID || Math.hypot(x, z) > far) continue
    const side = Math.abs(x * fz - z * fx) / flat
    if (side > (ahead + GRID) * 1.15 + GRID) continue
    for (const [p, n, tone, glow] of list) canvas.triangle(p, n, tone, ONE, glow, 1)
  }
}

const BOXES = [
  ['#ff5a3c', [-0.95, 0.5, -2.1], [0.95, 1.05, 2.1]],
  ['#ff5a3c', [-0.85, 1.05, -0.9], [0.85, 1.75, 0.6]],
  ['#8fe0ff', [-0.8, 1.15, -1], [0.8, 1.6, -0.88]],
  ['#ffd84a', [-0.7, 1.75, -0.7], [0.7, 2.05, 0.4]],
  ['#3a2f66', [-1.05, 0, -1.75], [-0.7, 0.75, -1]],
  ['#3a2f66', [0.7, 0, -1.75], [1.05, 0.75, -1]],
  ['#3a2f66', [-1.05, 0, 0.95], [-0.7, 0.75, 1.7]],
  ['#3a2f66', [0.7, 0, 0.95], [1.05, 0.75, 1.7]],
  ['#fff2b0', [-0.8, 0.7, -2.16], [-0.45, 0.95, -2.09]],
  ['#fff2b0', [0.45, 0.7, -2.16], [0.8, 0.95, -2.09]]
]
const FACES = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
export function paintTruck(canvas, at, q) {
  for (const [tone, low, high] of BOXES) {
    const spots = Array.from({ length: 8 }, (_, i) => {
      const out = [0, 0, 0]
      rotate(q, 0, i & 4 ? high[0] : low[0], i & 2 ? high[1] : low[1], i & 1 ? high[2] : low[2], out, 0)
      return out.map((v, k) => v + at[k])
    })
    for (const [a, b, c, d] of FACES) for (const [i, j, k] of [[a, b, c], [a, c, d]]) {
      const p = Float32Array.from([...spots[i], ...spots[j], ...spots[k]])
      const [ux, uy, uz, vx, vy, vz] = [p[3] - p[0], p[4] - p[1], p[5] - p[2], p[6] - p[0], p[7] - p[1], p[8] - p[2]]
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
      const mid = [0, 1, 2].map((m) => (p[m] + p[3 + m] + p[6 + m]) / 3 - at[m] - (m === 1 ? 0.9 : 0))
      const flip = n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0 ? -1 : 1
      const size = (Math.hypot(...n) || 1) * flip
      const m = n.map((v) => v / size)
      canvas.triangle(p, Float32Array.from([...m, ...m, ...m]), hex(tone), ONE, tone === '#fff2b0' ? 2 : 0.12, 1)
    }
  }
}

export { Canvas, NIGHT, attitude, drapeOf, hex, paintRug, sheet }
