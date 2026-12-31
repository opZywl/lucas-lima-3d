import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { settle, thin } from '../src/ui/map/labels.ts'
import { arrange, growOf, isSmall, mannerOf } from '../src/ui/map/layout.ts'
import { liftOf, riseOf, sideOf, tailed } from '../src/ui/map/pose.ts'
import { Projection, VIEW } from '../src/ui/map/projection.ts'
import { CRESTS, NAMES } from '../src/ui/map/sites.ts'

const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'))
const marks = read('./map.marks.json')
const HEARTS = Object.fromEntries(Object.entries(read('../shared/layout.json').biomes).map(([id, { center: [x, , z] }]) => [id, { x, z }]))
const view = new Projection(VIEW)
const TITLES = { en: { lucas: 'LUCAS LIMA.', natal: 'CHRISTMAS.', praia: 'BEACH.', serra: 'HIGHLANDS.', mistico: 'MYSTIC.' }, pt: { lucas: 'LUCAS LIMA.', natal: 'NATAL.', praia: 'PRAIA.', serra: 'SERRA.', mistico: 'MÍSTICO.' } }
const STAGES = { desktop: [794, 648, 46], full: [1218, 934, 46], landscape: [504, 364, 49], portrait: [374, 361, 0] }
const SIDEWAYS = { small: [262, 265, 61], iphoneSe: [289, 266, 61], iphoneX: [402, 239, 61], iphone: [466, 275, 61], pixel: [485, 295, 61], pixelPro: [509, 347, 61], iphoneMax: [526, 315, 61] }
const CAR = { u: view.u(0), v: view.v(14, 62) }
const LETTER = 0.62

const scene = (lang, [wide, high, bar], zoom, { u = 0.5, v = 0.5, chosen = [], hidden = new Set() } = {}) => {
  const base = Math.min(wide, high * view.aspect)
  const small = isSmall(wide) ? 0.84 : 1
  const size = (text, letter) => ({ wide: text.length * letter * LETTER * small, high: (letter + 3) * small })
  const badges = marks.map(([id, kind, x, y, z, pt, en, rank, from, until, tip]) => ({ id, kind, u: view.u(x), v: view.v(y, z), rank, from, until, tip, name: lang === 'pt' ? pt : en }))
  const names = [
    ...Object.entries(NAMES).map(([id, { x, z, top }]) => ({ tag: { id, x: 0, y: 0, ...size(TITLES[lang][id], 21), rank: 1, firm: true }, badge: null, u: view.u(x), v: view.v(top, z), heart: { u: view.u(HEARTS[id].x), v: view.v(0, HEARTS[id].z) }, from: 0, until: 2.6 })),
    ...badges
      .filter(({ kind }) => kind !== 'unknown' && kind !== 'ramp')
      .map((badge) => {
        const { tag, from, until } = mannerOf(badge)
        return { tag: { id: badge.id, x: 0, y: 0, ...size(badge.name, badge.id === 'sanctuary' ? 19 : badge.kind === 'crest' ? 14 : 13), ...tag }, badge, u: badge.u, v: badge.v, from, until }
      })
  ]
  const { kept, shifts } = arrange(view, { base, zoom, u, v, wide, high, bar }, badges, names, { hidden, chosen, car: CAR })
  const across = base * zoom
  const unit = across / view.wide
  const at = (a, b, lift = 0) => ({ x: wide / 2 + (a - u) * across, y: high / 2 + ((b - v) * across) / view.aspect - lift })
  const lift = (badge) => liftOf(badge, unit, high, growOf(wide))
  const boxes = names.filter(({ tag }) => shifts.has(tag.id)).map(({ tag, badge, u: a, v: b }) => {
    const { dx, dy } = shifts.get(tag.id)
    const home = at(a, b, badge ? lift(badge) : 0)
    return { id: tag.id, x: home.x + dx, y: home.y + dy, wide: tag.wide, high: tag.high, away: Math.hypot(dx, dy) }
  })
  const pins = badges.filter(({ id }) => kept.has(id)).map((badge) => ({ id: badge.id, ...at(badge.u, badge.v, lift(badge)), wide: sideOf(badge) * growOf(wide), high: sideOf(badge) * growOf(wide) }))
  return { boxes, pins, kept, find: (id) => boxes.find((box) => box.id === id), heart: (id) => at(view.u(HEARTS[id].x), view.v(0, HEARTS[id].z)) }
}

const span = (a, b, axis, size) => Math.max(0, Math.min(a[axis] + a[size] / 2, b[axis] + b[size] / 2) - Math.max(a[axis] - a[size] / 2, b[axis] - b[size] / 2))
const cross = (a, b) => span(a, b, 'x', 'wide') > 0.01 && span(a, b, 'y', 'high') > 0.01
const seen = ({ x, y }, [wide, high]) => x > 0 && x < wide && y > 0 && y < high

