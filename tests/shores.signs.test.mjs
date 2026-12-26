import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createIsland } from '../dev/fisica.island.ts'
import { BEACH, nearest, wayOut } from '../src/shores/rules/doors.ts'
import { EXITS } from '../src/shores/rules/exits.ts'
import { ARCH, BEAST, GUESTS, LEAPS, PAIRS, PARK } from '../src/shores/rules/play.ts'
import { MARKS, SIGNS } from '../src/shores/rules/spots.ts'

const island = await createIsland()
const { physics, ground, vehicle } = island
const height = (x, z) => ground.height(x, z)
const docks = EXITS.map(({ id, dock }) => ({ id, kind: 'balloon', x: dock[0], z: dock[1], color: '#fff' }))
const landings = JSON.parse(readFileSync(new URL('../public/assets/biomes/costa.json', import.meta.url), 'utf8')).points.filter(({ name, big }) => name === 'landing' && big).map(({ id, at }) => ({ id: `ramp ${id}`, kind: 'ramp', x: at[0], z: at[2], color: '#fff' }))
const DOWN = { x: 0, y: -1, z: 0 }
const focus = (x, z) => {
  physics.focus.x = x
  physics.focus.z = z
  physics.attend(1)
  physics.update(1 / 60)
}
const free = (x, z, reach, label) => {
  for (const r of [0, reach / 2, reach])
    for (let k = 0; k < 8; k++) {
      const px = x + Math.cos((k * Math.PI) / 4) * r
      const pz = z + Math.sin((k * Math.PI) / 4) * r
      const hit = physics.raycast({ x: px, y: 9, z: pz }, DOWN, 10.4, 'solid')
      assert.ok(!hit, `${label} encosta em algo a ${r} m (${px.toFixed(0)}, ${(9 - (hit?.distance ?? 0)).toFixed(1)}, ${pz.toFixed(0)})`)
    }
}

test('as placas ficam no mar, longe das docas e das saidas, e nada encosta nelas', () => {
  vehicle.body.setEnabled(false)
  assert.ok(SIGNS.length >= 12)
  for (const [x, z] of SIGNS) {
    focus(x, z)
    assert.ok(height(x, z) < -3, `placa ${x},${z} no raso`)
    free(x, z, 5, `placa ${x},${z}`)
    for (const door of [...docks, ...landings]) assert.ok(Math.hypot(door.x - x, door.z - z) > 45, `placa ${x},${z} em cima de ${door.id}`)
  }
  for (const [x, z] of MARKS) {
    focus(x, z)
    free(x, z, 6, `marca ${x},${z}`)
    const far = Math.hypot(x, z)
    assert.ok(far > 585 && far < 615)
  }
})

test('cada seta aponta para uma saida e o caminho comeca livre, com e sem rampas prontas', () => {
  for (const doors of [[...docks, BEACH], [...docks, ...landings, BEACH]]) {
    let clear = 0
    let sum = 0
    for (const [x, z] of SIGNS) {
      const way = wayOut(x, z, doors, height)
      assert.ok(way, 'sem saida')
      assert.ok(Math.abs(Math.hypot(way.dx, way.dz) - 1) < 1e-6)
      clear += Number(way.clear)
      sum += way.away
      for (let at = 4; at <= 40; at += 4) assert.ok(height(x + way.dx * at, z + way.dz * at) < -0.9, `placa ${x},${z} aponta para a pedra`)
    }
    console.log('saidas', doors.length, 'linha direta', clear, 'de', SIGNS.length, 'media', (sum / SIGNS.length).toFixed(0), 'm')
    assert.ok(clear >= SIGNS.length * 0.7)
  }
  assert.equal(wayOut(0, 500, [], height), null)
  assert.equal(nearest(0, 500, []), null)
})

test('slalom, rampas, parque e bicho ficam em agua funda e livre', () => {
  const list = [
    ['arco', ARCH.x, ARCH.z, 7],
    ...PAIRS.flatMap((g, k) => [-1, 0, 1].map((s) => [`portao ${k}`, g.x - g.dz * g.half * s, g.z + g.dx * g.half * s, 1.4])),
    ...LEAPS.flatMap((l, k) => [[`rampa ${k}`, l.x, l.z, 6], [`aro ${k}`, l.hoop[0], l.hoop[1], 6.4], ...[-30, -18, 24, 34].map((s) => [`pista ${k}`, l.x - Math.sin(l.yaw) * s, l.z - Math.cos(l.yaw) * s, 3])]),
    ['pula pula', PARK.x, PARK.z, 6],
    ['bicho', BEAST.x, BEAST.z, 5],
    ...GUESTS.map((g) => [g.toy, g.x, g.z, 3])
  ]
  for (const [name, x, z, reach] of list) {
    focus(x, z)
    assert.ok(height(x, z) < -1.9, `${name} no raso: ${height(x, z).toFixed(1)}`)
    free(x, z, reach, name)
  }
  vehicle.body.setEnabled(true)
})
