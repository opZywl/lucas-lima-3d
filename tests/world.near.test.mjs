import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import test from 'node:test'
import { filesOf, ringOf, ringOfCell } from '../src/biomes/near.ts'
import { needs } from '../src/core/early.ts'
import { sidesOf } from '../src/physics/sides.ts'
import { bodiesOf } from '../src/physics/solids.ts'

const at = (path) => new URL(`../${path}`, import.meta.url)
const json = (path) => JSON.parse(readFileSync(at(path)).toString())
const roads = json('public/assets/biomes/caminhos.json')
const solids = json('src/physics/solids.json')
const { roads: ways, bridges, tunnels } = json('shared/layout.json')
const { near } = roads
const OUT = { north: 1, south: 1, west: 1, east: 1 }
const FAST = 38
const PLAZA = 112

const namesOf = (file) => {
  const bytes = readFileSync(at(`public/assets/biomes/${file}.glb`))
  return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()).nodes.map(({ name }) => name)
}

test('the package of the roads is cut again after it is made again', () => {
  assert.ok(near, 'node --experimental-strip-types tools/near.mjs caminhos')
  for (const file of filesOf('caminhos', near)) assert.ok(existsSync(at(`public/assets/biomes/${file}.glb`)), file)
})

test('together the pieces are the whole, and nothing fixed comes twice', () => {
  const files = filesOf('caminhos', near).map(namesOf)
  const fixed = files.flatMap((names) => names.filter((name) => name.startsWith('static/')))
  assert.ok(fixed.length > 200, `${fixed.length} fixed pieces`)
  assert.equal(new Set(fixed).size, fixed.length)
  for (const [ring, names] of files.entries()) for (const name of names) if (name.startsWith('static/')) assert.equal(ringOfCell(near, name.split('/')[1]), ring, name)
})

test('every post, lamp and stone finds its own shape in the piece it comes with', () => {
  const shapes = filesOf('caminhos', near).map((file) => new Set(namesOf(file).map((name) => name.split('/')).filter(([kind]) => kind === 'proto').map(([, name]) => name)))
  const known = new Set(shapes.flatMap((names) => [...names]))
  for (const [name, stands] of Object.entries(roads.instances)) {
    if (!known.has(name)) continue
    for (const [x, , z] of stands) assert.ok(shapes[ringOf(near, x, z)].has(name), `${name} at ${x}, ${z}`)
  }
  const last = shapes.at(-1)
  for (const name of [...roads.movers.flatMap(({ protos }) => protos), ...Object.keys(roads.bodies)]) assert.ok(last.has(name), name)
})

test('the four ways out of the plaza come first, with the bridge and the tunnel they cross', () => {
  for (const name in OUT) {
    const { points } = ways[name]
    for (const [x, , z] of points) {
      const far = Math.max(Math.abs(x), Math.abs(z))
      if (far < 188) assert.equal(ringOf(near, x, z), 0, `${name} at ${x}, ${z}`)
      else if (far < 316) assert.ok(ringOf(near, x, z) < near.length, `${name} at ${x}, ${z}`)
    }
  }
  for (const { road, points } of bridges) if (road !== 'castle') assert.equal(new Set(points.map(([x, , z]) => ringOf(near, x, z))).size, 1, `the bridge of ${road} is cut in the middle`)
  for (const { road, points } of tunnels) if (road in OUT) for (const [x, , z] of points) assert.ok(ringOf(near, x, z) < near.length, `the tunnel of ${road} at ${x}, ${z}`)
})

test('what stops the car comes with what is seen, never after it', () => {
  const all = bodiesOf(roads, solids)
  const sides = sidesOf(all, near)
  assert.equal(sides.length, near.length + 1)
  assert.equal(sides.flat().length, all.length)
  assert.equal(new Set(sides.flat()).size, all.length)
  for (const [ring, list] of sides.entries()) for (const { at: spot, points } of list) if (spot && !points) assert.ok(ring <= ringOf(near, spot[0], spot[2]), `${spot}`)
  assert.deepEqual(sidesOf(all), [all], 'a region in one piece stays in one piece')
})

test('the first piece is small and is asked before everything that can wait', () => {
  const sizes = filesOf('caminhos', near).map((file) => statSync(at(`public/assets/biomes/${file}.glb`)).size)
  assert.ok(sizes[0] < 700_000, `${sizes[0]} bytes before the start`)
  const { near: first, after } = needs('lucas')
  assert.deepEqual([...first, ...after], filesOf('caminhos', near).map((file) => `biomes/${file}.glb`))
  const reach = near.map((cells) => Math.max(...cells.flatMap((cell) => cell.split('_').map((n) => Math.abs(n) * 128 + 64))))
  assert.ok((reach[0] - PLAZA) / FAST > 2 && (reach[1] - PLAZA) / FAST > 5, `a fast car reaches the end of the pieces in ${reach.map((far) => ((far - PLAZA) / FAST).toFixed(1))} s`)
})
