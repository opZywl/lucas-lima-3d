import './dragoes.hook.mjs'
import fs from 'node:fs'
const { Canvas, MOODS, hex, sheet } = await import('./dragoes.raster.mjs')

const { openPack } = await import('../src/ether/pack.ts')
const { Stag } = await import('../src/ether/stag/stag.ts')
const { LEVEL } = await import('../src/ether/stag/plan.ts')

export const openStag = async () => {
  const raw = fs.readFileSync('public/assets/ether/stag.bin')
  const pack = await openPack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
  return { pack, stag: new Stag(pack.bones) }
}

const p = new Float64Array(9)
const n = new Float64Array(9)
const ao = [1, 1, 1]

export function skinned(pack, level, bones, swell = 0) {
  const { position, normal, skin, coat, vertices } = pack.levels[level]
  const at = new Float32Array(vertices * 3)
  const up = new Float32Array(vertices * 3)
  const k = pack.span / 32767
  const { rows } = bones
  for (let i = 0; i < vertices; i++) {
    const w = skin[i * 4 + 2] / 255
    const fat = (coat[i * 4 + 2] / 255) * swell
    const v = [0, 1, 2].map((c) => position[i * 4 + c] * k + (normal[i * 4 + c] / 127) * fat)
    const m = [0, 1, 2].map((c) => normal[i * 4 + c] / 127)
    for (const [bone, share] of [[skin[i * 4], w], [skin[i * 4 + 1], 1 - w]]) {
      if (!share) continue
      const o = bone * 12
      for (let c = 0; c < 3; c++) {
        const r = o + c * 4
        at[i * 3 + c] += share * (rows[r] * v[0] + rows[r + 1] * v[1] + rows[r + 2] * v[2] + rows[r + 3])
        up[i * 3 + c] += share * (rows[r] * m[0] + rows[r + 1] * m[1] + rows[r + 2] * m[2])
      }
    }
  }
  return { at, up }
}

export function paint(canvas, pack, level, bones, swell = 0) {
  const { at, up } = skinned(pack, level, bones, swell)
  const { index, dye, coat } = pack.levels[level]
  const night = hex('#3a4fb4')
  for (let i = 0; i < index.length; i += 3) {
    let glow = 0
    const tone = [0, 0, 0]
    for (let c = 0; c < 3; c++) {
      const v = index[i + c]
      for (let k = 0; k < 3; k++) {
        p[c * 3 + k] = at[v * 3 + k]
        n[c * 3 + k] = up[v * 3 + k]
        const own = coat[v * 4] > 200 ? night[k] : coat[v * 4] > 80 ? [0.9, 0.5, 0.15][k] : (dye[v * 4 + k] / 255) ** 2
        tone[k] += own / 3
      }
      glow += dye[v * 4 + 3] / 255 / 3
    }
    canvas.triangle(p, n, tone, ao, glow * 0.4, coat[index[i] * 4] > 200 ? 0 : 1)
  }
}

const deck = JSON.parse(fs.readFileSync('shared/layout.json', 'utf8')).rails[0].points.slice(74, 110)
const slab = (canvas, wide, low, high, tone) => {
  const side = deck.map(([x, , z], i) => {
    const [a, b] = [deck[Math.max(i - 1, 0)], deck[Math.min(i + 1, deck.length - 1)]]
    const long = Math.hypot(b[0] - a[0], b[2] - a[2])
    return [x, z, (-(b[2] - a[2]) / long) * wide, ((b[0] - a[0]) / long) * wide]
  })
  const quad = (a, b, c, d, n) => {
    for (const t of [[a, b, c], [a, c, d]]) canvas.triangle(Float64Array.from(t.flat()), Float64Array.from([...n, ...n, ...n]), tone, ao, 0, 0)
  }
  for (let i = 0; i < side.length - 1; i++) {
    const [[ax, az, au, av], [bx, bz, bu, bv]] = [side[i], side[i + 1]]
    quad([ax - au, high, az - av], [bx - bu, high, bz - bv], [bx + bu, high, bz + bv], [ax + au, high, az + av], [0, 1, 0])
    for (const k of [-1, 1]) quad([ax + au * k, low, az + av * k], [bx + bu * k, low, bz + bv * k], [bx + bu * k, high, bz + bv * k], [ax + au * k, high, az + av * k], [(au * k) / wide, 0, (av * k) / wide])
  }
}
export const viaduct = (canvas) => {
  slab(canvas, 3, 22.6, 25, hex('#6f7fb8'))
  slab(canvas, 1.5, 25.8, 29.4, hex('#8a3b46'))
}

