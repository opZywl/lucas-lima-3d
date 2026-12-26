import { openEarly } from './audio/audio'
import { early } from './core/early'
import { Events } from './core/events'
import { again, steady } from './core/net'
import { Input } from './input/input'
import { streamed } from './physics/stream'
import { loadPortfolio } from './portfolio/data'
import type { BiomeId, Tier } from './types'
import { Ui, detectLang } from './ui/ui'

const canvas = document.querySelector('canvas')!
const root = document.querySelector<HTMLElement>('#ui')!
const query = new URLSearchParams(location.search)
const touch = matchMedia('(pointer: coarse)').matches
const events = new Events()
const lang = detectLang()
const biome = query.get('biome') as BiomeId | null
steady(globalThis, (url) => url.origin === location.origin && url.pathname.startsWith(import.meta.env.BASE_URL), location.href)
const arriving = again(() => import('./world/world'))
void early(biome ?? 'lucas')
if (import.meta.env.PROD) void streamed()
setTimeout(openEarly, 60)
const portfolio = await loadPortfolio()
const ui = new Ui({ root, events, portfolio, lang, touch })
const input = new Input({ target: canvas, root: ui.element, events, touch, lang })
ui.attach(input)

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
    progress: (ratio, label) => ui.progress(ratio, label)
  })
  world.run()
  ui.progress(1)
  ui.ready(world.whole)
  Object.assign(window, { __world: world, __open: true })
  if (query.has('go')) ui.start()
  await world.whole
  Object.assign(window, { __ready: true })
} catch (error) {
  console.error(error)
  ui.fail()
}
