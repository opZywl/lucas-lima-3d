import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'

const root = new URL('..', import.meta.url)
const read = (path) => readFileSync(new URL(path, root))
const { species } = JSON.parse(read('shared/vegetation.json'))
const glb = read('public/assets/vegetation/plants.glb')
const model = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8'))
const names = new Set(model.nodes.map((node) => node.name))

test('toda planta tem malha para cada distancia', () => {
  for (const [name, { kind }] of Object.entries(species)) {
    const levels = kind === 'tree' ? 3 : 2
    for (let level = 0; level < levels; level++) assert.ok(names.has(`${name}_${level}`), `${name}_${level}`)
  }
})

test('de longe a planta fica mais leve', () => {
  for (const [name, { lod, kind }] of Object.entries(species)) {
    for (let i = 1; i < lod.triangles.length; i++) assert.ok(lod.triangles[i] < lod.triangles[i - 1] * 0.7, `${name} ${lod.triangles}`)
    assert.ok(lod.triangles[0] <= (kind === 'tree' ? 3200 : 520), `${name} ${lod.triangles[0]}`)
    assert.ok(lod.near < lod.far, name)
  }
})

test('as plantas espalhadas existem na tabela', () => {
  const { species: spread } = JSON.parse(read('public/assets/terrain/plants.json'))
  for (const [name] of spread) assert.ok(species[name], name)
})

test('folhas e malhas cabem em um mega', () => {
  const total = ['plants.glb', 'shapes.webp'].reduce((sum, file) => sum + statSync(new URL(`public/assets/vegetation/${file}`, root)).size, 0)
  assert.ok(total < 1024 * 1024, `${Math.round(total / 1024)} KB`)
})
