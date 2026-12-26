import { createTown } from './gente.town.mjs'
import { dice } from '../src/people/mind/dice.ts'
const DT = 1 / 30
const luck = dice(5)
const town = await createTown({ capacity: 64 })
const { people, mind } = town
const cell = new Float64Array(1)
const bits = new Uint32Array(cell.buffer)
let hash = 0x811c9dc5
const eat = (v) => {
  cell[0] = v
  hash = Math.imul(hash ^ bits[0], 0x01000193)
  hash = Math.imul(hash ^ bits[1], 0x01000193)
}
const out = new Float32Array(19 * 12 + 64)
let spent = 0
for (const [name, x, z] of [['lucas', 0, 40], ['natal', 4, -320], ['praia', 14, 312], ['serra', -318, 0]]) {
  hash = 0x811c9dc5
  town.put(x, z, luck() * 6)
  for (let i = 0; i < 30 * 40; i++) {
    if (i % 150 === 149) {
      const p = people[Math.floor(luck() * people.length)]
      const at = { x: p.actor.x + luck() * 6 - 3, y: p.base, z: p.actor.z + luck() * 6 - 3 }
      const roll = Math.floor(luck() * 6)
      if (roll < 2) mind.news.boom(at, 7)
      else if (roll === 2) mind.news.wreck(at)
      else if (roll === 3) mind.shows.hear('bombs', 'start', at)
      else if (roll === 4) mind.shows.hear('fireworks', 'start', at)
      else mind.news.horn()
    }
    if (i % 240 < 80) town.drive(6, DT)
    else town.car.velocity.set(0, 0, 0)
    const t = performance.now()
    town.step(DT)
    spent += performance.now() - t
    for (const p of people) {
      if (p.mode === 'off') continue
      const { actor } = p
      eat(p.home.seed)
      eat(actor.x)
      eat(actor.y)
      eat(actor.z)
      eat(actor.yaw)
      if ((i + p.id) % 5) continue
      for (const v of actor.puppet.at) eat(v)
      for (const m of actor.puppet.turns) for (const v of m) eat(v)
      for (const v of actor.expression()) eat(v)
      out.fill(0)
      actor.write(out, 0)
      for (const v of out) eat(v)
    }
  }
  console.log(name, (hash >>> 0).toString(16))
}
console.log('ms per step', (spent / 4800).toFixed(3))
