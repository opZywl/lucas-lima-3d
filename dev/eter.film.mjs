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

const VIEWS = {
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
  if (act !== 'raise') {
    for (let i = 0; i < 60 * 9; i++) stag.step(dt)
    stag.force(act)
  }
  for (let t = 0; t < Number(from); t += dt) stag.step(dt)
  const images = []
  const mood = { ...MOODS.noite, thin: 0.0002, light: hex('#dfe6ff', 1), sea: hex('#20407c') }
  for (let k = 0; k < Number(count); k++) {
    const canvas = new Canvas(view === 'vista' ? 640 : 440, 360, mood)
    canvas.sea = LEVEL
    canvas.look(...VIEWS[view](stag.here))
    paint(canvas, pack, Number(level), stag.bones, 0.25 * Math.sin(stag.breath * Math.PI * 2))
    images.push(await canvas.image())
    for (let t = 0; t < Number(gap) - 1e-6; t += dt) stag.step(dt)
  }
  await sheet(images, Number(columns), out)
  console.log(out, stag.act, stag.speed.toFixed(2), stag.limbs.map((l) => l.short.toFixed(2)).join(' '))
}
