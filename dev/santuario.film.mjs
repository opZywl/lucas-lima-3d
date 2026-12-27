import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { readFileSync, writeFileSync } from 'node:fs'
import { freemem } from 'node:os'
import { slot } from '../tools/lock.mjs'
const args = process.argv.slice(2)
const take = (name, fallback) => { const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1] }
const scenes = JSON.parse(readFileSync(take('cenas', 'notes/santuario/cenas.json'), 'utf8'))
const only = take('only', Object.keys(scenes).join()).split(',')
const wide = Number(take('wide', 480)), cols = Number(take('colunas', 4)), out = take('out', 'notes/santuario/filme.jpg')
const [W, H] = take('size', '960x600').split('x').map(Number)
const NEED = 2.5 * 1024 ** 3
const roomy = async (minutes) => {
  const until = Date.now() + minutes * 60000
  while (freemem() < NEED && Date.now() < until) await new Promise((d) => setTimeout(d, 3000))
  return freemem() >= NEED
}
let release = null
for (let i = 0; i < 6 && !release; i++) {
  if (!(await roomy(Number(take('espera', 8))))) break
  release = await slot('chrome', 2)
  if (freemem() < NEED) {
    release?.()
    release = null
  }
}
if (!release) {
  console.log('SEM MEMORIA', Math.round(freemem() / 1048576))
  process.exit(3)
}
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] })
const tab = await browser.newPage({ viewport: { width: W, height: H } })
const seen = new Set()
const tell = (t) => { const k = t.slice(0, 110); if (!seen.has(k) && seen.size < 12) { seen.add(k); console.log('!', t.slice(0, 500)) } }
tab.on('pageerror', (e) => tell('ERRO ' + e.message + ' ' + (e.stack ?? '').split('\n').slice(0, 4).join(' | ')))
tab.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && !/powerPreference/.test(m.text()))) tell(m.text()) })
const hunters = args.includes('--caca') ? "if (!this.hunt) { const { Hunt } = await import('/src/hunt/hunt.ts'); this.hunt = await this.#join(Hunt.create(this)); }" : ''
const patches = {
  '**/src/world/world.ts*': (code) => {
    if (/Sanctuary/.test(code)) return code
    const done = code.replace(/this\.happenings = await this\.#join\(Happenings\.create\(this\)\);?/, (all) => `${all}\n    { const { Sanctuary } = await import('/src/sanctuary/sanctuary.ts'); this.sanctuary = await this.#join(Sanctuary.create(this)); globalThis.__sanctuary = this.sanctuary; ${hunters} }`)
    if (done === code) console.log('REMENDO FALHOU world')
    return done
  },
  '**/src/water/water.ts*': (code) => {
    if (/this\.lee|lee = /.test(code) || args.includes('--semabrigo')) return code
    let hits = 0
    let done = code.replace(/const calm = smoothstep\(0?\.4, 9, depth\)\.mul\(0?\.92\)\.add\(0?\.08\)/g, (all) => (hits++, `${all}.mul(smoothstep(this.lee.z, this.lee.w, length(xz.sub(this.lee.xy))))`))
    done = done.replace(/return level \+ waveHeight\(([\s\S]*?)\) \+ this\.#breakers\.height\(x, z, time\);/, (all, inner) => (hits++, `const q = Math.min(1, Math.max(0, (Math.hypot(x - this.lee.value.x, z - this.lee.value.y) - this.lee.value.z) / (this.lee.value.w - this.lee.value.z)));\n    return level + (waveHeight(${inner}) + this.#breakers.height(x, z, time)) * q * q * (3 - 2 * q);`))
    done = done.replace(/export class Water \{/, (all) => (hits++, `${all}\n  lee = shared(new THREE.Vector4(0, 0, -2, -1));`))
    if (hits !== 4) console.log('REMENDO FALHOU water', hits)
    return done
  }
}
for (const [path, change] of Object.entries(patches))
  await tab.route(path, async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: change(await response.text()) })
  })
