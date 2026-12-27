import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { BRASA_BONES } from '../src/wings/beasts/brasa.ts'
import { BREU_BONES } from '../src/wings/beasts/breu.ts'
import { FOSSA_BONES } from '../src/wings/beasts/fossa.ts'
import { ILHEU_BONES } from '../src/wings/beasts/ilheu.ts'
import { MARULHO_BONES } from '../src/wings/beasts/marulho.ts'
import { BIRD_BONES } from '../src/wings/birds/bird.ts'
import { around, obstacles } from '../src/wings/birds/rink.ts'
import { COATS, KINS, coat } from '../src/wings/draw/coats.ts'
import { SWIM_BONES } from '../src/wings/sea/swimmer.ts'
import { DRAGON_BONES } from '../src/wings/sky/dragon.ts'
import { Route } from '../src/wings/sky/route.ts'

const read = (path) => JSON.parse(fs.readFileSync(new URL(`../${path}`, import.meta.url)))
const plan = read('src/wings/data/route.json')
const places = read('src/wings/data/places.json')
const layout = read('shared/layout.json')
const pack = { species: { ...read('public/assets/life/sky.json').species, ...read('public/assets/sky/zoo.json').species } }
const pad = (name) => layout.pads.find((item) => item.name === name)

test('the tour is closed, smooth and about four minutes long', () => {
  const route = new Route(plan.points, true)
  assert.ok(route.length > 3300 && route.length < 4300, `length ${route.length}`)
  const a = [0, 0, 0]
  const b = [0, 0, 0]
  let last = null
  for (let s = 0; s <= route.length; s += 4) {
    route.at(s, a)
    route.at(s + 4, b)
    const way = Math.atan2(b[0] - a[0], b[2] - a[2])
    if (last !== null) {
      const turn = Math.abs(Math.atan2(Math.sin(way - last), Math.cos(way - last)))
      assert.ok(turn < 4 / 20, `turn too tight at ${s}: radius ${(4 / turn).toFixed(1)}`)
    }
    assert.ok(Math.abs(b[1] - a[1]) < 4 * 0.45, `too steep at ${s}`)
    last = way
  }
})

test('visits come close to the place they are named after', () => {
  for (const name of ['lookout', 'summit']) {
    const { x, y, z } = pad(name)
    const route = new Route(plan[name], false)
    const p = [0, 0, 0]
    let least = Infinity
    for (let s = 0; s < route.length; s += 2) {
      route.at(s, p)
      least = Math.min(least, Math.hypot(p[0] - x, p[1] - y, p[2] - z))
    }
    assert.ok(least > 20 && least < 70, `${name} ${least.toFixed(1)}`)
  }
})

test('the greeting flies above the monument of the square', () => {
  const route = new Route(plan.greet, false)
  const p = [0, 0, 0]
  for (let s = 0; s < route.length; s += 2) {
    route.at(s, p)
    if (Math.abs(p[2]) < 20) assert.ok(p[1] > 38, `only ${p[1].toFixed(1)} m high at z ${p[2].toFixed(0)}`)
  }
})

test('every creature of the pack has the bones and the colours its pose asks for', () => {
  const kinds = { gull: BIRD_BONES, dove: BIRD_BONES, toucan: BIRD_BONES, macaw: BIRD_BONES, owl: BIRD_BONES, goose: BIRD_BONES, penguin: BIRD_BONES, dragon: DRAGON_BONES, brasa: BRASA_BONES, breu: BREU_BONES, ilheu: ILHEU_BONES, coal: ['body', 'tail1', 'tail2'], net: ['body', 'halfR', 'halfL'], marulho: MARULHO_BONES, fossa: FOSSA_BONES }
  for (const kin of KINS) {
    const names = pack.species[kin].bones.map((bone) => bone[0])
    for (const bone of kinds[kin] ?? []) assert.ok(names.includes(bone), `${kin} has no ${bone}`)
    if (!kinds[kin]) assert.ok(names.filter((name) => SWIM_BONES.includes(name)).length >= names.length - 1, kin)
    COATS[kin].forEach((_, i) => assert.ok(coat(kin, i).every((tone) => Number.isFinite(tone))))
  }
})

test('the penguins march round everything that stands on the lake', () => {
  const { rink } = places
  const discs = obstacles(rink, read('public/assets/biomes/natal.json'))
  assert.ok(discs.length > 8, `${discs.length} obstacles`)
  const route = new Route(around(rink, discs), true)
  assert.ok(route.length > 90 && route.length < 220, `length ${route.length.toFixed(0)}`)
  const p = [0, 0, 0]
  for (let s = 0; s < route.length; s += 0.5) {
    route.at(s, p)
    assert.ok(Math.hypot((p[0] - rink.at[0]) / rink.half[0], (p[2] - rink.at[2]) / rink.half[1]) < 1.08, 'left the ice')
    for (const { x, z, r } of discs) assert.ok(Math.hypot(p[0] - x, p[2] - z) > r + 0.6, `touches what stands at ${x.toFixed(1)}, ${z.toFixed(1)}`)
  }
})
