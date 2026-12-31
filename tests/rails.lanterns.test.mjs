import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Lanterns } from '../src/rails/lanterns.ts'
import { Line } from '../src/rails/line.ts'

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'))
const { instances } = read('public/assets/biomes/trilhos.json')
const line = new Line(read('shared/layout.json').rails[0].points)
const lanterns = new Lanterns(instances)

const seen = (eye) => {
  const list = []
  lanterns.draw(eye, { add: (kind, x, y, z, wide, r, g, b) => list.push({ kind, x, y, z, wide, r, g, b }) })
  return list
}
const nearest = ({ x, y, z }) => Math.min(...lanterns.spots.map((spot) => Math.hypot(spot.x - x, spot.y - y, spot.z - z)))

test('every viaduct lantern has one light and it hangs beside or under the track', () => {
  assert.equal(lanterns.spots.length, instances.candeia.length + instances.pendente.length)
  for (const { x, y, z } of lanterns.spots) {
    const s = line.near(x, z)
    const rail = line.at(s, { x: 0, y: 0, z: 0 })
    assert.ok(Math.hypot(rail.x - x, rail.z - z) < 3, `a light ${Math.hypot(rail.x - x, rail.z - z).toFixed(1)} m beside the track at s ${s.toFixed(0)}`)
    assert.ok(y < rail.y + 2.5, `a light floats over the track at s ${s.toFixed(0)}`)
  }
})

test('from afar the viaduct is a chain of warm lights, close up the glass keeps the word', () => {
  const plaza = seen({ x: 0, y: 6, z: 0 })
  assert.equal(plaza.length, lanterns.spots.length)
  for (const light of plaza) {
    assert.ok(nearest(light) < 2.1, 'the light stays at its lantern')
    assert.ok(light.r > light.g * 1.6 && light.g > light.b * 2, 'amber')
  }
  const [one] = lanterns.spots
  const at = (away) => seen({ x: one.x + away, y: one.y, z: one.z }).find((light) => Math.hypot(light.x - one.x, light.y - one.y, light.z - one.z) < 2.1 && Math.abs(light.z - one.z) < 0.01)
  assert.ok(at(8).r < at(120).r * 0.4, 'a near lantern does not blind')
  assert.ok(at(8).wide < at(120).wide)
  assert.equal(seen({ x: 2000, y: 6, z: 0 }).length, 0)
})
