import assert from 'node:assert/strict'
import test from 'node:test'
import { createTown } from '../dev/gente.town.mjs'
import { ACTS } from '../src/people/acting/index.ts'
import { calm } from '../src/people/mind/news.ts'

const DT = 1 / 30
const SQUARE = { x: 0, z: 40 }

const open = async (seed = 5) => {
  const town = await createTown({ capacity: 68, seed })
  const { mind } = town
  town.put(SQUARE.x + 60, SQUARE.z + 60, 0)
  const eye = (sees) => ({ x: SQUARE.x, z: SQUARE.z, toX: 0, toZ: 1, sees })
  town.step(DT, eye(() => false))
  const run = (seconds, each = null) => {
    for (let i = 0; i < seconds / DT; i++) {
      town.step(DT, eye(() => true))
      each?.(i * DT)
    }
  }
  run(1)
  const off = (p, { x, z }) => Math.hypot(p.actor.x - x, p.actor.z - z)
  return { ...town, mind, run, off }
}
const ducks = (p) => p.mode === 'react' && p.script[p.line].act === ACTS.duck
const guards = (p) => ducks(p) || p.actor.over === ACTS.duck

test('fear: he roars, everybody within sixty metres drops, each at his own moment; the rest only look', async () => {
  const { mind, run, off } = await open()
  const at = { x: SQUARE.x, y: 20, z: SQUARE.z }
  const free = mind.near.filter((p) => calm(p) && off(p, at) < 55)
  const far = mind.near.filter((p) => off(p, at) > 66 && p.mode !== 'fly')
  assert.ok(free.length > 14, `${free.length} perto`)
  mind.news.roar(at)
  const when = new Map()
  let odd = 0
  run(0.75, (t) => {
    for (const p of free) if (!when.has(p) && ducks(p)) when.set(p, t)
    for (const p of far) if (ducks(p)) odd++
  })
  assert.ok(when.size >= free.length - 1, `${when.size} de ${free.length}`)
  const times = [...when.values()]
  assert.ok(Math.max(...times) < 0.5, `ultimo em ${Math.max(...times).toFixed(2)}`)
  assert.ok(new Set(times.map((t) => t.toFixed(2))).size >= 6, 'todos juntos')
  assert.equal(odd, 0)
  assert.ok(far.every((p) => p.peek > 0), 'quem esta longe nao olhou')
  run(9)
  assert.ok(free.filter(ducks).length === 0, 'alguem ficou no chao')
})

test('fear: who was already pointing or laughing drops too, who sits covers his head on the seat', async () => {
  const { mind, run, off } = await open(8)
  const at = { x: SQUARE.x, y: 20, z: SQUARE.z }
  mind.news.hail(at.x, at.z, 20, 4)
  run(1.2)
  const busy = mind.near.filter((p) => p.mode === 'react' && !p.floored && off(p, at) < 55)
  const seated = mind.near.filter((p) => p.seated && off(p, at) < 55)
  assert.ok(busy.length > 5, `${busy.length} apontando`)
  mind.news.roar(at)
  const down = new Set()
  run(0.7, () => {
    for (const p of [...busy, ...seated]) if (guards(p)) down.add(p)
  })
  assert.ok(busy.every((p) => down.has(p)), `${busy.filter((p) => down.has(p)).length} de ${busy.length}`)
  assert.ok(seated.every((p) => down.has(p)), `${seated.filter((p) => down.has(p)).length} de ${seated.length} sentados`)
})

test('fear: his shadow crosses the square, people drop as it comes and stay down while he is above them', async () => {
  const { mind, run, off } = await open(6)
  const beast = { home: false, flying: true, heard: 1e3, roarX: 0, roarZ: 0, x: SQUARE.x - 90, y: 34, z: SQUARE.z, over: () => false }
  mind.dread = beast
  const first = new Map()
  let bare = 0
  let under = 0
  run(7, () => {
    beast.x += 26 * DT
    for (const p of mind.near) {
      if (!first.has(p) && ducks(p)) first.set(p, beast.x)
      if (off(p, beast) > 18 || !first.has(p) || p.mode === 'run' || p.mode === 'leap') continue
      under++
      if (!guards(p)) bare++
    }
  })
  assert.ok(first.size > 12, `${first.size} abaixaram`)
  const list = [...first]
  assert.ok(list.every(([p, x]) => Math.abs(p.actor.x - x) < 34), 'abaixou longe da sombra')
  assert.ok(bare < under * 0.06, `${bare} de ${under} em pe embaixo dele`)
  beast.flying = false
  run(8)
  assert.equal(mind.near.filter(ducks).length, 0)
})
