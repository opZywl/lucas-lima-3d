import { createTown } from './gente.town.mjs'
import { dice } from '../src/people/mind/dice.ts'
const DT = 1 / 30
const luck = dice(5)
const town = await createTown({ capacity: 80 })
const { solids, people, mind, ground } = town
const { finder } = mind
const search = finder.search.bind(finder)
let [turns, searches, found, spent] = [0, 0, 0, 0]
const costs = []
finder.search = (nodes) => {
  const t = performance.now()
  const used = search(nodes)
  const ms = performance.now() - t
  turns++
  spent += ms
  costs.push(ms)
  if (finder.busy) return used
  searches++
  if (finder.path) found++
  return used
}
for (const [name, x, z] of [['lucas', 0, 40], ['natal', 4, -320], ['praia', 14, 312], ['serra', -318, 0]]) {
  town.put(x, z)
  for (let i = 0; i < 60; i++) town.step(DT)
  let [blocked, frames, deep, under] = [0, 0, 0, 0]
  const bad = new Map()
  const modes = {}
  for (let i = 0; i < 30 * 150; i++) {
    if (i % 200 === 0) {
      const p = people[Math.floor(luck() * people.length)]
      const at = { x: p.actor.x + luck() * 6 - 3, y: p.base, z: p.actor.z + luck() * 6 - 3 }
      const roll = Math.floor(luck() * 6)
      if (roll < 2) mind.news.boom(at, 7)
      else if (roll === 2) mind.news.wreck(at)
      else if (roll === 3) mind.shows.hear('bombs', 'start', at)
      else if (roll === 4) mind.shows.hear('fireworks', 'start', at)
      else mind.news.horn()
    }
    town.step(DT)
    for (const p of people) {
      if (p.mode === 'off') continue
      frames++
      modes[p.mode] = (modes[p.mode] ?? 0) + 1
      const { actor } = p
      if (!Number.isFinite(actor.x + actor.y + actor.z + actor.yaw)) throw new Error(`${name} ${p.id} ${p.mode}`)
      if (actor.y < ground.height(actor.x, actor.z) - 0.25) under++
      const still = p.mode === 'spot' || p.mode === 'perch' || p.mode === 'swim' || p.mode === 'ride' || p.kept
      if (still || !solids.hit(actor.x, p.mode === 'fly' ? actor.y : p.base, actor.z, 0.05)) continue
      blocked++
      const key = `${p.id} ${p.mode} ${p.home.pose} ${actor.x.toFixed(0)},${actor.z.toFixed(0)}`
      bad.set(key, (bad.get(key) ?? 0) + 1)
    }
  }
  console.log(name, 'in walls', ((blocked / frames) * 100).toFixed(3) + '%', 'under the ground', under, 'worst', [...bad].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([key, n]) => `${key} x${n}`).join(' | '))
  console.log('  modes', Object.entries(modes).map(([key, n]) => `${key} ${((n / frames) * 100).toFixed(1)}%`).join(' '))
}
costs.sort((a, b) => a - b)
console.log('path searches', searches, 'found', found, 'turns', turns, 'mean ms a turn', (spent / Math.max(1, turns)).toFixed(3), '99 %', (costs[Math.floor(costs.length * 0.99)] ?? 0).toFixed(3), 'longest', (costs.at(-1) ?? 0).toFixed(3))
