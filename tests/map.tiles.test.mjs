import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { test } from 'node:test'
import { Closer } from '../src/ui/map/closer.ts'

const root = new URL('../', import.meta.url)
const { tiles, image, sea } = JSON.parse(readFileSync(new URL('src/ui/map/preview.json', root), 'utf8'))
const folder = new URL('public/assets/terrain/map/', root)
const calm = () => new Promise((done) => setTimeout(done, 0))

test('every close picture the map asks for exists, and nothing else is shipped', () => {
  const wanted = tiles.flatMap((row, i) => [...row].flatMap((bit, k) => (bit === '1' ? [`${i}_${k}.webp`] : []))).sort()
  assert.deepEqual(readdirSync(folder).sort(), wanted)
  assert.ok(wanted.length > 40)
  const heavy = wanted.reduce((sum, name) => sum + statSync(new URL(name, folder)).size, 0)
  assert.ok(heavy < 4.5e6, `${(heavy / 1e6).toFixed(2)} MB`)
  for (const name of ['map_top', 'map_view']) for (const small of ['', '_small']) assert.ok(existsSync(new URL(`public/assets/terrain/${name}${small}.webp`, root)), name + small)
})

test('the first picture of the map comes with the code and is tiny', () => {
  assert.match(image, /^data:image\/webp;base64,/)
  assert.ok(image.length < 9000, `${image.length}`)
  assert.match(sea, /^#[0-9a-f]{6}$/)
})

const loader = (have, small = false) => {
  const asked = []
  let open = 0
  const waiting = []
  const closer = new Closer(have, small, (path) => {
    asked.push(path)
    open++
    return new Promise((done) => waiting.push((picture) => (open--, done(picture))))
  })
  const answer = async (count = waiting.length) => {
    for (const done of waiting.splice(0, count)) done({ close() { this.closed = true } })
    await calm()
  }
  return { closer, asked, answer, get open() { return open } }
}

test('close pictures come nearest first, four at a time, and never where there is only sea', async () => {
  const kit = loader(['1111', '1011'])
  const { closer, asked, answer } = kit
  const look = () => {
    closer.begin()
    for (let row = 0; row < 2; row++) for (let column = 0; column < 4; column++) closer.at(row, column, Math.hypot(row - 1, column - 3))
    closer.end()
  }
  look()
  assert.equal(kit.open, 4)
  assert.equal(asked[0], 'terrain/map/1_3.webp')
  assert.equal(closer.at(1, 1, 0), null)
  await answer()
  look()
  await answer()
  look()
  assert.equal(asked.length, 7)
  assert.equal(new Set(asked).size, 7)
  assert.equal(closer.held, 7)
})

test('close pictures out of sight are let go, the ones on screen stay', async () => {
  const have = Array.from({ length: 10 }, () => '1'.repeat(12))
  const { closer, answer } = loader(have, true)
  const look = async (from) => {
    for (let turn = 0; turn < 12; turn++) {
      closer.begin()
      for (let row = from; row < from + 3; row++) for (let column = 0; column < 12; column++) closer.at(row, column, column)
      closer.end()
      await answer()
    }
  }
  await look(0)
  assert.equal(closer.held, 36)
  await look(3)
  await look(7)
  assert.ok(closer.held <= 44, `${closer.held}`)
  closer.begin()
  for (let column = 0; column < 12; column++) assert.ok(closer.at(8, column, 0)?.picture)
  closer.clear()
  assert.equal(closer.held, 0)
})

test('a close picture that does not come is asked for again later', async () => {
  let tries = 0
  const closer = new Closer(['1'], false, () => (tries++ ? Promise.resolve({ close() {} }) : Promise.reject(new Error('lost'))))
  const look = async () => {
    closer.begin()
    closer.at(0, 0, 0)
    closer.end()
    await calm()
    await calm()
  }
  await look()
  assert.equal(closer.held, 0)
  await look()
  assert.equal(closer.held, 1)
  assert.equal(tries, 2)
})
