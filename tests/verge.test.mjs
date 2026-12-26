import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clearVerge } from '../src/vegetation/verge.ts'

const species = {
  leafy_a: { kind: 'tree', height: 11, box: [[-4, 0, -4], [4, 11, 4]] },
  palm_a: { kind: 'tree', height: 12, box: [[-5, 0, -5], [5, 12, 5]] },
  bush_a: { kind: 'bush', height: 1, box: [[-1, 0, -1], [1, 1, 1]] }
}
const road = (points, width = 8, surface = 'asphalt') => ({ width, surface, points })
const layout = { size: 256, roads: { main: road([[-100, 0, 0], [0, 0, 0], [100, 0, 0]]) } }
const flat = () => 0
const row = (x, z, scale = 1) => [x, 0, z, 0, scale, 1]
const rows = (...list) => new Float32Array(list.flat())

test('arvore com copa sobre a pista anda para fora ate liberar o asfalto', () => {
  const placed = { leafy_a: rows(row(10, 6), row(-20, -7)) }
  assert.deepEqual(clearVerge(placed, species, layout, flat), { moved: 2, felled: 0 })
  assert.ok(Math.abs(placed.leafy_a[2] - 8.6) < 0.01)
  assert.ok(Math.abs(placed.leafy_a[8] + 8.6) < 0.01)
  assert.equal(placed.leafy_a[0], 10)
})

test('arvore plantada no meio da pista sai do mapa sem mexer nas outras', () => {
  const placed = { leafy_a: rows(row(10, 0.4), row(30, 40)) }
  assert.deepEqual(clearVerge(placed, species, layout, flat), { moved: 0, felled: 1 })
  assert.deepEqual([...placed.leafy_a.slice(0, 3)], [30, 0, 40])
  assert.equal(placed.leafy_a.length, 6)
})

test('copa alta, arbusto e estrada de terra ficam como estao', () => {
  const placed = { palm_a: rows(row(10, 5)), bush_a: rows(row(10, 3)) }
  assert.deepEqual(clearVerge(placed, species, layout, flat), { moved: 0, felled: 0 })
  const track = { size: 256, roads: { trail: road(layout.roads.main.points, 8, 'dirt') } }
  assert.deepEqual(clearVerge({ leafy_a: rows(row(10, 5)) }, species, track, flat), { moved: 0, felled: 0 })
})

test('morro por cima do tunel mantem as arvores', () => {
  const placed = { leafy_a: rows(row(10, 0)) }
  assert.deepEqual(clearVerge(placed, species, layout, () => 12), { moved: 0, felled: 0 })
})

test('arvore movida ganha a altura do novo lugar', () => {
  const placed = { leafy_a: rows(row(10, 6)) }
  clearVerge(placed, species, layout, (_x, z) => z / 10)
  assert.ok(Math.abs(placed.leafy_a[1] - 0.86) < 0.01)
})
