import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { slot } from '../tools/lock.mjs'
import { BOARD, Projection, TOP, VIEW } from '../src/ui/map/projection.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i < 0 ? fallback : (args[i + 1] ?? true)
}
const draft = args.includes('--rascunho')
const only = flag('so', 'top,view').split(',').filter((name) => name in { top: 1, view: 1 })
const deliverOnly = args.includes('--entregar')
const out = path.resolve(root, flag('para', 'notes/mapa/cru'))
const start = Date.now()
const lap = (name) => console.log(`${((Date.now() - start) / 1000).toFixed(1)}s ${name}`)

const PLANS = {
  top: { sheet: TOP, pixels: draft ? 1440 : 2160, columns: 6, rows: 6 },
  view: { sheet: VIEW, pixels: draft ? 1440 : 3072, columns: 6, rows: 5 }
}
const FINE = draft ? 1 : 2
const LOOK = { top: { ink: 0.7, twig: 0.18 }, view: { ink: 0.8, twig: 0.22 } }
const MARGIN = 8
const BLOCK = 8
const ODD = 30
const CELL = 48
const OTHER = 120
const LANDMARKS = {
  view: [
    { name: 'arvore', x: 0, z: -330, reach: 11, tall: 40, times: 2 },
    { name: 'farol', x: 240, z: 342, reach: 9, tall: 40, times: 2 },
    { name: 'roda', x: -41.9, z: -94.1, reach: 13.5, tall: 29, times: 1.5 },
    { name: 'barca', x: -545, z: -189, reach: 26, tall: 34, times: 1.4 }
  ],
  top: [
    { name: 'arvore', x: 0, z: -330, reach: 11, tall: 40, times: 1.6 },
    { name: 'farol', x: 240, z: 342, reach: 9, tall: 40, times: 1.8 },
    { name: 'barca', x: -545, z: -189, reach: 26, tall: 34, times: 1.4 }
  ]
}
const OUTLINE = [38, 27, 66]
const TERRAIN = path.join(root, 'public/assets/terrain')
const ISLAND = { ...TOP, west: -512, east: 512, north: -512, south: 512 }
const COPIES = {
  top: [
    { file: 'map_top.webp', width: 2160, weight: 450 },
    { file: 'map_top_small.webp', width: 1200, weight: 190 },
    { file: 'map.webp', width: 1024, weight: 190, cut: ISLAND }
  ],
  view: [
    { file: 'map_view.webp', width: 3072, weight: 900 },
    { file: 'map_view_small.webp', width: 1664, weight: 380 },
    { file: 'map_board.webp', width: 1024, weight: 130, cut: BOARD }
  ]
}

const room = async () => {
  for (let i = 0; os.freemem() < 2.5e9; i++) {
    if (!i) console.log(`esperando memoria: ${(os.freemem() / 1e9).toFixed(1)} GB livres`)
    if (i > 300) throw new Error('sem memoria livre')
    await new Promise((done) => setTimeout(done, 1500))
  }
}

async function enlarged(tab, name, { times, ...cut }, scale, width, height) {
  const density = scale * times
  const shot = await tab.evaluate(([name, cut, density, look]) => window.__studio.cut(name, cut, density, look), [name, cut, density * FINE, { ...LOOK[name], reach: FINE }])
  const [photo, mask] = await Promise.all([shot.colour, shot.mask].map((data) => sharp(Buffer.from(data, 'base64')).removeAlpha().raw().toBuffer({ resolveWithObject: true })))
  const { width: columns, height: rows } = photo.info
  const raw = Buffer.alloc(columns * rows * 4)
  for (let i = 0; i < columns * rows; i++) {
    const own = mask.data[i * 3] > 127
    for (let c = 0; c < 3; c++) raw[i * 4 + c] = own ? photo.data[i * 3 + c] : OUTLINE[c]
    raw[i * 4 + 3] = own ? 255 : mask.data[i * 3 + 1]
  }
  const wide = Math.round(columns / FINE)
  const high = Math.round(rows / FINE)
  const input = await sharp(raw, { raw: { width: columns, height: rows, channels: 4 } }).resize(wide, high, { kernel: 'lanczos3' }).png().toBuffer()
  if (args.includes('--recortes')) fs.writeFileSync(path.join(out, `${name}_${cut.name}.png`), input)
  return { input, left: Math.round(shot.base[0] * width - shot.foot[0] * density), top: Math.round(shot.base[1] * height - shot.foot[1] * density) }
}

