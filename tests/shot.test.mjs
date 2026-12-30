import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Shot, correction } from '../src/game/shot.ts'

const net = { at: { x: 0, y: 0, z: 0 }, yaw: Math.PI, width: 7.3, height: 2.44 }
const ball = { x: 0, y: 1, z: 20 }
const kick = (degrees, speed = 30) => {
  const a = Math.PI + (degrees * Math.PI) / 180
  return [Math.sin(a) * speed, Math.cos(a) * speed]
}
const side = (turn, degrees) => Math.abs((Math.PI + (degrees * Math.PI) / 180 + turn - Math.PI) * 20)

test('a shot that already goes in is left alone', () => {
  assert.equal(correction(ball, ...kick(0), [net]), 0)
  assert.ok(Math.abs(correction(ball, ...kick(5), [net])) < 1e-9)
})

test('a shot that misses by a little is bent into the mouth, from both sides', () => {
  for (const degrees of [14, 20, -14, -20]) {
    const turn = correction(ball, ...kick(degrees), [net])
    assert.ok(Math.sign(turn) === -Math.sign(degrees), String(degrees))
    assert.ok(side(turn, degrees) < net.width / 2, String(degrees))
  }
})

test('a wild shot still misses, and a shot away from the goal is nobody business', () => {
  const turn = correction(ball, ...kick(36), [net])
  assert.ok(side(turn, 36) > net.width / 2)
  assert.equal(correction(ball, ...kick(70), [net]), 0)
  assert.equal(correction(ball, ...kick(180), [net]), 0)
  assert.equal(correction({ x: 0, y: 1, z: 90 }, ...kick(10), [net]), 0)
})

test('of two goals the shot helps the one in front of it', () => {
  const far = { ...net, at: { x: 0, y: 0, z: 40 }, yaw: 0 }
  assert.ok(correction(ball, ...kick(18), [far, net]) < 0)
  assert.ok(correction(ball, ...kick(180 + 18), [far, net]) < 0)
})

test('the help comes once, just after the car lets go of the ball, and keeps its speed', () => {
  const shot = new Shot()
  const dt = 1 / 60
  let [vx, vz] = kick(18)
  const before = { ...ball }
  const now = { ...ball }
  let helped = 0
  for (let i = 0; i < 40; i++) {
    if (i > 3) {
      now.x += vx * dt
      now.z += vz * dt
    }
    if (shot.step(dt, before, now, [net])) {
      helped++
      const fast = Math.hypot(vx, vz)
      vx += shot.push.x
      vz += shot.push.z
      assert.ok(Math.abs(Math.hypot(vx, vz) - fast) < 1e-6)
      assert.ok(i >= 6 && i <= 9, String(i))
    }
    Object.assign(before, now)
  }
  assert.equal(helped, 1)
  assert.ok(Math.abs(now.x + (vx / vz) * -now.z) < net.width / 2)
})
