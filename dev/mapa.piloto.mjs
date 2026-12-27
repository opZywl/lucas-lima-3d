import { readFileSync } from 'node:fs'
import { createIsland, layout } from './fisica.island.ts'
import { riverCurrent } from '../src/water/flow.ts'
import { Search } from '../src/ui/map/search.ts'
import { Ways, cellOf } from '../src/ui/map/ways.ts'

const root = new URL('../', import.meta.url)
const DT = 1 / 60
const REST = { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false }
const GRIP = 6
const BRAKES = 6
const SLOWEST = 4.6
const NARROW = 8
const DONE = 7

const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle))

const paces = (path) => {
  const run = [0]
  for (let i = 1; i < path.length; i++) run.push(run[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
  const most = path.map((_, i) => {
    let a = i
    let b = i
    while (a > 0 && run[i] - run[a] < 5) a--
    while (b < path.length - 1 && run[b] - run[i] < 5) b++
    if (a === i || b === i) return 99
    const [px, pz] = [path[i][0] - path[a][0], path[i][1] - path[a][1]]
    const [qx, qz] = [path[b][0] - path[i][0], path[b][1] - path[i][1]]
    const bend = Math.abs(Math.atan2(px * qz - pz * qx, px * qx + pz * qz))
    return Math.max(SLOWEST, Math.sqrt((GRIP * (run[b] - run[a])) / 2 / Math.max(bend, 1e-3)))
  })
  for (let i = most.length - 2; i >= 0; i--) most[i] = Math.min(most[i], Math.sqrt(most[i + 1] ** 2 + 2 * BRAKES * (run[i + 1] - run[i])))
  return { run, most }
}

export const createDriver = async () => {
  const ways = new Ways(readFileSync(new URL('public/assets/terrain/map_ways.bin', root)))
  const search = new Search(ways, Object.values(layout.roads))
  const { physics, vehicle, state, events } = await createIsland()
  physics.setWaves(null, riverCurrent(layout))
  let respawns = 0
  events.on('respawn', () => respawns++)

  const plan = (from, to) => {
    search.begin(from.x, from.z, to.x, to.z)
    while (!search.step(50));
    const route = search.route()
    return route && { ...route, path: Array.from({ length: route.count }, (_, i) => [route.points[i * 2], route.points[i * 2 + 1]]) }
  }

  const drive = (from, to, { brisk = 12, limit = 320 } = {}) => {
    const { path, length } = plan(from, to)
    const { run, most } = paces(path)
    const [first, second] = [path[0], path[Math.min(2, path.length - 1)]]
    vehicle.respawn({ x: from.x, z: from.z, yaw: Math.atan2(first[0] - second[0], first[1] - second[1]), ...(from.y === undefined ? {} : { y: from.y + 0.3 }), ...(from.afloat ? { afloat: true } : {}) })
    for (let t = 0; t < 0.8; t += DT) {
      vehicle.setInput(REST)
      physics.update(DT)
    }
    const seen = { length, time: 0, still: 0, where: '', off: 0 }
    let at = 0
    let wait = 0
    respawns = 0
    while (seen.time < limit && !respawns) {
      const { x, y, z } = state.position
      if (Math.hypot(to.x - x, to.z - z) < DONE) break
      let best = Infinity
      for (let i = at; i < Math.min(path.length, at + 40); i++) {
        const gap = Math.hypot(path[i][0] - x, path[i][1] - z)
        if (gap >= best) continue
        best = gap
        at = i
      }
      let aim = at
      while (aim < path.length - 1 && run[aim] - run[at] < 2.6 + state.speed * 0.3) aim++
      const turn = wrap(Math.atan2(x - path[aim][0], z - path[aim][1]) - Math.atan2(-state.forward.x, -state.forward.z))
      const sharp = Math.abs(turn)
      const over = state.speed - (state.afloat ? 99 : Math.min(ways.tight(cellOf(x, z)) ? NARROW : brisk, brisk, most[at], sharp > 0.7 ? 6 : 99))
      vehicle.setInput({ throttle: over > 0 ? 0 : 1, brake: over > 1.5 ? Math.min(1, over / 6) : 0, steer: Math.max(-1, Math.min(1, -turn * 2.1)), handbrake: 0, boost: false })
      physics.update(DT)
      seen.time += DT
      seen.off = Math.max(seen.off, at > 4 ? best : 0)
      wait = state.speed < 1 ? wait + DT : 0
      if (wait > seen.still) Object.assign(seen, { still: wait, where: `(${x.toFixed(0)}, ${y.toFixed(1)}, ${z.toFixed(0)})` })
      if (wait > 6) break
    }
    const { x, z } = state.position
    return { ...seen, left: Math.hypot(to.x - x, to.z - z), respawns, afloat: !!state.afloat, end: [x, z] }
  }

  return { ways, plan, drive, physics, state }
}