const listed = (spots, near) => {
  const apart = spots.filter(([x, z], i) => !spots.slice(0, i).some(([u, v]) => Math.hypot(u - x, v - z) < near))
  return apart.slice(0, 14).map((spot) => spot.join(',')).join(' ')
}

const spotter = ({ sheet: { west, north }, sin }, scale) => (x, y) => [Math.round(x / scale + west), Math.round((y / scale + north) / sin)]

async function changes(file, fresh, spot) {
  if (!fs.existsSync(file)) return 'primeira vez'
  const [old, now] = await Promise.all([file, fresh].map((source) => sharp(source).removeAlpha().raw().toBuffer({ resolveWithObject: true })))
  const { width, height } = now.info
  if (old.info.width !== width || old.info.height !== height) return 'outro tamanho'
  const spots = []
  for (let y = 0; y + CELL <= height; y += CELL) {
    for (let x = 0; x + CELL <= width; x += CELL) {
      let many = 0
      for (let n = 0; n < CELL * CELL; n++) {
        const at = ((y + Math.floor(n / CELL)) * width + x + (n % CELL)) * 3
        if (Math.abs(old.data[at] - now.data[at]) + Math.abs(old.data[at + 1] - now.data[at + 1]) + Math.abs(old.data[at + 2] - now.data[at + 2]) > OTHER) many++
      }
      if (many > CELL * CELL * 0.15) spots.push(spot(x + CELL / 2, y + CELL / 2))
    }
  }
  return spots.length ? `mudou perto de ${listed(spots, 40)}` : 'igual a ultima vez'
}

function seams(plates, spot) {
  const spots = []
  plates.forEach((a, i) => {
    for (const b of plates.slice(i + 1)) {
      const right = Math.min(a.left + a.wide, b.left + b.wide)
      const bottom = Math.min(a.top + a.high, b.top + b.high)
      for (let y = Math.max(a.top, b.top); y + BLOCK <= bottom; y += BLOCK) {
        for (let x = Math.max(a.left, b.left); x + BLOCK <= right; x += BLOCK) {
          let sum = 0
          for (let n = 0; n < BLOCK * BLOCK * 3; n++) {
            const row = y + Math.floor(n / (BLOCK * 3))
            const own = n % (BLOCK * 3)
            sum += Math.abs(a.data[((row - a.top) * a.wide + x - a.left) * 3 + own] - b.data[((row - b.top) * b.wide + x - b.left) * 3 + own])
          }
          if (sum / (BLOCK * BLOCK * 3) > ODD) spots.push(spot(x, y))
        }
      }
    }
  })
  return `${spots.length} blocos desiguais nas emendas${spots.length ? ` (${listed(spots, 14)})` : ''}`
}

async function picture(tab, name) {
  const { sheet, pixels, columns, rows } = PLANS[name]
  const flat = new Projection(sheet)
  const scale = pixels / flat.wide
  const width = pixels
  const height = Math.round(flat.high * scale)
  const parts = []
  const plates = []
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const left = Math.round((column * width) / columns)
      const right = Math.round(((column + 1) * width) / columns)
      const top = Math.round((row * height) / rows)
      const bottom = Math.round(((row + 1) * height) / rows)
      const wide = right - left + MARGIN * 2
      const high = bottom - top + MARGIN * 2
      const plate = { sheet: name, u: (left - MARGIN) / scale, v: (top - MARGIN) / scale, wide: wide / scale, high: high / scale, columns: wide * FINE, rows: high * FINE }
      const data = Buffer.from(await tab.evaluate(([plate, look]) => window.__studio.shoot(plate, look), [plate, { ...LOOK[name], reach: FINE }]), 'base64')
      const small = await sharp(data).removeAlpha().resize(wide, high, { kernel: 'lanczos3' }).raw().toBuffer()
      const input = await sharp(small, { raw: { width: wide, height: high, channels: 3 } }).extract({ left: MARGIN, top: MARGIN, width: right - left, height: bottom - top }).png({ compressionLevel: 1 }).toBuffer()
      plates.push({ data: small, left: left - MARGIN, top: top - MARGIN, wide, high })
      parts.push({ input, left, top })
    }
  }
  for (const mark of LANDMARKS[name]) parts.push(await enlarged(tab, name, mark, scale, width, height))
  const file = path.join(out, `${name}.png`)
  const fresh = await sharp({ create: { width, height, channels: 3, background: '#3a94cf' } }).composite(parts).png({ compressionLevel: 3 }).toBuffer()
  const spot = spotter(flat, scale)
  const news = await changes(file, fresh, spot)
  fs.writeFileSync(file, fresh)
  lap(`${name} ${width}x${height}, ${seams(plates, spot)}, ${news}`)
}

