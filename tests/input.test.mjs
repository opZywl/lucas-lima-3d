import test from 'node:test'
import assert from 'node:assert/strict'
import { source } from '../tools/snapshot.mjs'

const map = await source('input/mapping.ts')
const { PAD, Repeater, approach, awake, createDrive, curve, deadzone, fromKeys, fromPad, fromTouch, merge, pinchZoom, smooth, wheelZoom } = map

const pad = (axes = [0, 0, 0, 0], buttons = {}) => ({
  axes,
  buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: (buttons[index] ?? 0) > 0.5, value: buttons[index] ?? 0 }))
})
const near = (value, expected, margin = 1e-6) => assert.ok(Math.abs(value - expected) <= margin, `${value} is not ${expected}`)

test('keys: WASD and arrows drive, opposite keys cancel', () => {
  assert.deepEqual(fromKeys(new Set(['KeyW', 'KeyD', 'ShiftLeft']), createDrive()), { throttle: 1, brake: 0, steer: 1, handbrake: 0, boost: true })
  assert.deepEqual(fromKeys(new Set(['ArrowDown', 'ArrowLeft', 'Space']), createDrive()), { throttle: 0, brake: 1, steer: -1, handbrake: 1, boost: false })
  assert.equal(fromKeys(new Set(['KeyA', 'ArrowRight']), createDrive()).steer, 0)
  assert.deepEqual(fromKeys(new Set(['KeyQ']), { throttle: 1, brake: 1, steer: 1, handbrake: 1, boost: true }), createDrive())
})

test('every key has one job', () => {
  const drive = Object.keys(map.keyDrive)
  assert.ok(Object.keys(map.keyActions).every((code) => !drive.includes(code)))
  for (const action of ['interact', 'horn', 'respawn', 'camera', 'map', 'photo', 'menu']) {
    assert.ok(Object.values(map.keyActions).includes(action), action)
    assert.ok(map.padDriving.some(([, value]) => value === action), action)
  }
})

test('stick: dead zone, full lock before the edge, softer in the middle', () => {
  assert.equal(deadzone(0.08), 0)
  assert.equal(deadzone(-0.12), 0)
  assert.equal(deadzone(0.97), 1)
  assert.equal(deadzone(-1), -1)
  assert.equal(deadzone(Number.NaN), 0)
  assert.ok(deadzone(0.13) < 0.02)
  assert.ok(curve(0.5) < 0.5 && curve(-0.5) > -0.5)
  assert.equal(curve(1), 1)
})

test('gamepad: analogue triggers, stick, directional pad and buttons', () => {
  const drive = fromPad(pad([0.5, 0], { [PAD.rt]: 0.5, [PAD.lt]: 0.02, [PAD.rb]: 1, [PAD.b]: 1 }), createDrive())
  near(drive.throttle, 0.5, 0.01)
  assert.equal(drive.brake, 0)
  assert.ok(drive.steer > 0.2 && drive.steer < 0.5)
  assert.equal(drive.handbrake, 1)
  assert.equal(drive.boost, true)
  assert.equal(fromPad(pad([0.4, 0], { [PAD.left]: 1 }), createDrive()).steer, -1)
  assert.deepEqual(fromPad({ axes: [], buttons: [] }, createDrive()), createDrive())
})

test('touch: both pedals pull the handbrake, boost also accelerates', () => {
  assert.deepEqual(fromTouch(0.03, true, false, false, createDrive()), { throttle: 1, brake: 0, steer: 0, handbrake: 0, boost: false })
  assert.deepEqual(fromTouch(1, true, true, false, createDrive()), { throttle: 1, brake: 0, steer: 1, handbrake: 1, boost: false })
  assert.deepEqual(fromTouch(-1, false, false, true, createDrive()), { throttle: 1, brake: 0, steer: -1, handbrake: 0, boost: true })
  assert.equal(fromTouch(0, false, true, false, createDrive()).brake, 1)
})

test('devices add up: the strongest command wins', () => {
  const keys = fromKeys(new Set(['KeyW', 'KeyA']), createDrive())
  const stick = fromPad(pad([0.6, 0], { [PAD.lt]: 1 }), createDrive())
  assert.deepEqual(merge({ ...keys }, stick), { throttle: 1, brake: 1, steer: -1, handbrake: 0, boost: false })
  assert.equal(awake(createDrive()), false)
  assert.equal(awake(keys), true)
})

test('smoothing: ramps up, returns faster, never overshoots', () => {
  near(approach(0, 1, 2, 4, 0.1), 0.2)
  near(approach(1, 0, 2, 4, 0.1), 0.6)
  near(approach(-0.5, 1, 2, 4, 0.05), -0.2)
  assert.equal(approach(0.95, 1, 2, 4, 1), 1)
  assert.equal(approach(0.1, 0, 2, 4, 1), 0)
  const out = createDrive()
  const target = fromKeys(new Set(['KeyW', 'KeyD']), createDrive())
  let frames = 0
  while (out.steer < 1 && frames < 200) {
    smooth(out, target, 'keyboard', 1 / 60)
    frames++
  }
  assert.ok(frames > 15 && frames < 30, `${frames} frames to full lock`)
  for (let i = 0; i < 40; i++) smooth(out, createDrive(), 'keyboard', 1 / 60)
  assert.deepEqual(out, createDrive())
})

test('smoothing gives the same result at 30 and 144 frames per second', () => {
  const run = (rate) => {
    const out = createDrive()
    const target = fromKeys(new Set(['KeyW', 'KeyA']), createDrive())
    for (let i = 0; i < rate * 0.2; i++) smooth(out, target, 'keyboard', 1 / rate)
    return out
  }
  near(run(30).steer, run(144).steer, 0.03)
  near(run(30).throttle, run(144).throttle, 0.05)
})

test('zoom: wheel and pinch move the camera the expected way', () => {
  assert.ok(wheelZoom(100) > 1 && wheelZoom(-100) < 1)
  near(wheelZoom(100) * wheelZoom(-100), 1)
  assert.equal(wheelZoom(99999), wheelZoom(240))
  assert.ok(wheelZoom(3, 1) > 1.05)
  assert.ok(pinchZoom(100, 120) < 1 && pinchZoom(120, 100) > 1)
  assert.equal(pinchZoom(0, 100), 1)
})

test('menus: a held direction repeats after a pause', () => {
  const repeater = new Repeater()
  const down = pad([0, 0.9, 0, 0])
  assert.equal(repeater.step(down, 0.016), 'down')
  assert.equal(repeater.step(down, 0.1), null)
  assert.equal(repeater.step(down, 0.3), 'down')
  assert.equal(repeater.step(down, 0.05), null)
  assert.equal(repeater.step(down, 0.1), 'down')
  assert.equal(repeater.step(pad(), 0.016), null)
  assert.equal(repeater.step(pad([0, 0, 0, 0], { [PAD.left]: 1 }), 0.016), 'left')
})
