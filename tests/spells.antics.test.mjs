import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import '../dev/santuario.hook.mjs'

globalThis.self ??= globalThis
const { Vector3 } = await import('three/webgpu')
const { makeLook } = await import('../src/people/draw/wardrobe.ts')
const { dice } = await import('../src/people/mind/dice.ts')
const { Person } = await import('../src/people/mind/person.ts')
const { proceed } = await import('../src/people/mind/scripts.ts')
const { Antics, GAGS } = await import('../src/spells/mirrors/antics.ts')
const { Pane } = await import('../src/spells/mirrors/pane.ts')

const DT = 1 / 60
const { points } = JSON.parse(readFileSync('public/assets/biomes/mistico.json'))
const panes = points.filter(({ name }) => name === 'mirror').map((point) => new Pane(point))
const biomes = ['natal', 'serra', 'praia', 'lucas']

const visit = (biome) => {
  const index = panes.findIndex((pane) => pane.biome === biome)
  const pane = panes[index]
  const person = new Person(0, makeLook({ biome: 'mistico' }, dice(41)), 0.6)
  const { actor } = person
  Object.assign(actor, { x: pane.at[0] + pane.nx * 2.3, y: pane.at[1], z: pane.at[2] + pane.nz * 2.3, yaw: pane.yaw + Math.PI })
  Object.assign(person, { mode: 'spot', shown: true, row: 0 })
  const twin = { person, pane: index, worn: actor.look, veil: 1, own: null, free: 0, held: null }
  const seen = { splash: 0, ripple: 0, sound: 0 }
  const mind = { luck: dice(9), floor: (foot, { y }) => (foot.toY = y) }
  const world = { people: { mind }, blast: null, engine: { ctx: { car: { position: new Vector3(actor.x + 6, actor.y, actor.z + 4) }, events: { emit: () => seen.sound++ } } } }
  const antics = new Antics(world, panes, { twins: [twin] }, { splash: () => seen.splash++, ripple: () => seen.ripple++ })
  const live = (seconds, each = () => {}) => {
    for (let t = 0; t < seconds; t += DT) {
      if (person.mode === 'react' && !proceed(mind, person, DT)) person.mode = 'spot'
      actor.update(DT)
      antics.update(DT)
      each(t)
    }
  }
  return { antics, twin, person, seen, live, pane }
}

test('mirrors: each joke starts and ends with the two in step again', () => {
  for (const biome of biomes) {
    const { antics, twin, person, seen, live } = visit(biome)
    assert.ok(antics.begin(twin))
    const acts = new Set()
    let most = 0
    let baffled = 0
    live(GAGS[biome].long + 0.2, () => {
      if (twin.own) acts.add(twin.own.act)
      most = Math.max(most, twin.free)
      if (person.mode === 'react') baffled += DT
    })
    assert.equal(antics.gag, null, biome)
    assert.equal(twin.own, null)
    assert.equal(twin.held, null)
    assert.equal(most, 1)
    assert.ok(acts.size > 2 && baffled > 4, `${biome}: ${acts.size} acts, baffled for ${baffled.toFixed(1)} s`)
    assert.equal(seen.splash, GAGS[biome].throws.length)
  }
})

test('mirrors: a joke stops when the person has to jump away', () => {
  const { antics, twin, person, live } = visit('natal')
  antics.begin(twin)
  live(2.5)
  assert.equal(person.mode, 'react')
  person.mode = 'leap'
  live(0.6)
  assert.equal(antics.gag, null)
  assert.equal(twin.own, null)
})

test('mirrors: people keep playing with their picture while the car is there', () => {
  const { live, person, antics } = visit('serra')
  let [turns, was, jokes] = [0, 'spot', 0]
  let gag = null
  live(60, () => {
    if (was === 'spot' && person.mode === 'react') turns++
    if (antics.gag && !gag) jokes++
    gag = antics.gag
    was = person.mode
  })
  assert.ok(turns >= 6 && jokes >= 2, `${turns} turns, ${jokes} jokes`)
})
