import { chromium } from '@playwright/test'
import sharp from 'sharp'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { slot } from '../tools/lock.mjs'

const args = process.argv.slice(2)
const take = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback)
const { SCENES } = await import(pathToFileURL(path.resolve(take('scenes', 'dev/dragoes.breu.scenes.mjs'))))
const only = args[0] === 'tudo' ? Object.keys(SCENES) : args[0].split(',')
const [W, H] = take('size', '1280x720').split('x').map(Number)
const wide = Number(take('wide', 480))
const cols = Number(take('cols', 4))
const out = take('out', 'notes/breu/filme.jpg')
const release = await slot('chrome', 2)
const born = Date.now()
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] })
const tiles = []
try {
  const tab = await browser.newPage({ viewport: { width: W, height: H } })
  const seen = new Set()
  const tell = (text) => {
    const key = text.slice(0, 110)
    if (seen.has(key) || seen.size > 14) return
    seen.add(key)
    console.log('!', text.slice(0, 700))
  }
  tab.on('pageerror', (e) => tell('ERRO ' + e.message + ' ' + (e.stack ?? '').split('\n').slice(0, 4).join(' | ')))
  tab.on('console', (m) => {
    if (m.type() === 'error' || (m.type() === 'warning' && !/powerPreference/.test(m.text()))) tell(m.text())
  })
  await tab.goto(`http://localhost:${take('port', '5199')}/dev/mundo.html?go&tier=${take('tier', 'high')}${take('query', '')}`, { waitUntil: 'commit', timeout: 60000 })
  await tab.waitForFunction('window.__ready', null, { timeout: 120000 }).catch(() => console.log('NAO ABRIU'))
  await tab.waitForFunction(() => window.__world.regions.ready.size >= window.__world.regions.data.size, null, { timeout: 60000 }).catch(() => console.log('nem tudo abriu'))
  await tab.evaluate(async () => {
    await window.__world.whole
    await window.__world.sea
  })
  await tab.evaluate(async () => (window.__bones = [...(await import('/src/wings/beasts/breu/body.ts')).BREU_BONES]))
  console.log('aberto', ((Date.now() - born) / 1000).toFixed(1), 's')
  if (!args.includes('--ui')) await tab.addStyleTag({ content: '#ui{display:none!important}' })
  await tab.evaluate(() => {
    const world = window.__world
    world.pace.enabled = false
    world.engine.ratio = 1
    world.engine.ctx.renderer.setAnimationLoop(null)
  })
  for (const name of only) {
    const { start, each, view, tell: say, ...scene } = SCENES[name]
    const code = { start: String(start ?? (() => {})), each: String(each ?? (() => {})), view: String(view), say: say ? String(say) : null }
    const got = await tab
      .evaluate(
        async ({ scene, code, W, H }) => {
          const world = window.__world
          const { engine, vehicle, rig } = world
          const { renderer, car, camera, ground } = engine.ctx
          const { at, n = 4, every = 10, warm = 20, drive = [], step = 1 / 60 } = scene
          const make = (text) => (text ? new Function(`return (${text})`)() : null)
          const [start, each, view, say] = [make(code.start), make(code.each), make(code.view), make(code.say)]
          const proto = Object.getPrototypeOf(vehicle)
          let clock = 0
          const pedal = () => {
            let now = {}
            for (const [t, v] of drive) if (clock >= t) now = { ...now, ...v }
            return now
          }
          vehicle.setInput = () => proto.setInput.call(vehicle, { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, hop: 0, ...pedal() })
          if (at) {
            const [x, z, turn = 0, speed = 0, y] = at
            vehicle.respawn({ x, y, z, yaw: (turn * Math.PI) / 180, speed })
            engine.climate.settle(x, z)
            rig.snap(car)
          }
          const kit = (window.__kit ??= { world, engine, car, ground, breu: world.wings.beasts.breu, realm: world.wings.beasts.realm })
          kit.clock = 0
          kit.state = {}
          const seen = view
            ? () => {
                const [eye, to, fov = 45] = view(kit, clock)
                camera.position.set(...eye)
                camera.up.set(0, 1, 0)
                camera.lookAt(...to)
                if (camera.fov !== fov) {
                  camera.fov = fov
                  camera.updateProjectionMatrix()
                }
                camera.updateMatrixWorld()
              }
            : null
          if (seen) rig.update = seen
          else delete rig.update
          await start?.(kit)
          const frame = () => new Promise((done) => requestAnimationFrame(done))
          const tick = async () => {
            await frame()
            kit.clock = clock
            each?.(kit, clock, step)
            engine.step(step)
            clock += step
          }
          for (let i = 0; i < warm; i++) await tick()
          if (!scene.flow) clock = 0
          const page = new OffscreenCanvas(W, H)
          const pen = page.getContext('2d', { willReadFrequently: true })
          const shots = []
          const lines = []
          for (let i = 0; i < n; i++) {
            if (i || !scene.first) for (let k = 0; k < every; k++) await tick()
            pen.drawImage(renderer.domElement, 0, 0, W, H)
            const bytes = new Uint8Array(await (await page.convertToBlob({ type: 'image/jpeg', quality: 0.95 })).arrayBuffer())
            let text = ''
            for (let k = 0; k < bytes.length; k += 8192) text += String.fromCharCode(...bytes.subarray(k, k + 8192))
            shots.push(btoa(text))
            if (say) lines.push(`${clock.toFixed(2)}s ${say(kit, clock)}`)
          }
          delete vehicle.setInput
          delete rig.update
          return { shots, lines }
        },
        { scene, code, W, H }
      )
      .catch((e) => (console.log(name, String(e).slice(0, 700)), { shots: [], lines: [] }))
    tiles.push(...got.shots)
    if (got.lines.length) console.log(name + '\n  ' + got.lines.join('\n  '))
    if ((Date.now() - born) / 1000 > Number(take('most', 110))) {
      console.log('tempo', name)
      break
    }
  }
} finally {
  await browser.close()
  release?.()
}
const high = Math.round((wide * H) / W)
const layers = await Promise.all(tiles.map(async (tile, i) => ({ input: await sharp(Buffer.from(tile, 'base64')).resize(wide, high).toBuffer(), left: (i % cols) * (wide + 4), top: Math.floor(i / cols) * (high + 4) })))
if (tiles.length) await sharp({ create: { width: Math.min(cols, tiles.length) * (wide + 4), height: Math.ceil(tiles.length / cols) * (high + 4), channels: 3, background: '#222' } }).composite(layers).jpeg({ quality: 88 }).toFile(out)
console.log('ok', out, tiles.length, ((Date.now() - born) / 1000).toFixed(1), 's')
process.exit(0)