await tab.addInitScript(() => {
  window.__builds = []
  if (!window.GPUDevice) return
  for (const name of ['createRenderPipeline', 'createRenderPipelineAsync', 'createShaderModule']) {
    const native = GPUDevice.prototype[name]
    GPUDevice.prototype[name] = function (what) {
      window.__builds.push([name.slice(6), what?.label ?? '', Math.round(performance.now())])
      return native.apply(this, arguments)
    }
  }
})
const born = Date.now()
await tab.goto(`http://localhost:${take('port', '5199')}/dev/mundo.html?go&tier=${take('tier', 'high')}${take('query', '')}`, { waitUntil: 'commit', timeout: 60000 })
await tab.waitForFunction('window.__ready', null, { timeout: 150000 }).catch(() => console.log('NAO ABRIU'))
await tab.waitForFunction(() => window.__world.regions.ready.size >= window.__world.regions.data.size, null, { timeout: 90000 }).catch(() => console.log('nem tudo abriu'))
await tab.waitForFunction(() => window.__sanctuary, null, { timeout: 60000 }).catch(() => console.log('SEM SANTUARIO'))
console.log('aberto em', ((Date.now() - born) / 1000).toFixed(1))
if (!args.includes('--ui')) await tab.addStyleTag({ content: '#ui{display:none!important}' })
await tab.evaluate(() => {
  const world = window.__world, { engine } = world, { renderer } = engine.ctx
  world.pace.enabled = false; engine.ratio = 1; renderer.setAnimationLoop(null)
})
const tiles = []
for (const name of only) {
  const scene = scenes[name]
  const got = await tab.evaluate(async ({ scene, W, H }) => {
    const world = window.__world, { engine, vehicle } = world, { renderer, car, camera, ground, events } = engine.ctx, rig = world.rig
    const QUALITY = 0.96
    const { car: at, off, look = [0, 0.8, 0], fov = 45, every = 6, n = 8, before = '', during = '', warm = 10, drive = [], fixed, tell } = scene
    const proto = Object.getPrototypeOf(vehicle), rigProto = Object.getPrototypeOf(rig)
    let clock = 0
    const pedal = () => { let now = {}; for (const [t, v] of drive) if (clock >= t) now = { ...now, ...v }; return { ...now, ...(window.__pedal ?? {}) } }
    vehicle.setInput = () => proto.setInput.call(vehicle, { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, hop: 0, ...pedal() })
    const frame = () => new Promise((d) => requestAnimationFrame(d))
    if (at) {
      vehicle.respawn({ x: at[0], y: at[2] ?? undefined, z: at[1], yaw: ((at[3] ?? 0) * Math.PI) / 180, speed: at[4] ?? 0 })
      engine.climate.settle(at[0], at[1]); rig.snap(car)
    }
    let yaw = ((at?.[3] ?? 0) * Math.PI) / 180
    if (off || fixed) rig.update = () => {
      const { x, y, z } = car.position
      const f = car.forward, wanted = Math.atan2(-f.x, -f.z)
      yaw += Math.atan2(Math.sin(wanted - yaw), Math.cos(wanted - yaw)) * 0.08
      const c = Math.cos(yaw), s = Math.sin(yaw)
      if (fixed) camera.position.set(fixed[0], fixed[3] ? ground.height(fixed[0], fixed[2]) + fixed[1] : fixed[1], fixed[2])
      else camera.position.set(x + off[0] * c + off[2] * s, y + off[1], z + off[2] * c - off[0] * s)
      camera.up.set(0, 1, 0); camera.lookAt(x + look[0], y + look[1], z + look[2])
      if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() }
      camera.updateMatrixWorld()
    }
    else delete rig.update
    if (before) await new Function('world', 'engine', 'car', `return (async () => { ${before} })()`)(world, engine, car)
    const each = during ? new Function('world', 'engine', 'car', 'clock', during) : null
    const step = async () => { await frame(); if (each) each(world, engine, car, clock); engine.step(1 / 60); clock += 1 / 60 }
    for (let i = 0; i < warm; i++) await step()
    const page = new OffscreenCanvas(W, H), pen = page.getContext('2d', { willReadFrequently: true }), shots = [], lines = []
    const say = tell ? new Function('world', 'engine', 'car', 'clock', `return ${tell}`) : null
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < every; k++) await step()
      pen.drawImage(renderer.domElement, 0, 0, W, H)
      const bytes = new Uint8Array(await (await page.convertToBlob({ type: 'image/jpeg', quality: QUALITY })).arrayBuffer())
      let s = ''; for (let k = 0; k < bytes.length; k += 8192) s += String.fromCharCode(...bytes.subarray(k, k + 8192)); shots.push(btoa(s))
      if (say) lines.push(`${clock.toFixed(2)}s ${say(world, engine, car, clock)}`)
    }
    delete vehicle.setInput
    window.__pedal = null
    return { shots, lines }
  }, { scene, W, H }).catch((e) => (console.log(name, String(e).slice(0, 600)), { shots: [], lines: [] }))
  tiles.push(...got.shots)
  if (take('soltas', '')) got.shots.forEach((shot, i) => writeFileSync(`${take('soltas', '')}${name}_${i}.jpg`, Buffer.from(shot, 'base64')))
  if (got.lines.length) console.log(name + '\n  ' + got.lines.join('\n  '))
}
await browser.close(); release?.()
const high = Math.round((wide * H) / W)
const layers = await Promise.all(tiles.map(async (t, i) => ({ input: await sharp(Buffer.from(t, 'base64')).resize(wide, high).toBuffer(), left: (i % cols) * (wide + 4), top: Math.floor(i / cols) * (high + 4) })))
await sharp({ create: { width: cols * (wide + 4), height: Math.ceil(tiles.length / cols) * (high + 4), channels: 3, background: '#222' } }).composite(layers).jpeg({ quality: 88 }).toFile(out)
console.log('ok', out, tiles.length)
process.exit(0)
