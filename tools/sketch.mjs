import { chromium } from '@playwright/test'
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { BRACE, BRACES, RING } from '../src/opening/marks.ts'
import { flat, STAND } from '../src/opening/pace.ts'
import { slot } from './lock.mjs'

const port = process.argv[2] ?? '5199'
const SIDE = 2200
const folder = 'dist/sketch'
mkdirSync(folder, { recursive: true })
const free = await slot('chrome', 2)
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] })
const page = await browser.newPage({ viewport: { width: SIDE, height: SIDE } })
page.on('pageerror', (error) => console.log(error.message))
await page.goto(`http://localhost:${port}/dev/mundo.html?tier=high`, { waitUntil: 'commit' })
await page.waitForFunction('window.__open', null, { timeout: 120000 })
await page.waitForTimeout(2600)
await page.addStyleTag({ content: '#ui { display: none }' })
const view = await page.evaluate(() => {
  const { opening, engine, car } = window.__world
  const { wave } = engine.pipeline
  opening.update = () => {}
  opening.stand.mesh.visible = false
  car.update = () => {}
  wave.fill.value = 9
  return { fov: engine.ctx.camera.fov }
})
await page.waitForTimeout(700)
await page.screenshot({ path: `${folder}/colour.png` })
await page.evaluate(() => {
  const { wave } = window.__world.engine.pipeline
  wave.fill.value = -9
  wave.draft.value = 999
})
await page.waitForTimeout(300)
await page.screenshot({ path: `${folder}/lines.png` })
const at = (x, z) => flat([x, STAND, z])
const around = (radius) => Array.from({ length: 181 }, (_, i) => at(Math.sin((i / 90) * Math.PI) * radius, Math.cos((i / 90) * Math.PI) * radius))
const middles = await page.evaluate((braces) => braces.map(({ path }) => {
  const drawn = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  drawn.setAttribute('d', path)
  const long = drawn.getTotalLength()
  return Array.from({ length: 81 }, (_, i) => drawn.getPointAtLength((i / 80) * long)).map(({ x, y }) => [x, y])
}), BRACES)
const braces = middles.map((spots, k) => {
  const line = spots.map(([x, y]) => [(x - 12) * BRACE.scale + BRACES[k].side * BRACE.apart, (y - 12) * BRACE.scale])
  const edge = (way) => line.map(([x, z], i) => {
    const [ax, az] = line[Math.max(0, i - 1)]
    const [bx, bz] = line[Math.min(line.length - 1, i + 1)]
    const far = Math.hypot(bx - ax, bz - az) || 1
    return at(x - ((bz - az) / far) * way, z + ((bx - ax) / far) * way)
  })
  const outline = [...edge(BRACE.half), ...edge(-BRACE.half).reverse()]
  return [...outline, outline[0]]
})
writeFileSync(`${folder}/view.json`, JSON.stringify({ ...view, side: SIDE, floor: [around(RING), ...braces] }))
await browser.close()
free?.()
if (!process.argv.includes('--only-capture')) process.exit(spawnSync('python', ['tools/sketch.py', folder], { stdio: 'inherit' }).status ?? 1)
process.exit(0)
