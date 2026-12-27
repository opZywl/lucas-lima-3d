import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { settle, thin } from '../src/ui/map/labels.ts'
import { Projection, VIEW } from '../src/ui/map/projection.ts'
import { CRESTS, NAMES } from '../src/ui/map/sites.ts'

const places = JSON.parse(readFileSync(new URL('../shared/places.json', import.meta.url), 'utf8'))
const view = new Projection(VIEW)
const TITLES = { en: { lucas: 'LUCAS LIMA.', natal: 'CHRISTMAS.', praia: 'BEACH.', serra: 'HIGHLANDS.' }, pt: { lucas: 'LUCAS LIMA.', natal: 'NATAL.', praia: 'PRAIA.', serra: 'SERRA.' } }
const stages = { desktop: [794, 648], full: [1218, 934], landscape: [504, 364], portrait: [374, 410] }
const LETTER = 0.68

const scene = (lang, [wide, high], zoom) => {
  const across = Math.min(wide, high * view.aspect) * zoom
  const small = wide < 620 ? 0.78 : 1
  const at = (x, y, z) => ({ x: view.u(x) * across, y: (view.v(y, z) * across) / view.aspect })
  const tag = (id, text, spot, size, rank, gap) => ({ id, ...spot, wide: text.length * size * LETTER * small, high: (size + 3) * small, rank, gap, firm: rank < 4 })
  const icons = [
    ...CRESTS.map(({ id, x, z, top }, i) => ({ id, ...at(x, top, z), wide: i ? 28 : 46, high: i ? 28 : 46, rank: i ? 1 : 0 })),
    ...places.filter(({ id }) => id !== 'sanctuary').map(({ id, x, z }) => ({ id: `place:${id}`, ...at(x, 14, z), wide: 16, high: 16, rank: 6 }))
  ]
  const kept = thin(icons, 0.34)
  const tags = [
    ...Object.entries(NAMES).map(([id, { x, z, top }]) => tag(id, TITLES[lang][id], at(x, top, z), 21, 1, 0)),
    ...CRESTS.map(({ id, x, z, top, name }, i) => tag(id, name[lang], at(x, top, z), i ? 14 : 19, i ? 3 : 0, i ? 17 : 26)),
    ...places.filter(({ id }) => zoom > 2.6 && kept.has(`place:${id}`)).map(({ id, x, z, name }) => tag(`place:${id}`, name[lang], at(x, 14, z), 13, 16, 13))
  ]
  const unit = across / view.wide
  const things = CRESTS.map(({ x, z, wide, up, down }) => ({ x: view.u(x) * across, y: (view.v(0, z) * across) / view.aspect + ((down - up) / 2) * unit, wide: wide * unit, high: (up + down) * unit, weight: 2.6 }))
  const frame = zoom < 1.04 ? { wide: across, high: across / view.aspect } : undefined
  return { tags, icons: icons.filter(({ id }) => kept.has(id)), things, frame, spots: settle(tags, [...icons.filter(({ id }) => kept.has(id)), ...things], frame) }
}

const span = (a, b, axis, size) => Math.max(0, Math.min(a[axis] + a[size] / 2, b[axis] + b[size] / 2) - Math.max(a[axis] - a[size] / 2, b[axis] - b[size] / 2))
const cross = (a, b) => span(a, b, 'x', 'wide') > 0.01 && span(a, b, 'y', 'high') > 0.01

for (const lang of ['pt', 'en']) for (const [name, stage] of Object.entries(stages)) {
  test(`no name lies on another one: ${name}, ${lang}`, () => {
    for (const zoom of [1, 1.3, 1.7, 2.2, 3, 4.5, 7]) {
      const { tags, spots } = scene(lang, stage, zoom)
      const boxes = tags.filter(({ id }) => spots.has(id)).map((tag) => ({ ...tag, ...spots.get(tag.id) }))
      const bad = []
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (cross(boxes[i], boxes[j])) bad.push(`${boxes[i].id} ${boxes[j].id} at ${zoom}`)
      assert.deepEqual(bad, [])
      assert.ok(spots.has('sanctuary'), `sanctuary at ${zoom}`)
      for (const id of ['lucas', 'natal', 'praia', 'serra']) assert.ok(spots.has(id), `${id} at ${zoom}`)
    }
  })
}

test('the name of the sanctuary leaves the crown of blades in sight and stays close', () => {
  for (const stage of [stages.desktop, stages.full]) for (const zoom of [1, 2, 4]) {
    const { spots, tags, things } = scene('pt', stage, zoom)
    const tag = { ...tags.find(({ id }) => id === 'sanctuary'), ...spots.get('sanctuary') }
    const home = tags.find(({ id }) => id === 'sanctuary')
    const covered = (span(tag, things[0], 'x', 'wide') * span(tag, things[0], 'y', 'high')) / (tag.wide * tag.high)
    assert.ok(covered < 0.2, `zoom ${zoom} covers ${covered.toFixed(2)}`)
    assert.ok(Math.hypot(tag.x - home.x, tag.y - home.y) < 110, `zoom ${zoom}`)
  }
})

test('everything stays inside the picture when all of it is in view', () => {
  const { spots, tags, frame } = scene('en', stages.portrait, 1)
  for (const { id, wide, high } of tags) {
    const spot = spots.get(id)
    if (spot) assert.ok(spot.x - wide / 2 >= 0 && spot.x + wide / 2 <= frame.wide && spot.y - high / 2 >= 0 && spot.y + high / 2 <= frame.high, id)
  }
})

test('icons that would cover each other give way by rank', () => {
  const icon = (id, x, rank) => ({ id, x, y: 0, wide: 20, high: 20, rank })
  assert.deepEqual([...thin([icon('low', 4, 9), icon('top', 0, 0), icon('far', 40, 9)])].sort(), ['far', 'top'])
})