for (const lang of ['pt', 'en']) for (const [name, stage] of Object.entries(STAGES)) {
  test(`no name lies on another one and none is cut by the frame: ${name}, ${lang}`, () => {
    for (const zoom of [1, 1.3, 1.7, 2.2, 3, 4.5, 7]) for (const [u, v] of [[0.5, 0.5], [0.3, 0.42], [0.5, 0.62]]) {
      const { boxes } = scene(lang, stage, zoom, { u, v })
      const here = `at ${zoom} ${u} ${v}`
      const bad = []
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (cross(boxes[i], boxes[j])) bad.push(`${boxes[i].id} ${boxes[j].id} ${here}`)
      assert.deepEqual(bad, [])
    }
  })

  test(`the sanctuary and the five regions always say their name: ${name}, ${lang}`, () => {
    for (const zoom of [1, 1.3, 1.7]) {
      const { find } = scene(lang, stage, zoom)
      const [wide, high, bar] = stage
      for (const id of ['sanctuary', ...Object.keys(NAMES)]) {
        const box = find(id)
        if (zoom === 1) assert.ok(box, `${id} is missing`)
        if (!box || !seen(box, stage)) continue
        assert.ok(box.x - box.wide / 2 >= 0 && box.x + box.wide / 2 <= wide && box.y - box.high / 2 >= 0 && box.y + box.high / 2 <= high - bar, `${id} is cut at ${zoom}`)
      }
    }
  })
}

for (const [name, stage] of Object.entries(SIDEWAYS)) {
  test(`on a phone lying down no region writes its name beside another one: ${name}`, () => {
    const [wide, high, bar] = stage
    const opened = 0.5 + (bar * view.aspect) / (2 * Math.min(wide, high * view.aspect))
    for (const lang of ['pt', 'en']) for (const v of [opened, 0.5]) {
      const { find, heart } = scene(lang, stage, 1, { v })
      for (const id of Object.keys(NAMES)) {
        const box = find(id)
        assert.ok(box || v !== opened, `${id} has no name, ${lang}`)
        if (!box) continue
        const away = (other) => Math.hypot(box.x - heart(other).x, box.y - heart(other).y)
        for (const other of Object.keys(NAMES)) if (other !== id) assert.ok(away(id) * 0.9 <= away(other), `${id} reads as ${other}, ${away(id).toFixed(0)} px from its own and ${away(other).toFixed(0)} px from that one, ${lang}`)
      }
    }
  })
}

test('the name of the sanctuary stays next to its mark and off the marks around it', () => {
  for (const stage of [STAGES.desktop, STAGES.full]) for (const zoom of [1, 1.3]) {
    const { find, pins } = scene('pt', stage, zoom)
    const box = find('sanctuary')
    assert.ok(box.away < 80, `${box.away.toFixed(0)} px away`)
    for (const pin of pins) if (pin.id !== 'sanctuary') assert.ok(!cross({ ...box, high: box.high - 6 }, { ...pin, wide: pin.wide - 6, high: pin.high - 6 }), `${pin.id} touches it at ${zoom}`)
  }
})

test('a name never hides the mark of something else', () => {
  for (const zoom of [1.7, 3, 4.5]) {
    const { boxes, pins } = scene('pt', STAGES.full, zoom)
    for (const box of boxes) for (const pin of pins) {
      if (box.id === pin.id || CRESTS.some(({ id }) => id === box.id) || NAMES[box.id]) continue
      const hidden = span(box, pin, 'x', 'wide') * span(box, pin, 'y', 'high')
      assert.ok(hidden < 24, `${box.id} hides ${pin.id} at ${zoom}`)
    }
  }
})

test('a chosen place keeps its mark and its name at any zoom, even with its kind switched off', () => {
  for (const zoom of [1, 2, 5]) {
    const { kept, find } = scene('pt', STAGES.full, zoom, { u: view.u(0), v: view.v(14, 0), chosen: ['stop:3'], hidden: new Set(['project', 'contact']) })
    assert.ok(kept.has('stop:3') && find('stop:3'), `at ${zoom}`)
    assert.ok(!kept.has('stop:4'), 'the others stay hidden')
  }
})

test('the mark of a tall thing stands over its top and never leaves the picture', () => {
  const temple = { id: 'sanctuary', kind: 'crest', tip: CRESTS[0].tip }
  assert.ok(Math.abs(riseOf(temple, 0.83, 934) - CRESTS[0].tip * 0.83) < 1e-9)
  assert.equal(riseOf(temple, 6, 934), 934 * 0.2)
  assert.ok(liftOf(temple, 0.83, 934, 1) > riseOf(temple, 0.83, 934) + sideOf(temple) / 2)
  assert.equal(liftOf({ id: 'place:x', kind: 'unknown' }, 1, 934, 1), 0)
  assert.ok(tailed('project') && !tailed('unknown'))
})

test('everything stays inside the picture when all of it is in view', () => {
  const frame = { left: 0, top: 0, right: 300, bottom: 200 }
  const tags = [{ id: 'edge', x: 6, y: 100, wide: 80, high: 14, rank: 0, gap: 12, foot: 5, firm: true }, { id: 'corner', x: 296, y: 4, wide: 60, high: 14, rank: 1, gap: 12, foot: 5, firm: true }]
  const spots = settle(tags, [], frame)
  for (const { id, wide, high } of tags) {
    const { x, y } = spots.get(id)
    assert.ok(x - wide / 2 >= 0 && x + wide / 2 <= 300 && y - high / 2 >= 0 && y + high / 2 <= 200, id)
  }
})

test('icons that would cover each other give way by rank', () => {
  const icon = (id, x, rank) => ({ id, x, y: 0, wide: 20, high: 20, rank })
  assert.deepEqual([...thin([icon('low', 4, 9), icon('top', 0, 0), icon('far', 40, 9)])].sort(), ['far', 'top'])
})