async function encoded(source, width, weight) {
  const small = await source.resize(width, null, { kernel: 'lanczos3' }).png({ compressionLevel: 1 }).toBuffer()
  let low = 20
  let high = 84
  let best = null
  while (low <= high) {
    const quality = (low + high) >> 1
    const data = await sharp(small).webp({ quality, effort: 5, smartSubsample: true }).toBuffer()
    if (data.length <= weight * 1000) {
      best = { data, quality }
      low = quality + 1
    } else high = quality - 1
  }
  if (!best) throw new Error(`imagem de ${width} pontos nao cabe em ${weight} KB`)
  return best
}

async function deliver(name) {
  const source = path.join(out, `${name}.png`)
  const { width } = await sharp(source).metadata()
  const { west, north, east } = PLANS[name].sheet
  const scale = width / (east - west)
  const piece = async ({ cut }) => {
    if (!cut) return sharp(source)
    const area = { left: Math.round((cut.west - west) * scale), top: Math.round((cut.north - north) * scale), width: Math.round((cut.east - cut.west) * scale), height: Math.round((cut.south - cut.north) * scale) }
    return sharp(await sharp(source).extract(area).png({ compressionLevel: 1 }).toBuffer())
  }
  await Promise.all(COPIES[name].map(async (copy) => {
    const { data, quality } = await encoded(await piece(copy), copy.width, copy.weight)
    fs.writeFileSync(path.join(TERRAIN, copy.file), data)
    lap(`${copy.file} ${copy.width} px q${quality} ${(data.length / 1000).toFixed(0)} KB`)
  }))
  if (name !== 'view') return
  const tiny = await sharp(source).resize(128).webp({ quality: 44, effort: 6 }).toBuffer()
  const corner = await sharp(await sharp(source).extract({ left: 1, top: 1, width: 8, height: 8 }).png().toBuffer()).stats()
  const sea = `#${corner.channels.slice(0, 3).map(({ mean }) => Math.round(mean).toString(16).padStart(2, '0')).join('')}`
  fs.writeFileSync(path.join(root, 'src/ui/map/preview.json'), `${JSON.stringify({ sea, image: `data:image/webp;base64,${tiny.toString('base64')}` })}\n`)
  lap(`preview.json ${(tiny.length / 1000).toFixed(1)} KB`)
}

fs.mkdirSync(out, { recursive: true })
if (deliverOnly) {
  await Promise.all(only.map(deliver))
  process.exit(0)
}
await room()
const free = await slot('chrome', 2)
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] })
try {
  const tab = await browser.newPage({ viewport: { width: 640, height: 480 } })
  const seen = new Set()
  const say = (line) => {
    const key = line.slice(0, 120)
    if (seen.has(key) || seen.size > 12) return
    seen.add(key)
    console.log(line.slice(0, 600))
  }
  tab.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/powerPreference/.test(m.text()) && say(`[${m.type()}] ${m.text()}`))
  tab.on('pageerror', (e) => say(`[pageerror] ${e.stack || e.message}`))
  await tab.goto(`http://localhost:${flag('port', '5199')}/dev/mapa.html?go&tier=ultra`, { waitUntil: 'commit' })
  await tab.waitForFunction('window.__studio || window.__broken', null, { timeout: 90000 })
  const broken = await tab.evaluate('window.__broken')
  if (broken) throw new Error(broken)
  lap('estudio pronto')
  for (const name of only) await picture(tab, name)
  if (!draft) {
    const { grid, trunks } = await tab.evaluate(() => window.__studio.ways())
    fs.writeFileSync(path.join(out, 'grade.bin'), Buffer.from(grid, 'base64'))
    fs.writeFileSync(path.join(out, 'troncos.bin'), Buffer.from(trunks, 'base64'))
    lap('caminhos')
  }
} finally {
  await browser.close()
  free()
}
if (!draft) {
  const arrivals = new Promise((done) => execFile(process.execPath, ['--experimental-strip-types', '--no-warnings', path.join(root, 'dev/mapa.chegadas.mjs'), out], { cwd: root }, (error, text) => done(error ? `chegadas: ${error.message}` : text.trim())))
  await Promise.all(only.map(deliver))
  lap(await arrivals)
}
process.exit(0)
