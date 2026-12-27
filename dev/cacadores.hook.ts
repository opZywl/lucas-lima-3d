import { CLEARINGS as camp, LAWNS as yard } from '../src/hunt/camp/site'
import { CLEARINGS, LAWNS } from '../src/shores/rules/lawns'

if (!(CLEARINGS as any[]).includes(camp[0])) {
  ;(CLEARINGS as any[]).push(...camp)
  ;(LAWNS as any[]).push(...yard)
}
await import('../src/main')
const page = window as any
const wait = (ms = 60) => new Promise((done) => setTimeout(done, ms))
while (!page.__open) await wait()
const world = page.__world
const { engine } = world
await world.whole
const spent: number[] = []
page.__long = []
new PerformanceObserver((list) => page.__long.push(...list.getEntries().map((entry) => Math.round(entry.duration)))).observe({ type: 'longtask' })
if (!world.hunt) {
  const start = performance.now()
  const { Hunt } = await import('../src/hunt/hunt')
  world.hunt = await Hunt.create(world)
  page.__made = Math.round(performance.now() - start)
  await engine.enter(world.hunt.group)
  page.__entered = Math.round(performance.now() - start)
  world.parts.push(world.hunt)
}
const update = world.hunt.update.bind(world.hunt)
world.hunt.update = (frame: any) => {
  const t = performance.now()
  update(frame)
  spent.push(performance.now() - t)
  if (spent.length > 900) spent.splice(0, 300)
}
page.__cost = () => {
  const list = spent.slice(-240).sort((a, b) => a - b)
  return { ms: Number((list.reduce((sum, v) => sum + v, 0) / list.length).toFixed(3)), p95: Number(list[Math.floor(list.length * 0.95)]?.toFixed(3)), triangles: world.hunt.troupe.triangles, chunks: world.hunt.troupe.crowd.chunks, glows: world.hunt.glow.count }
}
page.__hunted = true
