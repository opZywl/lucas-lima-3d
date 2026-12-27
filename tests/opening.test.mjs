import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readHeights, REGIONS } from '../dev/fisica.island.ts'
import { climb, flat, front, lastOf, shotOf } from '../src/opening/pace.ts'
import art from '../src/opening/sketch.json' with { type: 'json' }

const WORLD = 330
const SCREENS = { celular: 390 / 844, deitado: 844 / 390, tablet: 3 / 4, quadrada: 1, notebook: 16 / 10, comum: 16 / 9, larga: 21 / 9 }
const CAR = [-1.25, 1.25].flatMap((side) => [0.05, 2.7].flatMap((up) => [-2.4, 2.4].map((back) => [side, up, back])))

test('a onda so cresce e pinta o mundo inteiro em poucos segundos', () => {
  assert.equal(front(-1), 0)
  assert.equal(front(0), 0)
  let last = 0
  for (let at = 0.02; at < 5; at += 0.02) {
    const reach = front(at)
    assert.ok(reach > last, `parou em ${at.toFixed(2)} s`)
    last = reach
  }
  assert.ok(lastOf(WORLD) > 2 && lastOf(WORLD) < 4, `demora ${lastOf(WORLD)}`)
  for (const metres of [1, 6.5, 40, WORLD]) assert.ok(Math.abs(front(lastOf(metres)) - metres) < 1e-6 * metres + 1e-9)
})

test('a tinta sobe pelo carro sem voltar', () => {
  assert.equal(climb(-1), 0)
  assert.equal(climb(2), 1)
  for (let at = 0; at < 1; at += 0.05) assert.ok(climb(at + 0.05) > climb(at))
})

test('o carro cabe inteiro na abertura em qualquer tela', () => {
  for (const [name, aspect] of Object.entries(SCREENS)) {
    const reach = Math.tan((shotOf(aspect).fov * Math.PI) / 360)
    for (const corner of CAR) {
      const [x, y] = flat(corner)
      assert.ok(Math.abs(y) < reach * 0.97, `${name}: sai por cima ou por baixo em ${corner}`)
      assert.ok(Math.abs(x) < reach * aspect * 0.97, `${name}: sai pelo lado em ${corner}`)
    }
  }
})

test('o desenho da abertura tem tracos inteiros e perto do carro', () => {
  assert.ok(art.strokes.length > 100)
  for (const [kind, ...steps] of art.strokes) {
    assert.ok([0, 1, 2].includes(kind))
    assert.ok(steps.length >= 4 && steps.length % 2 === 0)
    let [x, y] = [0, 0]
    for (let i = 0; i < steps.length; i += 2) {
      x += steps[i] / art.unit
      y += steps[i + 1] / art.unit
      assert.ok(Math.hypot(x, y) < 1.2, `traco longe: ${x} ${y}`)
    }
  }
})

test('cada bioma recebe o carro com as rodas no chao', () => {
  const height = readHeights()
  for (const region of REGIONS) {
    const { points } = JSON.parse(readFileSync(new URL(`../public/assets/biomes/${region}.json`, import.meta.url), 'utf8'))
    for (const { name, at } of points) {
      if (name !== 'spawn') continue
      const gap = at[1] - height(at[0], at[2])
      assert.ok(Math.abs(gap) < 0.25, `${region}: chegada a ${gap.toFixed(2)} m do chao`)
    }
  }
})
