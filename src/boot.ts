import { openEarly } from './audio/audio'
import { early } from './core/early'
import { Events } from './core/events'
import { again, shelve, steady, tidy, within } from './core/net'
import { LIGHT, PLAIN, offer, onTrouble, rescue, step, tookAway } from './core/rescue'
import { Input } from './input/input'
import type { Sketch } from './opening/sketch'
import { streamed } from './physics/stream'
import { loadPortfolio } from './portfolio/data'
import type { BiomeId, Tier } from './types'
import { Ui, detectLang } from './ui/ui'
import type { World } from './world/world'

const FETCHED = 0.42
const MADE = 0.36
const SHOWN = 0.22
const PAINTED = 420

declare global {
  interface Window {
    __ahead?: Record<string, Promise<Response>>
    __later?: string[]
  }
}

export interface BootOptions {
  canvas: HTMLCanvasElement
  query: URLSearchParams
  sketch: Sketch | null
}

export async function boot({ canvas, query, sketch }: BootOptions) {
  const root = document.querySelector<HTMLElement>('#ui')!
  const touch = matchMedia('(pointer: coarse)').matches
  const events = new Events()
  const lang = detectLang()
  const biome = query.get('biome') as BiomeId | null
  steady(globalThis, within(import.meta.env.BASE_URL, location.href), location.href)
  for (const [url, answer] of Object.entries(window.__ahead ?? {})) shelve(url, answer)
  const arriving = again(() => import('./world/world'))
  let tell = (_: number) => {}
  void early(
    biome ?? 'lucas',
    (share) => {
      sketch?.progress(share * FETCHED)
      tell(share * SHOWN)
    },
    import.meta.env.PROD ? streamed : undefined,
    window.__later
  )
  setTimeout(openEarly, 60)
  const portfolio = await loadPortfolio()
  const ui = new Ui({ root, events, portfolio, lang, touch })
  const input = new Input({ target: canvas, root: ui.element, events, touch, lang })
  ui.attach(input)
  tell = (share) => ui.progress(share)

  const spot = query.get('at')?.split(',').map(Number)
  const chosen = ui.settings.values.quality
  const webgl = query.get('gl') === 'webgl' || step >= PLAIN
  let world: World | null = null
  const modern = () => world?.engine.quality.webgpu ?? (!webgl && 'gpu' in navigator)
  let settled = false
  let saving = false

  onTrouble((trouble) => {
    if (saving || (trouble === 'broken' && settled)) return
    saving = true
    world?.keep()
    void rescue(modern(), trouble === 'lost' && !!world?.started && tookAway()).then((saved) => {
      if (saved) return
      if (world) offer('The graphics stopped. Open again', 'A imagem travou. Abrir de novo')
      else ui.fail()
    })
  })
  events.on('start', () => (settled = true))

  let leaving = false
  addEventListener('pagehide', () => (leaving = true))
  addEventListener('pageshow', () => (leaving = false))
  document.addEventListener('visibilitychange', () => {
    if (saving || leaving || !world?.started) return
    if (document.hidden) world.keep()
    else world.forget()
  })

  try {
    const { World } = await arriving
    world = await World.create({
      canvas,
      events,
      ui,
      input,
      portfolio,
      webgl,
      tier: (query.get('tier') as Tier | null) ?? (step >= LIGHT ? 'low' : chosen === 'auto' ? undefined : chosen),
      at: spot ? { x: spot[0], z: spot[1], yaw: ((spot[2] ?? 0) * Math.PI) / 180, biome: biome ?? undefined } : undefined,
      progress: (ratio, label) => {
        ui.progress(ratio, label)
        if (ratio > SHOWN) sketch?.progress(FETCHED + Math.min(1, ratio / MADE) * (1 - FETCHED) * 0.9)
      }
    })
    await sketch?.finish()
    world.run()
    ui.ready(world.near)
    if (sketch) setTimeout(() => void sketch.leave(), PAINTED)
    Object.assign(window, { __world: world, __open: true })
    if (query.has('go')) {
      world.opening.skip()
      ui.start()
    }
    await world.whole
    settled = true
    tidy()
    Object.assign(window, { __ready: true })
  } catch (error) {
    console.error(error)
    if (saving || (await rescue(modern()))) return
    void sketch?.finish()
    ui.fail()
  }
}
