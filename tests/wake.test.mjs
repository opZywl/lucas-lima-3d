import assert from 'node:assert/strict'
import { test } from 'node:test'
import { float, vec3 } from 'three/tsl'
import { Wake } from '../src/water/wake.ts'

const LIFE = 3.8
const FLOATS = 8
const ACROSS = 9

const sail = (hz, speed, seconds = 6) => {
  const wake = new Wake({ water: () => 0 }, { lace: (_, cover) => cover, white: () => vec3(1), rise: () => float(0) })
  const car = { position: { x: 0, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: -speed }, forward: { x: 0, y: 0, z: -1 }, speed, afloat: true, airborne: false }
  let shortest = Infinity
  let widest = 0
  for (let i = 1; i <= seconds * hz; i++) {
    car.position.z -= speed / hz
    wake.update(car, i / hz, 1 / hz)
    if (i / hz < LIFE + 0.5) continue
    const { array } = wake.mesh.geometry.attributes.trail.data
    const rows = Array.from({ length: array.length / FLOATS / ACROSS }, (_, row) => array[row * ACROSS * FLOATS + 1])
    shortest = Math.min(shortest, rows.at(-1) - rows[0])
    widest = Math.max(widest, ...rows.slice(1).map((z, k) => z - rows[k]))
  }
  assert.equal(wake.mesh.visible, true, `${hz} Hz a ${speed} m/s: sem esteira`)
  return { shortest, widest }
}

test('the wake is as long on a fast screen as on a slow one, at any speed', () => {
  for (const hz of [30, 60, 75, 120, 144, 165, 240])
    for (const speed of [2, 5, 9, 14, 22]) {
      const { shortest, widest } = sail(hz, speed)
      assert.ok(shortest > speed * LIFE * 0.9, `${hz} Hz a ${speed} m/s: esteira de ${shortest.toFixed(1)} m`)
      assert.ok(widest < speed * 0.12 + 0.2, `${hz} Hz a ${speed} m/s: buraco de ${widest.toFixed(1)} m`)
    }
})
