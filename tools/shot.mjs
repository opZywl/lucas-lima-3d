import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { slot } from './lock.mjs'
import { notice } from './notice.mjs'

const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i < 0 ? fallback : args[i + 1]
}
const page = (args[0] ?? '').replace(/^[A-Za-z]:[\\/].*?Git[\\/]/, '').replace(/^\/+/, '') || '.'
const out = args[1]
if (!out) {
  console.error('uso: node tools/shot.mjs dev/x.html saida.jpg [--size 1280x720] [--wait "window.__ready"] [--eval "js"] [--gl webgl] [--settle 800] [--timeout 45000] [--base http://localhost:5199]')
  process.exit(2)
}
const [width, height] = flag('size', '1280x720').split('x').map(Number)
const base = flag('base', 'http://localhost:5199')
const wait = flag('wait', 'window.__ready')
const timeout = Number(flag('timeout', 45000))
const url = new URL(page, `${base}/`)
if (!url.protocol.startsWith('http')) throw new Error(`endereco invalido: ${url.href}`)
if (flag('gl') === 'webgl') url.searchParams.set('gl', 'webgl')

const free = await slot('chrome', 2)
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required']
})
let failed = false
try {
  const tab = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(flag('dpr', 1)) })
  const seen = new Set()
  const say = (kind, text) => {
    const line = `[${kind}] ${text}`.slice(0, 600)
    if (seen.has(line) || seen.size > 25) return
    seen.add(line)
    console.log(line)
  }
  tab.on('console', (m) => ['error', 'warning'].includes(m.type()) && !m.text().startsWith('Failed to load resource') && say(m.type(), m.text()))
  tab.on('pageerror', (e) => say('pageerror', e.stack || e.message))
  tab.on('requestfailed', (r) => say('requestfailed', r.url()))
  tab.on('response', (r) => r.status() >= 400 && !r.url().endsWith('favicon.ico') && say('http', `${r.status()} ${r.url()}`))
  const start = Date.now()
  await tab.goto(url.href, { waitUntil: 'domcontentloaded' })
  await tab.waitForFunction(wait, null, { timeout, polling: 100 }).catch(() => {
    failed = true
    console.log(`[shot] nao ficou pronto em ${timeout}ms: ${wait}`)
  })
  console.log(`[shot] pronto em ${Date.now() - start}ms`)
  const script = flag('eval')
  if (script) console.log('[eval]', JSON.stringify(await tab.evaluate(script)))
  await tab.waitForTimeout(Number(flag('settle', 800)))
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true })
  await tab.screenshot({ path: out, type: out.endsWith('.png') ? 'png' : 'jpeg', ...(out.endsWith('.png') ? {} : { quality: 85 }) })
  console.log(`[shot] ${path.resolve(out)}`)
} finally {
  await browser.close()
  free()
}
notice()
process.exit(failed ? 1 : 0)
