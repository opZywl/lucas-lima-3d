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
const LONGEST = 8
const profile = async (tab, seconds) => {
  const cdp = await tab.context().newCDPSession(tab)
  await cdp.send('Profiler.enable')
  await cdp.send('Profiler.setSamplingInterval', { interval: 150 })
  const frames = () => tab.evaluate(() => window.__ticks)
  const first = await frames()
  await cdp.send('Profiler.start')
  await tab.waitForTimeout(seconds * 1000)
  const { profile: data } = await cdp.send('Profiler.stop')
  const count = Math.max(1, (await frames()) - first)
  await cdp.detach()
  const parents = new Map()
  const nodes = new Map(data.nodes.map((node) => [node.id, node]))
  for (const node of data.nodes) for (const child of node.children ?? []) parents.set(child, node.id)
  const ours = (node) => node && /\/src\/people\//.test(node.callFrame.url)
  const self = {}
  let total = 0
  data.samples.forEach((id, i) => {
    const ms = data.timeDeltas[i] / 1000
    let node = nodes.get(id)
    let inside = false
    for (let up = node; up; up = nodes.get(parents.get(up.id))) if (ours(up)) inside = true
    if (!inside) return
    total += ms
    const { functionName, url, lineNumber } = node.callFrame
    const key = `${functionName || '(anon)'} ${url.split('/').pop().split('?')[0]}:${lineNumber + 1}`
    self[key] = (self[key] ?? 0) + ms
  })
  const top = Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 44).map(([key, ms]) => `${(ms / count).toFixed(3)} ${key}`)
  return `profile: ${count} frames in ${seconds} s, people ${(total / count).toFixed(2)} ms per frame\n  ${top.join('\n  ')}`
}
const heap = async (tab, seconds) => {
  const cdp = await tab.context().newCDPSession(tab)
  await cdp.send('HeapProfiler.enable')
  const first = await tab.evaluate(() => window.__ticks)
  await cdp.send('HeapProfiler.startSampling', { samplingInterval: 2048, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true })
  await tab.waitForTimeout(seconds * 1000)
  const { profile: data } = await cdp.send('HeapProfiler.stopSampling')
  const count = Math.max(1, (await tab.evaluate(() => window.__ticks)) - first)
  await cdp.detach()
  const own = {}
  let [all, ours] = [0, 0]
  const walk = ({ callFrame: { functionName, url, lineNumber }, selfSize, children }, inside, from) => {
    const mine = inside || /\/src\/people\//.test(url)
    const key = `${functionName || '(anon)'} ${url ? `${url.split('/').pop().split('?')[0]}:${lineNumber + 1}` : `from ${from}`}`
    all += selfSize
    if (mine) {
      ours += selfSize
      own[key] = (own[key] ?? 0) + selfSize
    }
    for (const child of children) walk(child, mine, key)
  }
  walk(data.head, false, '')
  const top = Object.entries(own).sort((a, b) => b[1] - a[1]).slice(0, 22).map(([key, size]) => `${(size / count / 1024).toFixed(2)} ${key}`)
  return `heap: ${count} frames, everything ${(all / count / 1024).toFixed(1)} kB per frame, people ${(ours / count / 1024).toFixed(1)} kB per frame\n  ${top.join('\n  ')}`
}
const release = await slot('chrome', 1)
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] })
const shots = []
const began = Date.now()
const guard = setTimeout(() => browser.close(), most + 45000)
try {
  const tab = await browser.newPage({ viewport: { width, height }, reducedMotion: args.includes('--calm') ? 'reduce' : 'no-preference', hasTouch: args.includes('--touch'), isMobile: args.includes('--touch') })
  const seen = new Set()
  const say = (line) => !seen.has(line) && seen.size < 10 && seen.add(line) && console.log(line.slice(0, 400))
  tab.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/powerPreference/.test(m.text()) && say(`[${m.type()}] ${m.text()}`))
  tab.on('pageerror', (e) => say(`[pageerror] ${e.stack || e.message}`))
  if (args.includes('--half'))
    await tab.addInitScript(() => {
      const real = window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame = (call) => real(() => real(call))
    })
  if (args.includes('--first')) {
    await tab.addInitScript(() => {
      const spent = (window.__first = [])
      const wait = () => {
        const people = window.__world?.people
        if (!people) return requestAnimationFrame(wait)
        const real = people.update.bind(people)
        people.update = (frame) => {
          const from = performance.now()
          real(frame)
          if (spent.length < 900) spent.push(performance.now() - from)
        }
      }
      requestAnimationFrame(wait)
    })
  }
  if (args.includes('--wired')) {
    await tab.route(/\/src\/world\/world\.ts/, async (route) => {
      const answer = await route.fetch()
      const job = /\{\s*label: \{\s*en: "calling everyone",\s*pt: "[^"]*"\s*\},\s*weight: \d+,\s*run: \(\) => this\.#populate\(\)\s*\},?/
      const text = await answer.text()
      const early = text.match(job)?.[0].replace(/,$/, '')
      const body = !early ? text : text
        .replace(job, '')
        .replace(/run: \(\) => this\.#blow\(\)\s*\}/, (found) => `${found}, ${early}`)
        .replace(/People\.create\(this\.engine\.ctx, plan, \(group\) => this\.engine\.enter\(group\)\)/, 'People.create(this.engine.ctx, plan, (group) => this.engine.enter(group), this.physics.dynamics, true)')
      console.log(`wired: job ${early ? 'moved' : 'not found'}, call ${/physics\.dynamics, true\)/.test(body) ? 'changed' : 'not found'}`)
      await route.fulfill({ response: answer, body })
    })
  }
  const place = args.includes('--title') ? '' : `go&at=${flag('at', '0,62,0')}&`
  await tab.goto(`http://localhost:5199/dev/mundo.html?${place}tier=${flag('tier', 'high')}&${flag('query', '')}`, { waitUntil: 'commit' })
  await tab.waitForFunction('window.__ready', null, { timeout: 90000 })
  await tab.waitForFunction('window.__world.people', null, { timeout: 60000 })
  if (args.includes('--bare')) await tab.addStyleTag({ content: '#ui{display:none!important}' })
  if (args.includes('--chairs')) {
    await tab.evaluate(async () => {
      const world = window.__world
      const { People } = await import('/src/people/people.ts')
      const made = await People.create(world.engine.ctx, window.__plan ?? { walks: [...world.regions.data.values()].flatMap((data) => data.walks), spots: [...world.regions.data.values()].flatMap((data) => data.spots.map((spot) => ({ ...spot, pose: { sit_ground: 'sitGround', laptop: 'sit', lean: 'idle', sweep: 'idle' }[spot.pose] ?? spot.pose }))) }, (group) => world.engine.enter(group), world.physics.dynamics, true)
      world.people.dispose()
      world.people = made
    })
  }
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
    window.__ticks = 0
    const tick = () => requestAnimationFrame(tick, window.__ticks++)
    tick()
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
        if (id === undefined) return 'ninguem'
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
      still: (id, far = 5, turn = 1.3, rise = 0.5, f = 38, ahead = 0.9, high = 0.8) => {
        const said = window.__cam.face(id, far, turn, rise, f, high)
        if (!follow) return said
        const { actor } = people.mind.people[id]
        const { dx, dy, dz } = follow
        const x = actor.x - Math.sin(actor.yaw) * ahead
        const z = actor.z - Math.cos(actor.yaw) * ahead
        window.__cam.set([x + dx, actor.y + high + dy, z + dz], [x, actor.y + high, z], f)
        return `${said} em ${actor.x.toFixed(1)},${actor.y.toFixed(1)},${actor.z.toFixed(1)}`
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
      count: (reach = 90) => {
        const eye = camera.position.clone()
        const at = new V()
        const seen = []
        for (const p of people.mind.people) {
          if (p.mode === 'off') continue
          const { actor } = p
          at.set(actor.x, actor.y + 1.1 * actor.look.shape.tall, actor.z)
          const far = at.distanceTo(eye)
          if (far > reach) continue
          const clear = world.physics.clearance(eye, at, 'camera')
          const flat = at.clone().project(camera)
          if (Math.abs(flat.x) > 1 || Math.abs(flat.y) > 1 || flat.z > 1 || clear < 0.985) continue
          seen.push(Math.round(far))
        }
        return { seen: seen.length, far: seen.sort((a, b) => a - b).join(' '), on: people.mind.people.filter((p) => p.mode !== 'off').length }
      },
      go: (x, z, yaw = 0, speed = 0) => {
        hold = false
        follow = null
        world.vehicle.respawn({ x, z, yaw, speed, y: engine.ground.height(x, z) + 0.6 })
        rig.snap(car)
      },
      open: (pose, reach = 40, room = 2.4) => {
        const { solids } = people.mind
        const { x, z } = car.position
        const list = people.mind.people.filter((p) => p.mode === 'spot' && !p.seated && (!pose || p.home.pose === pose) && Math.hypot(p.actor.x - x, p.actor.z - z) < reach)
        for (const p of list) {
          for (let i = 0; i < 24; i++) {
            const a = (i / 24) * Math.PI * 2
            let clear = true
            for (let far = 2; far < 21 && clear; far += 0.8) for (const side of [-1.5, 0, 1.5]) {
              const px = p.actor.x + Math.sin(a) * far + Math.cos(a) * side
              const pz = p.actor.z + Math.cos(a) * far - Math.sin(a) * side
              if (!solids.open(px, engine.ground.height(px, pz), pz) || Math.abs(engine.ground.height(px, pz) - p.base) > 1.2) clear = false
            }
            for (let far = 1; far < 8 && clear; far += 0.8) {
              const px = p.actor.x - Math.sin(a) * far
              const pz = p.actor.z - Math.cos(a) * far
              if (!solids.open(px, engine.ground.height(px, pz), pz)) clear = false
            }
            if (clear) return { id: p.id, x: p.actor.x, z: p.actor.z, a, pose: p.home.pose, age: p.home.age }
          }
        }
        return null
      },
      charge: (pose, from = 18, off = 0, speed = 0) => {
        const found = window.__cam.open(pose)
        if (!found) return 'ninguem livre'
        const { x, z, a, id } = found
        window.__cam.go(x + Math.sin(a) * from + Math.cos(a) * off, z + Math.cos(a) * from - Math.sin(a) * off, a, speed)
        window.__cam.target = found
        return `${id} ${found.pose} ${found.age} em ${x.toFixed(1)},${z.toFixed(1)}`
      },
      side: (far = 7, rise = 1.4, turn = 1.57, f = 40, high = 0.9) => {
        const { x, z, a } = window.__cam.target
        const { solids } = people.mind
        const y = engine.ground.height(x, z) + high
        let best = -1
        let pick = turn
        for (const way of [turn, -turn, turn * 0.7, -turn * 0.7, turn * 1.3, -turn * 1.3]) {
          let room = 0
          for (let d = 1.5; d <= far; d += 0.5) {
            const px = x + Math.sin(a + way) * d
            const pz = z + Math.cos(a + way) * d
            if (!solids.open(px, y - high, pz)) break
            room = d
          }
          if (room > best + 0.3) {
            best = room
            pick = way
          }
        }
        window.__cam.set([x + Math.sin(a + pick) * far, y + rise, z + Math.cos(a + pick) * far], [x, y, z], f)
      },
      group: (far = 9, rise = 3, turn = 0.6, f = 42) => {
        const p = window.__cam.crowd(6)
        const { x, y, z } = p.actor
        const from = new V(x, y + 1, z)
        let best = -1
        let pick = turn
        for (let i = 0; i < 12; i++) {
          const a = turn + (i / 12) * Math.PI * 2
          const room = world.physics.clearance(from, new V(x + Math.sin(a) * far, y + 1 + rise, z + Math.cos(a) * far), 'camera')
          if (room > best + 0.05) {
            best = room
            pick = a
          }
        }
        window.__cam.set([x + Math.sin(pick) * far, y + 1 + rise, z + Math.cos(pick) * far], [x, y + 0.8, z], f)
        window.__cam.target = { x, y, z, a: pick, id: p.id }
        return `grupo de ${p.id} ${p.home.pose} em ${x.toFixed(1)},${z.toFixed(1)}`
      },
      round: (far = 11, rise = 4, turn = 0.7, f = 46, high = 0.7) => {
        const { x, y, z } = car.position
        const from = new V(x, y + 2.2, z)
        const heading = Math.atan2(car.forward.x, car.forward.z)
        let best = -1
        let pick = turn
        for (const add of [0, -1.4, 0.35, -1.75, 0.7, -2.1, 1.2, -2.6, 1.9, 2.6]) {
          const a = heading + turn + add
          const room = world.physics.clearance(from, new V(x + Math.sin(a) * far, y + rise, z + Math.cos(a) * far), 'camera')
          if (room > best + 0.05) {
            best = room
            pick = a
          }
        }
        window.__cam.set([x + Math.sin(pick) * far, y + rise, z + Math.cos(pick) * far], [x, y + high, z], f)
        return `livre ${best.toFixed(2)}`
      },
      blast: (gap = 2.4, turn = 1.2, radius = 7) => {
        const { x, y, z, a } = window.__cam.target
        world.blast.explode(new V(x + Math.sin(a + turn) * gap, y + 0.4, z + Math.cos(a + turn) * gap), radius, 9)
      },
      speed: () => {
        const cells = new Float64Array(4096).fill(1)
        let best = Infinity
        for (let n = 0; n < 30; n++) {
          const t = performance.now()
          for (let k = 0; k < 40; k++) for (let i = 1; i < 4096; i++) cells[i] = Math.sqrt(cells[i - 1] + cells[i] * 0.5 + i)
          best = Math.min(best, performance.now() - t)
        }
        return `cpu ${best.toFixed(2)} ms`
      },
      cost: () => ({ ms: +people.milliseconds.toFixed(2), drawn: people.drawn, posed: people.posed, chunks: people.crowd.chunks, triangles: people.crowd.triangles }),
      list: () => people.mind.people.filter((p) => p.mode !== 'off').map((p) => `${p.id}:${p.mode}:${p.home.pose}:${p.home.age}@${p.actor.x.toFixed(0)},${p.actor.z.toFixed(0)}`)
    }
  })
  if (args.includes('--probe')) await tab.addScriptTag({ path: new URL('./gente.probe.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1') })
  for (const step of plan) {
    if (Date.now() - began > most && !step.last) continue
    if (step.eval) {
      const said = await tab.evaluate(step.eval)
      if (said !== undefined && said !== null && !step.quiet) console.log(typeof said === 'string' ? said.slice(0, 4000) : JSON.stringify(said).slice(0, 4000))
    }
    for (const key of step.down ?? []) await tab.keyboard.down(key)
    if (step.ms) await tab.waitForTimeout(step.ms)
    if (step.profile) console.log(await profile(tab, Math.min(step.profile, LONGEST)))
    if (step.heap) console.log(await heap(tab, Math.min(step.heap, LONGEST)))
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
const crop = flag('crop', '')
if (shots.length && crop) {
  const [left, top, wide, tall] = crop.split(',').map(Number)
  for (let i = 0; i < shots.length; i++) shots[i] = await sharp(shots[i]).extract({ left, top, width: wide, height: tall }).jpeg({ quality: 92 }).toBuffer()
}
if (shots.length) {
  const w = cell
  const h = Math.round(crop ? (cell * crop.split(',')[3]) / crop.split(',')[2] : (cell * height) / width)
  const tiles = await Promise.all(shots.map(async (shot, i) => ({ input: await sharp(shot).resize(w, h).toBuffer(), left: (i % columns) * w, top: Math.floor(i / columns) * h })))
  await sharp({ create: { width: Math.min(columns, shots.length) * w, height: Math.ceil(shots.length / columns) * h, channels: 3, background: '#000' } }).composite(tiles).jpeg({ quality: 88 }).toFile(out)
}
