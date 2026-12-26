import fs from 'node:fs'
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { slot } from '../tools/lock.mjs'

const args = process.argv.slice(2)
const flag = (name, normal) => {
  const i = args.indexOf(`--${name}`)
  return i < 0 ? normal : args[i + 1]
}
const plan = JSON.parse(flag('plan', '[]').startsWith('[') ? flag('plan', '[]') : fs.readFileSync(flag('plan'), 'utf8'))
const [width, height] = flag('size', '1280x720').split('x').map(Number)
const cell = Number(flag('cell', 640))
const columns = Number(flag('columns', 3))
const out = flag('out', 'notes/people/visit.jpg')
const most = Number(flag('most', 55)) * 1000
const release = await slot('chrome', 1)
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] })
const shots = []
const began = Date.now()
const guard = setTimeout(() => browser.close(), most + 45000)
try {
  const tab = await browser.newPage({ viewport: { width, height } })
  const seen = new Set()
  const say = (line) => !seen.has(line) && seen.size < 10 && seen.add(line) && console.log(line.slice(0, 400))
  tab.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/powerPreference/.test(m.text()) && say(`[${m.type()}] ${m.text()}`))
  tab.on('pageerror', (e) => say(`[pageerror] ${e.stack || e.message}`))
  await tab.goto(`http://localhost:5199/dev/mundo.html?go&tier=${flag('tier', 'high')}&at=${flag('at', '0,62,0')}&${flag('query', '')}`, { waitUntil: 'commit' })
  await tab.waitForFunction('window.__ready', null, { timeout: 90000 })
  await tab.waitForFunction('window.__world.people', null, { timeout: 60000 })
  await tab.evaluate(() => {
    const world = window.__world
    const { rig, engine, people } = world
    const { camera, car } = engine.ctx
    const real = rig.update.bind(rig)
    const V = camera.position.constructor
    const eye = new V()
    const at = new V()
    let hold = false
    let fov = 40
    let follow = null
    rig.update = (frame, state) => {
      if (!hold) return real(frame, state)
      if (follow) {
        const { actor } = people.mind.people[follow.id]
        at.set(actor.x, actor.y + follow.high, actor.z)
        eye.set(actor.x + follow.dx, actor.y + follow.high + follow.dy, actor.z + follow.dz)
      }
      camera.position.copy(eye)
      camera.fov = fov
      camera.up.set(0, 1, 0)
      camera.lookAt(at)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
    }
    window.__cam = {
      free: () => (hold = false),
      set: (e, a, f = 40) => {
        hold = true
        follow = null
        fov = f
        eye.set(...e)
        at.set(...a)
      },
      follow: (id, dx, dy, dz, high = 0.9, f = 40) => {
        hold = true
        fov = f
        follow = { id, dx, dy, dz, high }
      },
      face: (id, far = 5, turn = 0.4, rise = 0.6, f = 40, high = 0.9) => {
        const { actor } = people.mind.people[id]
        const from = new V(actor.x, actor.y + high, actor.z)
        let best = -1
        let pick = actor.yaw + turn
        for (const add of [0, -0.3, 0.3, -0.6, 0.6, -1, 1, -1.5, 1.5, -2.2, 2.2, 3]) {
          const a = actor.yaw + turn + add
          const to = new V(actor.x - Math.sin(a) * far, actor.y + high + rise, actor.z - Math.cos(a) * far)
          const room = world.physics.clearance(from, to, 'camera')
          if (room > best + 0.05) {
            best = room
            pick = a
          }
        }
        window.__cam.follow(id, -Math.sin(pick) * far, rise, -Math.cos(pick) * far, high, f)
        return `${id} ${people.mind.people[id].mode} ${people.mind.people[id].home.pose} room ${best.toFixed(2)}`
      },
      near: (test = () => true, rank = 0) => {
        const list = people.mind.people.filter((p) => p.mode !== 'off' && test(p))
        const gap = (p) => Math.hypot(p.actor.x - car.position.x, p.actor.z - car.position.z)
        return list.sort((a, b) => gap(a) - gap(b))[rank]?.id
      },
      crowd: (reach = 7) => {
        const list = people.mind.people.filter((p) => p.mode !== 'off')
        const score = (p) => list.filter((q) => Math.hypot(p.actor.x - q.actor.x, p.actor.z - q.actor.z) < reach).length - Math.hypot(p.actor.x - car.position.x, p.actor.z - car.position.z) * 0.03
        return list.sort((a, b) => score(b) - score(a))[0]
      },
      list: () => people.mind.people.filter((p) => p.mode !== 'off').map((p) => `${p.id}:${p.mode}:${p.home.pose}:${p.home.age}@${p.actor.x.toFixed(0)},${p.actor.z.toFixed(0)}`)
    }
  })
  for (const step of plan) {
    if (Date.now() - began > most) break
    if (step.eval) {
      const said = await tab.evaluate(step.eval)
      if (said !== undefined && said !== null && !step.quiet) console.log(typeof said === 'string' ? said.slice(0, 1500) : JSON.stringify(said).slice(0, 1500))
    }
    for (const key of step.down ?? []) await tab.keyboard.down(key)
    if (step.ms) await tab.waitForTimeout(step.ms)
    const count = step.shots ?? (step.shot ? 1 : 0)
    for (let i = 0; i < count; i++) {
      if (i) await tab.waitForTimeout(step.every ?? 100)
      shots.push(await tab.screenshot({ type: 'jpeg', quality: 88 }))
    }
    for (const key of step.up ?? step.down ?? []) await tab.keyboard.up(key)
  }
} catch (error) {
  console.log('falhou', error.message.slice(0, 400))
} finally {
  clearTimeout(guard)
  await browser.close().catch(() => {})
  release?.()
}
console.log(`navegador aberto por ${((Date.now() - began) / 1000).toFixed(0)} s, ${shots.length} fotos`)
if (shots.length) {
  const w = cell
  const h = Math.round((cell * height) / width)
  const tiles = await Promise.all(shots.map(async (shot, i) => ({ input: await sharp(shot).resize(w, h).toBuffer(), left: (i % columns) * w, top: Math.floor(i / columns) * h })))
  await sharp({ create: { width: Math.min(columns, shots.length) * w, height: Math.ceil(shots.length / columns) * h, channels: 3, background: '#000' } }).composite(tiles).jpeg({ quality: 88 }).toFile(out)
}
