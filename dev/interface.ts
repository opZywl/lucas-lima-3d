import layout from '../shared/layout.json'
import { Events } from '../src/core/events'
import { Input } from '../src/input/input'
import { loadPortfolio } from '../src/portfolio/data'
import type { BiomeId, CarState, Text } from '../src/types'
import { Ui, detectLang, worldFromLayout, type MapPoint, type Request } from '../src/ui/ui'

const query = new URLSearchParams(location.search)
const get = (name: string, fallback: string) => query.get(name) ?? fallback

const skies: Record<BiomeId, [string, string, string, string]> = {
  lucas: ['#0b0b0d', '#17171a', '#1d1d20', '#2b2b2f'],
  natal: ['#33476b', '#6d7f9f', '#a9b8cf', '#c9d5e6'],
  praia: ['#7fbce8', '#bfe0f2', '#2f8fae', '#e8d7ad'],
  serra: ['#e6cd9b', '#cdb98f', '#5d6b3d', '#48532c'],
  mistico: ['#0f1f58', '#23728f', '#3a4f9a', '#c79ad8']
}

function paintWorld(canvas: HTMLCanvasElement, biome: BiomeId) {
  const context = canvas.getContext('2d')!
  const width = (canvas.width = innerWidth)
  const height = (canvas.height = innerHeight)
  const [sky, haze, far, near] = skies[biome]
  context.fillStyle = sky
  context.fillRect(0, 0, width, height)
  context.fillStyle = haze
  context.fillRect(0, height * 0.3, width, height * 0.2)
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  context.fillStyle = far
  for (let x = 0; x < width; x += 40) context.fillRect(x, height * (0.5 - random() * 0.16), 41, height)
  context.fillStyle = near
  context.fillRect(0, height * 0.55, width, height)
  context.fillStyle = '#00000018'
  for (let i = 0; i < 900; i++) context.fillRect(random() * width, height * (0.55 + random() * 0.45), 3 + random() * 16, 2)
  const unit = Math.min(width, height) * 0.16
  context.fillStyle = '#00000055'
  context.beginPath()
  context.ellipse(width / 2, height * 0.7, unit * 1.1, unit * 0.22, 0, 0, 7)
  context.fill()
  context.fillStyle = '#5a1f1f'
  context.fillRect(width / 2 - unit * 0.8, height * 0.7 - unit * 0.75, unit * 1.6, unit * 0.62)
  context.fillStyle = '#26262a'
  context.fillRect(width / 2 - unit * 0.6, height * 0.7 - unit * 1.15, unit * 1.2, unit * 0.46)
  for (const side of [-0.72, 0.42]) context.fillRect(width / 2 + unit * side, height * 0.7 - unit * 0.3, unit * 0.3, unit * 0.34)
}

const vector = (x: number, y: number, z: number) => ({ x, y, z }) as unknown as CarState['position']

function fakePoints(count: { projects: number; socials: string[]; jobs: number; downloads: string[] }): MapPoint[] {
  const points: MapPoint[] = []
  const say = (en: string, pt = en): Text => ({ en, pt })
  for (let i = 0; i < count.projects; i++) {
    const turn = (i / count.projects) * Math.PI * 2
    points.push({ id: `project-${i}`, x: Math.cos(turn) * 72, z: Math.sin(turn) * 72, icon: 'projects', label: say(`Project ${i + 1}`, `Projeto ${i + 1}`), request: { kind: 'project', index: i } })
  }
  count.socials.forEach((id, i) => points.push({ id: `social-${id}`, x: -40 + i * 28, z: 306, icon: 'link', label: say(id), request: { kind: 'social', id } }))
  for (let i = 0; i < count.jobs; i++) points.push({ id: `job-${i}`, x: -338 - i * 24, z: -44 - i * 9, icon: 'job', label: say(`Stop ${i + 1}`, `Parada ${i + 1}`), request: { kind: 'jobs', index: i } })
  count.downloads.forEach((id, i) => points.push({ id: `gift-${id}`, x: -26 + i * 11, z: -344, icon: 'gift', label: say(id), request: { kind: 'downloads', id } }))
  points.push({ id: 'summit', x: -440, z: -78, icon: 'peak', label: say('Summit', 'Topo'), request: { kind: 'about' } })
  return points
}