const VIEWS = {
  salto: () => [[176, 24, 74], [226, 34, 112], 50],
  chega: () => [[187.5, 23.5, -1.5], [225, 40, 110], 30],
  poca: () => [[262, 19, 150], [226, 33, 116], 54],
  side: (h) => [[h.x + 62 * Math.cos(h.yaw), LEVEL + 20, h.z - 62 * Math.sin(h.yaw)], [h.x, LEVEL + 19, h.z], 42],
  front: (h) => [[h.x - 60 * Math.sin(h.yaw) + 14 * Math.cos(h.yaw), LEVEL + 12, h.z - 60 * Math.cos(h.yaw) - 14 * Math.sin(h.yaw)], [h.x, LEVEL + 20, h.z], 42],
  three: (h) => [[h.x - 48 * Math.sin(h.yaw - 0.7), LEVEL + 7, h.z - 48 * Math.cos(h.yaw - 0.7)], [h.x, LEVEL + 20, h.z], 50],
  vista: () => [[186, 24, -6], [205, 38, 60], 56],
  low: (h) => [[h.x + 26 * Math.cos(h.yaw), LEVEL + 2.4, h.z - 26 * Math.sin(h.yaw)], [h.x, LEVEL + 9, h.z], 55]
}

const main = process.argv[1]?.replaceAll('\\', '/').endsWith('dev/eter.film.mjs')
if (main) {
  const [act = 'walk', view = 'side', from = '0', gap = '0.4', count = '12', columns = '4', out = 'notes/eter/film.jpg', level = '1'] = process.argv.slice(2)
  const { pack, stag } = await openStag()
  if (process.env.LOOK) {
    const [x, y, z] = process.env.LOOK.split(',').map(Number)
    Object.assign(stag.sense, { x, y, z, near: true })
  }
  const dt = 1 / 60
  const [name, stand] = act.split(':')
  if (stand) {
    for (let i = 0; i < 60 * 9; i++) stag.step(dt)
    stag.path.route = 'tour'
    stag.path.along = stag.path.stands[stand]
    stag.path.at(0, stag.here)
    stag.feet.ahead.fill(0)
    stag.feet.stand(stag.here)
    stag.force(name)
  } else if (act !== 'raise') {
    for (let i = 0; i < 60 * 9; i++) stag.step(dt)
    stag.force(act)
  }
  for (let t = 0; t < Number(from); t += dt) stag.step(dt)
  const images = []
  const mood = { ...MOODS.noite, thin: 0.0002, light: hex('#dfe6ff', 1), sea: hex('#20407c') }
  for (let k = 0; k < Number(count); k++) {
    const canvas = new Canvas(view === 'vista' || stand ? 560 : 440, 360, mood)
    canvas.sea = LEVEL
    canvas.look(...VIEWS[view](stag.here))
    if (stand) viaduct(canvas)
    paint(canvas, pack, Number(level), stag.bones, 0.25 * Math.sin(stag.breath * Math.PI * 2))
    images.push(await canvas.image())
    for (let t = 0; t < Number(gap) - 1e-6; t += dt) stag.step(dt)
  }
  await sheet(images, Number(columns), out)
  console.log(out, stag.act, stag.speed.toFixed(2), stag.limbs.map((l) => l.short.toFixed(2)).join(' '))
}
