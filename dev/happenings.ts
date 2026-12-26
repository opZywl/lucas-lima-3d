import { Group } from 'three/webgpu'
import { Blast } from '../src/blast/blast'
import { early } from '../src/core/early'
import { Events } from '../src/core/events'
import { Input } from '../src/input/input'
import { loadPortfolio } from '../src/portfolio/data'
import { Progress } from '../src/progress/progress'
import type { BiomeId, Tier } from '../src/types'
import { Ui, detectLang } from '../src/ui/ui'
import { World } from '../src/world/world'
import { bot } from './happenings.bot.js'

const query = new URLSearchParams(location.search)
const canvas = document.querySelector('canvas')!
const root = document.querySelector<HTMLElement>('#ui')!
const touch = query.has('touch')
const events = new Events()
const lang = (query.get('lang') as 'pt' | 'en' | null) ?? detectLang()
const biome = query.get('biome') as BiomeId | null

if (query.has('solo')) {
  const quiet = (name: string) => async () => ({ group: Object.assign(new Group(), { name }), update() {}, confetti() {}, drop() {}, explode() {} }) as never
  Progress.create = quiet('progress')
  if (query.get('solo') !== 'blast') Blast.create = quiet('blast')
}

void early(biome ?? 'lucas')
const portfolio = await loadPortfolio()
const ui = new Ui({ root, events, portfolio, lang, touch })
const input = new Input({ target: canvas, root: ui.element, events, touch, lang })
ui.attach(input)
const spot = query.get('at')?.split(',').map(Number)
const world = await World.create({
  canvas,
  events,
  ui,
  input,
  portfolio,
  webgl: query.get('gl') === 'webgl',
  tier: (query.get('tier') as Tier | null) ?? undefined,
  at: spot ? { x: spot[0], z: spot[1], yaw: ((spot[2] ?? 0) * Math.PI) / 180, biome: biome ?? undefined } : undefined,
  progress: (ratio, label) => ui.progress(ratio, label)
})
world.run()
ui.progress(1)
ui.ready()
ui.start()
Object.assign(window, { __world: world })
const arrived = async () => {
  if (query.has('quick')) while (!world.happenings) await new Promise((done) => setTimeout(done, 100))
  bot(world)
  Object.assign(window, { __ready: true })
}
void arrived()
