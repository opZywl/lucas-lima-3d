import { openEarly } from './audio/audio'
import { early } from './core/early'
import { Events } from './core/events'
import { again, steady } from './core/net'
import { Input } from './input/input'
import type { Sketch } from './opening/sketch'
import { streamed } from './physics/stream'
import { loadPortfolio } from './portfolio/data'
import type { BiomeId, Tier } from './types'
import { Ui, detectLang } from './ui/ui'

const FETCHED = 0.42
const MADE = 0.36
const SHOWN = 0.22
const PAINTED = 420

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
  steady(globalThis, (url) => url.origin === location.origin && url.pathname.startsWith(import.meta.env.BASE_URL), location.href)
  const arriving = again(() => import('./world/world'))
  let tell = (_: number) => {}
  void early(biome ?? 'lucas', (share) => {
    sketch?.progress(share * FETCHED)
    tell(share * SHOWN)
  })
  if (import.meta.env.PROD) void streamed()
  setTimeout(openEarly, 60)
  const portfolio = await loadPortfolio()
  const ui = new Ui({ root, events, portfolio, lang, touch })
  const input = new Input({ target: canvas, root: ui.element, events, touch, lang })
  ui.attach(input)
  tell = (share) => ui.progress(share)

  const spot = query.get('at')?.split(',').map(Number)
  const chosen = ui.settings.values.quality

  try {
    const { World } = await arriving
    const world = await World.create({
      canvas,
      events,
      ui,
      input,
      portfolio,
      webgl: query.get('gl') === 'webgl',
      tier: (query.get('tier') as Tier | null) ?? (chosen === 'auto' ? undefined : chosen),
      at: spot ? { x: spot[0], z: spot[1], yaw: ((spot[2] ?? 0) * Math.PI) / 180, biome: biome ?? undefined } : undefined,
      progress: (ratio, label) => {
        ui.progress(ratio, label)
        if (ratio > SHOWN) sketch?.progress(FETCHED + Math.min(1, ratio / MADE) * (1 - FETCHED) * 0.9)
      }
    })
    await sketch?.finish()
    world.run()
    ui.ready(world.whole)
    if (sketch) setTimeout(() => void sketch.leave(), PAINTED)
    Object.assign(window, { __world: world, __open: true })
    if (query.has('go')) {
      world.opening.skip()
      ui.start()
    }
    await world.whole
    Object.assign(window, { __ready: true })
  } catch (error) {
    console.error(error)
    void sketch?.finish()
    ui.fail()
  }
}
