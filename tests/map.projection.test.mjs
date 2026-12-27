import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Projection, TOP, VIEW } from '../src/ui/map/projection.ts'

const close = (a, b, slack = 1e-6) => assert.ok(Math.abs(a - b) < slack, `${a} ~ ${b}`)
const spots = [[0, 14, 0], [-606, 0, -40], [474, 0, -76], [-455, 88, -108], [20, 5, 310], [-109, 0, -513]]

test('the picture from above has one pixel for each place', () => {
  const top = new Projection(TOP)
  for (const [x, y, z] of spots) {
    close(top.x(top.u(x)), x)
    close(top.z(top.v(y, z), 0), z)
    close(top.v(y, z), top.v(0, z))
  }
  close(top.u(0), 0.5)
  close(top.aspect, 1)
})

test('the slanted picture follows x * s and (z * sin - y * cos) * s', () => {
  const view = new Projection(VIEW)
  const tilt = (VIEW.tilt * Math.PI) / 180
  const scale = 3072 / view.wide
  for (const [x, y, z] of spots) {
    const px = view.u(x) * view.wide * scale
    const py = view.v(y, z) * view.high * scale
    close(px, (x - VIEW.west) * scale, 1e-6)
    close(py, (z * Math.sin(tilt) - y * Math.cos(tilt) - VIEW.north) * scale, 1e-6)
    close(view.x(view.u(x)), x)
    close(view.z(view.v(y, z), y), z)
  }
})

test('both pictures hold the whole sea and the sanctuary', () => {
  for (const sheet of [TOP, VIEW]) {
    const flat = new Projection(sheet)
    for (let turn = 0; turn < 64; turn++) {
      const x = Math.cos((turn / 64) * Math.PI * 2) * 610
      const z = Math.sin((turn / 64) * Math.PI * 2) * 610
      assert.ok(flat.u(x) > 0 && flat.u(x) < 1 && flat.v(0, z) > 0 && flat.v(0, z) < 1, `${sheet.tilt} ${x} ${z}`)
    }
    assert.ok(flat.u(-606 - 62) > 0.02)
  }
})

test('a point of the slanted picture finds the ground it shows, hills in front hide what is behind', () => {
  const view = new Projection(VIEW)
  const hill = (x, z) => Math.max(0, 120 - Math.hypot(x + 300, z + 100) * 0.8)
  for (const [x, z] of [[0, 0], [-300, -60], [-300, -100], [-250, 40], [100, 300]]) {
    const y = hill(x, z)
    const at = view.ground(view.u(x), view.v(y, z), hill)
    close(at.x, x, 1e-6)
    close(at.z, z, 0.2)
  }
  const tower = (x, z) => (Math.hypot(x + 300, z + 100) < 20 ? 90 : 0)
  const behind = view.ground(view.u(-300), view.v(0, -150), tower)
  assert.ok(behind.z > -121 && behind.z < -79, `the tower covers it: ${behind.z}`)
})

test('a mark behind a mountain is lifted to the ridge that hides it, others keep their place', () => {
  const view = new Projection(VIEW)
  const wall = (x, z) => (Math.abs(z + 420) < 24 ? 180 : 0)
  const hidden = view.peek(-109, 0, -513, wall)
  close(hidden, view.v(180, -443), 0.006)
  assert.ok(hidden < view.v(0, -513), 'it moves up the picture')
  close(view.peek(-109, 0, -300, wall), view.v(0, -300))
  close(view.peek(-109, 180, -441, wall), view.v(180, -441), 0.001)
  const top = new Projection(TOP)
  close(top.peek(-109, 0, -513, wall), top.v(0, -513))
})