function board(names: string[]) {
  const [width, height] = get('frame', '390x844').split('x')
  const holder = document.createElement('div')
  holder.className = 'board'
  document.body.style.overflow = 'auto'
  document.body.style.height = 'auto'
  let waiting = names.length
  for (const name of names) {
    const frame = document.createElement('iframe')
    const inner = new URLSearchParams(query)
    inner.delete('board')
    inner.set('screen', name.split('~')[0])
    for (const extra of name.split('~').slice(1)) inner.set(...(extra.split(':') as [string, string]))
    frame.width = width
    frame.height = height
    frame.src = `${location.pathname}?${inner}`
    frame.onload = () => {
      const poll = setInterval(() => {
        if (!frame.contentWindow!.__ready) return
        clearInterval(poll)
        if (--waiting === 0) setTimeout(() => (window.__ready = true), 300)
      }, 50)
    }
    holder.append(frame)
  }
  document.body.append(holder)
}

declare global {
  interface Window {
    __ready?: boolean
    __ui?: Ui
    __input?: Input
    __events?: Events
    __log?: string[]
  }
}

async function page() {
  const canvas = document.createElement('canvas')
  canvas.id = 'world'
  document.body.append(canvas)
  const root = document.createElement('div')
  document.body.append(root)

  const screen = get('screen', 'loader')
  const biome = get('bg', 'lucas') as BiomeId
  const touch = query.has('touch') ? get('touch', '0') === '1' : matchMedia('(pointer: coarse)').matches
  const lang = query.has('lang') ? (get('lang', 'en') as 'en' | 'pt') : detectLang()
  if (query.has('fresh')) localStorage.clear()
  const portfolio = await loadPortfolio()
  const events = new Events()
  const log: string[] = (window.__log = [])
  for (const name of ['start', 'panel', 'pause', 'travel', 'respawn', 'horn', 'language', 'biome'] as const) events.on(name, (payload: unknown) => log.push(`${name} ${JSON.stringify(payload ?? null)}`))

  const ui = new Ui({ root, events, portfolio, lang, touch })
  const input = new Input({ target: canvas, root: ui.element, events, touch, lang })
  ui.attach(input)
  Object.assign(window, { __ui: ui, __input: input, __events: events })

  ui.setWorld(worldFromLayout(layout as never, fakePoints({ projects: portfolio.projects.length, socials: portfolio.socials.map((item) => item.id), jobs: portfolio.jobs.length, downloads: portfolio.downloads.map((item) => item.id) })))
  ui.onCapture = () => new Promise((resolve) => canvas.toBlob(resolve))
  ui.onPhotoMode = (active) => log.push(`photo ${active}`)
  paintWorld(canvas, biome)
  addEventListener('resize', () => paintWorld(canvas, biome))

  const roads = [...layout.roads.ring_nw.points, ...layout.roads.ring_sw.points, ...layout.roads.beach.points, ...layout.roads.ring_e.points]
  const start: Record<BiomeId, number> = { lucas: 180, natal: 4, praia: 470, serra: 228, mistico: 300 }
  let at = Number(get('at', String(start[biome])))
  const car = { position: vector(0, 0, 0), forward: vector(0, 0, -1), speed: 0 } as unknown as CarState
  if (biome === 'lucas') Object.assign(car.position, { x: 34, y: 14, z: 42 })
  const place = (step: number) => {
    const [x, y, z] = roads[Math.floor(step) % roads.length]
    const [nx, , nz] = roads[(Math.floor(step) + 2) % roads.length]
    const length = Math.hypot(nx - x, nz - z) || 1
    Object.assign(car.position, { x, y, z })
    Object.assign(car.forward, { x: (nx - x) / length, y: 0, z: (nz - z) / length })
  }
  if (biome !== 'lucas') place(at)

  const still = get('still', '1') === '1'
  let speed = Number(get('speed', '64')) / 3.6
  let last = performance.now()
  let time = 0
  let lap: number | null = null
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    time += dt
    input.update(dt)
    if (!still && !ui.modal) {
      speed = Math.max(0, Math.min(38, speed + (input.throttle * 11 - input.brake * 22 - 2.4) * dt))
      at += (speed * dt) / 2
      place(at)
    }
    car.speed = speed
    if (lap !== null) ui.lap((lap += dt), 68.112)
    ui.update({ dt, time }, car)
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)

  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
  const started = new Promise<void>((resolve) => events.on('start', () => resolve()))
  const drive = async () => {
    ui.ready()
    ui.start()
    await started
    events.emit('biome', { id: biome })
    ui.counter(54, 55)
  }
  const prompt = { id: 'p1', label: { en: 'View project', pt: 'Ver projeto' }, hint: { en: 'lucas-lima.xyz', pt: 'lucas-lima.xyz' } }
  const open = async (request: Request) => {
    await drive()
    ui.open(request)
  }

  if (screen === 'loader') ui.progress(Number(get('ratio', '0.64')), { en: 'forest and river', pt: 'mata e rio' })
  else if (screen === 'boot') ui.progress(0.04)
  else if (screen === 'ready') ui.ready()
  else if (screen === 'fail') ui.fail()
  else if (screen === 'live') {
    for (let i = 0; i <= 10; i++) setTimeout(() => (i < 10 ? ui.progress(i / 10, { en: 'forest and river', pt: 'mata e rio' }) : ui.ready()), i * 200)
    events.on('start', () => {
      events.emit('biome', { id: biome })
      ui.counter(54, 55)
      setTimeout(() => {
        ui.prompt(prompt)
        input.on('interact', () => events.emit('panel', { request: { kind: 'project', index: 2 } }))
      }, 4000)
    })
  } else if (screen === 'arrival') {
    if (query.has('lap')) ui.lap((lap = 41.2), 68.112)
    await drive()
    await wait(2200)
    events.emit('biome', { id: get('to', 'natal') as BiomeId })
    if (query.has('toast')) ui.toast({ en: 'FIVE POINTS.', pt: 'CINCO PONTAS.' }, { en: 'achievement: Drive into all five biomes.', pt: 'conquista: Passe pelos cinco biomas.' }, 'trophy')
  }
  else if (['drive', 'prompt', 'lap', 'lapdone', 'toast', 'photo'].includes(screen)) {
    await drive()
    await wait(3400)
    if (screen === 'prompt' || screen === 'toast') ui.prompt(prompt)
    if (screen === 'lap') lap = 41.2
    if (screen === 'lapdone') events.emit('lap', { seconds: 66.902, best: 66.902 })
    if (screen === 'toast') {
      events.emit('strike', { pins: 8 })
      ui.achievements.projectSeen('x')
      ui.toast({ en: 'UNWRAPPED.', pt: 'DESEMBRULHADO.' }, { en: 'achievement: Open a gift in the village.', pt: 'conquista: Abra um presente na vila.' }, 'trophy')
    }
    if (screen === 'photo') ui.photo()
  } else if (screen === 'project') await open({ kind: 'project', index: Number(get('index', '2')) })
  else if (screen === 'jobs') await open({ kind: 'jobs', index: query.has('index') ? Number(get('index', '3')) : undefined })
  else if (screen === 'social') await open({ kind: 'social', id: get('id', 'gmail') })
  else if (screen === 'downloads') await open({ kind: 'downloads', id: query.get('id') ?? undefined })
  else if (screen === 'wardrobe') {
    await open({ kind: 'achievements' })
    ui.open({ kind: 'achievements', part: 'wardrobe', reward: query.get('reward') ?? undefined })
  } else if (screen === 'early') {
    ui.progress(0.3)
    ui.open({ kind: 'menu' })
  } else {
    if (query.has('from')) await open({ kind: 'menu' })
    await open({ kind: screen } as Request)
  }

  await Promise.race([Promise.all([...document.images].map((image) => image.decode().catch(() => {}))), wait(4000)])
  await document.fonts.ready
  await wait(Number(get('settle', '500')))
  window.__ready = true
}

if (query.has('board')) board(get('board', '').split(','))
else await page()
