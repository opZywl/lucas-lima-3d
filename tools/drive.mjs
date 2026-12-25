import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { slot } from './lock.mjs'

const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i < 0 ? fallback : args[i + 1]
}
const query = flag('query', 'go=1&tier=high')
const steps = JSON.parse(flag('steps', '[{"keys":["KeyW"],"ms":2500,"shot":"a"}]'))
const [width, height] = flag('size', '1280x720').split('x').map(Number)
const page = flag('page', 'dev/mundo.html')
const prefix = flag('prefix', 'notes/drive')
fs.mkdirSync(path.dirname(prefix), { recursive: true })
const free = await slot('chrome', 2)
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] })
try {
  const tab = await browser.newPage({ viewport: { width, height } })
  const seen = new Set()
  const say = (line) => !seen.has(line) && seen.size < 14 && seen.add(line) && console.log(line.slice(0, 500))
  tab.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/powerPreference/.test(m.text()) && say(`[${m.type()}] ${m.text()}`))
  tab.on('pageerror', (e) => say(`[pageerror] ${e.stack || e.message}`))
  tab.on('response', (r) => r.status() >= 400 && say(`[${r.status()}] ${r.url()}`))
  const start = Date.now()
  await tab.goto(`http://localhost:5199/${page}?${query}`)
  await tab.waitForFunction('window.__ready', null, { timeout: 90000 })
  console.log(`pronto em ${Date.now() - start}ms`)
  for (const step of steps) {
    if (step.eval) console.log('eval', JSON.stringify(await tab.evaluate(step.eval))?.slice(0, 900))
    for (const key of step.keys ?? []) await tab.keyboard.down(key)
    await tab.waitForTimeout(step.ms ?? 500)
    if (step.shot) await tab.screenshot({ path: `${prefix}_${step.shot}.jpg`, type: 'jpeg', quality: 88 })
    for (const key of step.keys ?? []) if (!step.hold) await tab.keyboard.up(key)
    const s = await tab.evaluate(() => {
      const w = window.__world
      const c = w.engine.ctx.car
      return { fps: Math.round(1 / w.engine.average), ratio: +w.engine.ratio.toFixed(2), calls: w.engine.ctx.renderer.info.render.drawCalls, tri: Math.round(w.engine.ctx.renderer.info.render.triangles / 1000), kmh: Math.round(c.speed * 3.6), at: c.position.toArray().map((v) => +v.toFixed(1)), wet: +c.submerged.toFixed(2), air: c.airborne }
    })
    console.log(step.shot ?? '-', JSON.stringify(s))
  }
} finally {
  await browser.close()
  free()
}
