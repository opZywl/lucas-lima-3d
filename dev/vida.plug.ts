import type { Biome } from '../src/biomes/biome.ts'
import { Life } from '../src/life/life.ts'

export async function plug() {
  const world = (window as any).__world
  if (world.life ?? (window as any).__life) return 'already there'
  const { engine } = world
  const life = await Life.create({ ctx: engine.ctx, engine })
  await world.regions.invite((biome: Biome) => life.add(biome))
  life.company = () => world.people?.bodies() ?? []
  const update = life.update.bind(life)
  const cost = { sum: 0, count: 0, worst: 0 }
  life.update = (frame) => {
    const start = performance.now()
    update(frame)
    const spent = performance.now() - start
    cost.sum += spent
    cost.count++
    cost.worst = Math.max(cost.worst, spent)
  }
  world.parts.push(life)
  const frames = async (count: number) => {
    const { info } = engine.ctx.renderer
    const seen = { calls: [] as number[], triangles: [] as number[] }
    for (let i = 0; i < count; i++) {
      await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))
      seen.calls.push(info.render.drawCalls)
      seen.triangles.push(info.render.triangles)
    }
    const middle = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1]
    return [middle(seen.calls), middle(seen.triangles)]
  }
  Object.assign(window, {
    __life: life,
    __diff: async () => {
      const root = engine.ctx.scene.getObjectByName('life')
      const shown = await frames(15)
      root.visible = false
      await frames(3)
      const hidden = await frames(15)
      root.visible = true
      return { calls: shown[0] - hidden[0], triangles: shown[1] - hidden[1], scene: shown[0] }
    },
    __cost: () => {
      const { info } = engine.ctx.renderer
      const drawn = { chunks: life.flock.chunks, triangles: life.flock.chunks * 32 }
      const out = { ms: Number((cost.sum / Math.max(1, cost.count)).toFixed(3)), worst: Number(cost.worst.toFixed(2)), ...drawn, scene: info.render.drawCalls, total: info.render.triangles, frame: Number((engine.average * 1000).toFixed(1)) }
      cost.sum = cost.count = cost.worst = 0
      return out
    }
  })
  return 'plugged'
}

export function park(x: number, z: number, degrees: number) {
  const world = (window as any).__world
  const { engine, vehicle, rig } = world
  vehicle.respawn({ x, y: engine.ground.height(x, z) + 1, z, yaw: (degrees * Math.PI) / 180 })
  engine.climate.settle(x, z)
  rig.snap(engine.ctx.car)
  engine.focus.copy(engine.ctx.car.position)
  return 'parked'
}
