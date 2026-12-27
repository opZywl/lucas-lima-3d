import assert from 'node:assert/strict'
import test from 'node:test'
import { pierced } from '../dev/fisica.pierced.mjs'

test('the ground never comes up through the road', () => {
  const { total, bad, places } = pierced()
  assert.ok(total > 20000, `only ${total.toFixed(0)} m2 of road were found`)
  assert.ok(places[0].area < 0.6, `${places[0].area.toFixed(2)} m2 of ground cover the road at ${places[0].x.toFixed(0)}, ${places[0].z.toFixed(0)}`)
  assert.ok(bad < 6, `${bad.toFixed(1)} m2 of ground cover the road`)
})
