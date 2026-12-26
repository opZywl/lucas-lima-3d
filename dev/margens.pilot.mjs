import { readFileSync } from 'node:fs'
import { createIsland, layout } from './fisica.island.ts'
import { riverCurrent } from '../src/water/flow.ts'

const FAR = { big: 60, small: 22 }
const DT = 1 / 60
const GRIP = 9
const BRAKES = 6
const REST = { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false }

export const lanes = JSON.parse(readFileSync(new URL('./margens.lanes.json', import.meta.url), 'utf8'))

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
    return Math.max(6.5, Math.sqrt((GRIP * (run[b] - run[a])) / 2 / Math.max(bend, 1e-3)))
  })
  for (let i = most.length - 2; i >= 0; i--) most[i] = Math.min(most[i], Math.sqrt(most[i + 1] ** 2 + 2 * BRAKES * (run[i + 1] - run[i])))
  return { run, most }
}

export const createPilot = async (extra = []) => {
  const { physics, vehicle, state, events, statics } = await createIsland()
  physics.setWaves(null, riverCurrent(layout))
  if (extra.length) physics.addStatics(extra)
  let wrecks = 0
  let respawns = 0
  events.on('wreck', () => wrecks++)
  events.on('respawn', () => respawns++)

  const settle = (seconds) => {
    for (let t = 0; t < seconds; t += DT) {
      vehicle.setInput(REST)
      physics.update(DT)
    }
  }

  const follow = (path, { boost = false, limit = 90, brisk = 99 } = {}) => {
    const { run, most } = paces(path)
    const goal = path[path.length - 1]
    const seen = { time: 0, slowest: 99, longest: 0, where: '', drift: 0, upright: 1, leaned: '', trail: [] }
    let at = 0
    let still = 0
    wrecks = respawns = 0
    while (seen.time < limit) {
      const { x, y, z } = state.position
      let best = Infinity
      for (let i = at; i < Math.min(path.length, at + 40); i++) {
        const gap = Math.hypot(path[i][0] - x, path[i][1] - z)
        if (gap < best) {
          best = gap
          at = i
        }
      }
      if (Math.hypot(goal[0] - x, goal[1] - z) < 5) break
      let aim = at
      while (aim < path.length - 1 && run[aim] - run[at] < 4.5 + state.speed * 0.32) aim++
      const turn = wrap(Math.atan2(-(path[aim][0] - x), -(path[aim][1] - z)) - Math.atan2(-state.forward.x, -state.forward.z))
      const sharp = Math.abs(turn)
      const over = state.speed - (state.afloat ? 99 : Math.min(brisk, most[at], sharp > 0.7 ? 7 : 99))
      vehicle.setInput({ throttle: over > 0 ? 0 : 1, brake: over > 1.5 ? Math.min(1, over / 6) : 0, steer: Math.max(-1, Math.min(1, -turn * 2.1)), handbrake: 0, boost: boost && sharp < 0.5 && over < -2 })
      physics.update(DT)
      seen.time += DT
      const here = `(${x.toFixed(0)}, ${y.toFixed(1)}, ${z.toFixed(0)})`
      const upright = 1 - 2 * (state.quaternion.x ** 2 + state.quaternion.z ** 2)
      if (upright < seen.upright) Object.assign(seen, { upright, leaned: here })
      if (at > 4) seen.drift = Math.max(seen.drift, best)
      still = state.speed < 1 ? still + DT : 0
      if (still > seen.longest) Object.assign(seen, { longest: still, where: here })
      if (seen.time > 2) seen.slowest = Math.min(seen.slowest, state.speed)
      if (Math.floor(seen.time * 2) !== Math.floor((seen.time - DT) * 2)) seen.trail.push(`${seen.time.toFixed(1)}s ${here} ${state.speed.toFixed(0)}${state.afloat ? 'b' : ''}`)
      if (still > 6 || wrecks || respawns || upright < -0.2) break
    }
    const { x, y, z } = state.position
    const arrived = Math.hypot(goal[0] - x, goal[1] - z) < 5
    return { ...seen, arrived, wrecks, respawns, afloat: state.afloat, end: `(${x.toFixed(0)}, ${y.toFixed(1)}, ${z.toFixed(0)})`, good: arrived && seen.longest <= 1.5 && !wrecks && !respawns }
  }

  const climb = ({ big, level, mouth, bearing, up }, { side = 0, boost = false } = {}) => {
    const lean = ((bearing + side) * Math.PI) / 180
    const far = big ? FAR.big : FAR.small
    vehicle.respawn({ x: mouth[0] - Math.sin(lean) * far, y: level + 0.5, z: mouth[2] + Math.cos(lean) * far, yaw: -lean, speed: boost ? 20 : 10 })
    settle(0.3)
    return follow(up, { boost })
  }

  const descend = ({ mouth, bearing, up, out }) => {
    const angle = (bearing * Math.PI) / 180
    const path = [...up].reverse()
    for (let d = 3; d <= out; d += 3) path.push([mouth[0] - Math.sin(angle) * d, mouth[2] + Math.cos(angle) * d])
    const [a, b] = [path[0], path[3]]
    vehicle.respawn({ x: a[0], z: a[1], yaw: Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])) })
    settle(0.6)
    const seen = follow(path, { brisk: 16 })
    return { ...seen, good: seen.good && seen.afloat }
  }

  return { climb, descend, statics, state, physics }
}
