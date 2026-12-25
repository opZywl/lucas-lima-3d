import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { slot } from './lock.mjs'

const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i < 0 ? fallback : args[i + 1]
}
const given = flag('views')
if (!given) {
  console.error('uso: node tools/look.mjs --query "id=costa&plants=1" --views \'{"nome":[[eye x,y,z],[at x,y,z],[focus x,z]]}\' | arquivo.json [--only a,b] [--out notes/x.jpg] [--gl webgl] [--fov 45] [--eval js]')
  process.exit(2)
}
const all = JSON.parse(given.trim().startsWith('{') ? given : fs.readFileSync(given, 'utf8'))
const only = flag('only')?.split(',')
const views = Object.entries(all).filter(([name]) => !only || only.includes(name))
const out = flag('out', 'notes/look.jpg')
const gl = flag('gl') === 'webgl' ? '&gl=webgl' : ''
const fov = Number(flag('fov', '45'))
const [width, height] = flag('size', '1280x720').split('x').map(Number)
const limit = Number(flag('timeout', '80000'))
fs.mkdirSync(path.dirname(out), { recursive: true })

const free = await slot('chrome', 2)
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] })
const shots = []
try {
  const tab = await browser.newPage({ viewport: { width, height } })
  const seen = new Set()
  const say = (line) => !seen.has(line) && seen.size < 12 && seen.add(line) && console.log(line.slice(0, 500))
  tab.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/powerPreference/.test(m.text()) && say(`[${m.type()}] ${m.text()}`))
  tab.on('pageerror', (e) => say(`[pageerror] ${e.stack || e.message}`))
  tab.on('response', (r) => r.status() >= 400 && say(`[${r.status()}] ${r.url()}`))
  const [, [eye, at, focus]] = views[0]
  const start = Date.now()
  await tab.goto(`http://localhost:5199/dev/bioma.html?tier=high&${flag('query', '')}${gl}&eye=${eye}&at=${at}&focus=${focus ?? [at[0], at[2]]}`)
  await tab.waitForFunction('window.__ready', null, { timeout: limit })
  console.log(`pronto em ${Date.now() - start}ms`)
  if (flag('eval')) console.log(JSON.stringify(await tab.evaluate(flag('eval')))?.slice(0, 1500))
  for (const [name, [from, to, near]] of views) {
    await tab.evaluate(([a, b, c, d]) => window.__look(a, b, c, d), [from, to, near ?? [to[0], to[2]], fov])
    shots.push([name, await tab.screenshot({ type: 'jpeg', quality: 90 })])
    const s = await tab.evaluate(() => window.__stats())
    console.log(`${name}: ${s.fps} fps, ${s.calls} chamadas, ${Math.round(s.triangles / 1000)} mil triangulos`)
  }
} finally {
  await browser.close()
  free()
}

if (shots.length === 1) fs.writeFileSync(out, shots[0][1])
else {
  const columns = 2
  const w = 960
  const h = Math.round((w * height) / width)
  const rows = Math.ceil(shots.length / columns)
  const cells = await Promise.all(shots.map(async ([, data], i) => ({ input: await sharp(data).resize(w, h).toBuffer(), left: (i % columns) * w, top: Math.floor(i / columns) * h })))
  await sharp({ create: { width: w * columns, height: h * rows, channels: 3, background: '#110f10' } }).composite(cells).jpeg({ quality: 88 }).toFile(out)
}
console.log(out)
