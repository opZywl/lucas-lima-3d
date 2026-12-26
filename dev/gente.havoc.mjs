import { FLOOR, seatsOf } from '../src/blast/name.ts'
import { dice } from '../src/people/mind/dice.ts'
import { FORM, measure, POSE } from '../src/people/mind/things.ts'
import { createIsland } from './fisica.island.ts'
import { createTown, PLACES } from './gente.town.mjs'

const args = process.argv.slice(2)
const flag = (name, normal) => {
  const i = args.indexOf(`--${name}`)
  return i < 0 ? normal : args[i + 1]
}
const DT = 1 / Number(flag('fps', 60))
const SECONDS = Number(flag('seconds', 60))
const luck = dice(Number(flag('seed', 5)))
const WIDE = { L: 2.09, U: 2.52, C: 2.54, A: 2.76, S: 2.48, I: 0.66, M: 3.42 }
const island = await createIsland({ regions: PLACES, loose: true })
const { physics, vehicle, state, ground } = island
physics.addDynamics(seatsOf((char) => WIDE[char] ?? 2.4).map(({ x, z, yaw, wide }, i) => ({ id: `blast/name/${i}`, mass: 72, impact: 'wood', at: [x, FLOOR, z], yaw, parts: [{ shape: 'box', half: [wide / 2, 1.6, 0.5], at: [0, 1.6, 0] }], sleeping: true })))
const { packsOf } = await import('./gente.town.mjs')
const town = await createTown({ ground, packs: packsOf(), state, things: physics.dynamics, capacity: 80 })
physics.addWalkers(town.people.length)
const { dynamics } = physics
const { mind, people } = town
const forms = new Map()
const formOf = (i) => {
  if (!forms.has(i)) forms.set(i, measure(dynamics.bodies[i]))
  return forms.get(i)
}
const deep = (i, x, y, z) => {
  const { pose } = dynamics
  const s = i * POSE
  const form = formOf(i)
  const rx = x - pose[s]
  const ry = y - pose[s + 1]
  const rz = z - pose[s + 2]
  if (rx * rx + ry * ry + rz * rz > 36) return -1
  const [a, b, c, w] = [pose[s + 3], pose[s + 4], pose[s + 5], pose[s + 6]]
  const u = rx * (1 - 2 * (b * b + c * c)) + ry * 2 * (a * b + w * c) + rz * 2 * (a * c - w * b)
  const v = rx * 2 * (a * b - w * c) + ry * (1 - 2 * (a * a + c * c)) + rz * 2 * (b * c + w * a)
  const t = rx * 2 * (a * c + w * b) + ry * 2 * (b * c - w * a) + rz * (1 - 2 * (a * a + b * b))
  let most = -1
  for (let f = 0; f < form.length; f += FORM) most = Math.max(most, Math.min(form[f + 3] - Math.abs(u - form[f]), form[f + 4] - Math.abs(v - form[f + 1]), form[f + 5] - Math.abs(t - form[f + 2])))
  return most
}
const cost = []
const real = mind.clutter.update.bind(mind.clutter)
mind.clutter.update = (one, dt) => {
  const from = performance.now()
  real(one, dt)
  cost.push(performance.now() - from)
}
const PLACES_AT = { lucas: [0, 62, 0], natal: [0, -290, 0], praia: [14, 290, 3.14], serra: [-292, 6, 1.57] }
for (const [name, [x, z, yaw]] of Object.entries(PLACES_AT)) {
  if (flag('only', name) !== name) continue
  vehicle.respawn({ x, z, yaw, y: ground.height(x, z) + 0.5 })
  for (let i = 0; i < 40; i++) {
    physics.update(DT)
    town.step(DT)
  }
  const tally = { frames: 0, car: 0, resting: 0, moving: 0, leap: 0, fly: 0, bonk: 0, broken: 0 }
  const bad = new Map()
  const was = new Map()
  cost.length = 0
  let input = {}
  for (let i = 0; i < SECONDS / DT; i++) {
    if (i % Math.round(0.8 / DT) === 0) input = { throttle: luck() < 0.85 ? 1 : 0, brake: luck() < 0.15 ? 1 : 0, steer: luck() < 0.4 ? 0 : luck() < 0.5 ? -1 : 1, handbrake: luck() < 0.15 ? 1 : 0, boost: luck() < 0.3 }
    if (i % Math.round(3 / DT) === 0) {
      const { position } = state
      if (Math.hypot(position.x - x, position.z - z) > 70 || Math.hypot(state.velocity.x, state.velocity.z) < 1) {
        const p = people.filter((one) => one.mode !== 'off' && Math.hypot(one.actor.x - x, one.actor.z - z) < 60)[Math.floor(luck() * 12)] ?? people[0]
        const a = luck() * 6.28
        const [px, pz] = [p.actor.x + Math.sin(a) * 14, p.actor.z + Math.cos(a) * 14]
        if (town.solids.open(px, ground.height(px, pz), pz)) vehicle.respawn({ x: px, z: pz, yaw: a, speed: 6 + luck() * 14, y: ground.height(px, pz) + 0.6 })
      }
    }
    if (i % Math.round(4 / DT) === 9) {
      const i0 = Math.floor(luck() * dynamics.count)
      let best = i0
      let gap = Infinity
      for (let k = 0; k < dynamics.count; k++) {
        const d = Math.hypot(dynamics.pose[k * 7] - state.position.x, dynamics.pose[k * 7 + 2] - state.position.z) + luck() * 20
        if (d < gap) [gap, best] = [d, k]
      }
      const at = { x: dynamics.pose[best * 7] + luck() - 0.5, y: dynamics.pose[best * 7 + 1] + 0.3, z: dynamics.pose[best * 7 + 2] + luck() - 0.5 }
      physics.blast(at, 6, 9 + luck() * 5)
      if (luck() < 0.5) mind.news.boom(at, 5)
    }
    vehicle.setInput({ throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, ...input })
    physics.update(DT)
    town.step(DT)
    people.forEach(({ body }, k) => physics.setWalker(k, body.x, body.y, body.z))
    const { position: c, forward: f } = state
    const flat = Math.hypot(f.x, f.z) || 1
    for (const p of people) {
      if (p.mode === 'off') continue
      const { actor } = p
      tally.frames++
      if (!Number.isFinite(actor.x + actor.y + actor.z + actor.yaw)) tally.broken++
      if (p.mode !== was.get(p) && (p.mode === 'leap' || p.mode === 'fly')) tally[p.mode]++
      was.set(p, p.mode)
      const rx = actor.x - c.x
      const rz = actor.z - c.z
      const ahead = (rx * f.x + rz * f.z) / flat
      if (Math.abs((rx * -f.z + rz * f.x) / flat) < 0.82 && Math.abs(ahead) < 1.95 && actor.y - c.y < (ahead > 0.85 ? 0.95 : 1.5) && actor.y - c.y > -1.2 && f.y * f.y < 0.2) {
        tally.car++
        bad.set(`car ${p.mode} ${p.home?.pose}`, (bad.get(`car ${p.mode} ${p.home?.pose}`) ?? 0) + 1)
      }
      if ((i + p.id) % 4 || p.mode === 'ride' || p.mode === 'swim' || p.chaired) continue
      for (let k = 0; k < dynamics.count; k++) {
        const s = k * 7
        if (Math.abs(dynamics.pose[s] - actor.x) > 4 || Math.abs(dynamics.pose[s + 2] - actor.z) > 4 || dynamics.off(k)) continue
        if (Math.max(deep(k, actor.x, actor.y + 0.45, actor.z), deep(k, actor.x, actor.y + 1, actor.z)) < 0.04) continue
        const moves = !dynamics.bodies[k].isSleeping()
        tally[moves ? 'moving' : 'resting']++
        const key = `${moves ? 'moving' : 'resting'} ${dynamics.ids[k].split('/').slice(0, 2).join('/')} ${p.mode} ${p.home?.pose}`
        bad.set(key, (bad.get(key) ?? 0) + 1)
        break
      }
    }
  }
  cost.sort((a, b) => a - b)
  console.log(name, JSON.stringify(tally), `strays ${mind.clutter.strays} matched ${mind.clutter.matched}/${town.heaps.length} of ${dynamics.count}, clutter ms median ${cost[cost.length >> 1].toFixed(3)} 99% ${cost[Math.floor(cost.length * 0.99)].toFixed(3)} worst ${cost.at(-1).toFixed(2)}`)
  console.log('  ', [...bad].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([key, n]) => `${key} x${n}`).join(' | '))
}
