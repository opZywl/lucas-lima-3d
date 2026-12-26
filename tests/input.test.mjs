import test from 'node:test'
import assert from 'node:assert/strict'
import { source } from '../tools/snapshot.mjs'

const map = await source('input/mapping.ts')
const { Hands, PAD, Repeater, approach, awake, createDrive, curve, deadzone, fromKeys, fromPad, fromTouch, merge, pinchZoom, pulled, smooth, wheelZoom } = map

const drive = (change = {}) => ({ ...createDrive(), ...change })

const pad = (axes = [0, 0, 0, 0], buttons = {}) => ({
  axes,
  buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: (buttons[index] ?? 0) > 0.5, value: buttons[index] ?? 0 }))
})
const near = (value, expected, margin = 1e-6) => assert.ok(Math.abs(value - expected) <= margin, `${value} is not ${expected}`)

test('keys: WASD and arrows drive, opposite keys cancel', () => {
  assert.deepEqual(fromKeys(new Set(['KeyW', 'KeyD', 'ShiftLeft']), createDrive()), drive({ throttle: 1, steer: 1, boost: true }))
  assert.deepEqual(fromKeys(new Set(['ArrowDown', 'ArrowLeft', 'KeyB']), createDrive()), drive({ brake: 1, steer: -1, handbrake: 1 }))
  assert.equal(fromKeys(new Set(['KeyA', 'ArrowRight']), createDrive()).steer, 0)
  assert.deepEqual(fromKeys(new Set(['KeyQ']), drive({ throttle: 1, brake: 1, steer: 1, handbrake: 1, boost: true, hop: 1, lift: [1, 1, 1, 1] })), createDrive())
})

test('Space hops, Ctrl and B pull the handbrake, Shift boosts', () => {
  assert.deepEqual(fromKeys(new Set(['Space']), createDrive()), drive({ hop: 1 }))
  for (const code of ['ControlLeft', 'ControlRight', 'KeyB']) assert.deepEqual(fromKeys(new Set([code]), createDrive()), drive({ handbrake: 1 }), code)
  for (const code of ['ShiftLeft', 'ShiftRight']) assert.deepEqual(fromKeys(new Set([code]), createDrive()), drive({ boost: true }), code)
})

test('the number pad and the digits lift the corners of the car', () => {
  const lift = (...codes) => fromKeys(new Set(codes), createDrive()).lift
  assert.deepEqual(lift('Numpad8'), [1, 1, 0, 0])
  assert.deepEqual(lift('Numpad2'), [0, 0, 1, 1])
  assert.deepEqual(lift('Numpad4'), [1, 0, 1, 0])
  assert.deepEqual(lift('Numpad6'), [0, 1, 0, 1])
  assert.deepEqual(lift('Numpad7'), [1, 0, 0, 0])
  assert.deepEqual(lift('Numpad3'), [0, 0, 0, 1])
  assert.deepEqual(lift('Digit1', 'Digit3'), [0, 1, 1, 0])
  assert.equal(fromKeys(new Set(['Numpad8', 'KeyW']), createDrive()).throttle, 1)
})

test('arrows drive on their own and lift the car while the letters drive', () => {
  const hands = new Hands()
  const arrows = new Set(['ArrowUp'])
  assert.equal(hands.step(arrows, 0.1), true)
  assert.equal(fromKeys(arrows, createDrive(), hands.arrowsDrive).throttle, 1)
  const both = new Set(['KeyW', 'ArrowUp', 'ArrowLeft'])
  assert.equal(hands.step(both, 0.1), false)
  const out = fromKeys(both, createDrive(), hands.arrowsDrive)
  assert.deepEqual([out.throttle, out.steer, out.lift], [1, 0, [1, 1, 1, 0]])
  for (let i = 0; i < 20; i++) assert.equal(hands.step(i % 2 ? arrows : new Set(), 0.25), false, 'short taps right after the letters still lift')
  hands.step(new Set(), 0.01)
  for (let i = 0; i < 5; i++) assert.equal(hands.step(arrows, 0.1), false)
  for (let i = 0; i < 2; i++) hands.step(arrows, 0.1)
  assert.equal(hands.arrowsDrive, true, 'who keeps an arrow down without any letter wants to drive')
  hands.step(both, 0.1)
  assert.equal(hands.step(new Set(), 5.9), false)
  assert.equal(hands.step(new Set(), 0.2), true, 'after a while they drive again')
})

test('every key has one job', () => {
  const taken = [...Object.keys(map.keyDrive), ...Object.keys(map.keyLift)]
  assert.equal(new Set(taken).size, taken.length)
  assert.ok(Object.keys(map.keyActions).every((code) => !taken.includes(code)))
  const buttons = map.padDriving.map(([button]) => button)
  assert.equal(new Set(buttons).size, buttons.length)
  for (const button of [PAD.rt, PAD.lt, PAD.x, PAD.b, PAD.y, PAD.lb, PAD.rb, PAD.left, PAD.right]) assert.ok(!buttons.includes(button), `button ${button}`)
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
  const out = fromPad(pad([0.5, 0], { [PAD.rt]: 0.5, [PAD.lt]: 0.02, [PAD.x]: 1, [PAD.b]: 1 }), createDrive())
  near(out.throttle, 0.5, 0.01)
  assert.equal(out.brake, 0)
  assert.ok(out.steer > 0.2 && out.steer < 0.5)
  assert.equal(out.handbrake, 1)
  assert.equal(out.boost, true)
  assert.equal(fromPad(pad([0, 0], { [PAD.y]: 1 }), createDrive()).hop, 1)
  assert.deepEqual(fromPad(pad([0, 0], { [PAD.lb]: 1 }), createDrive()).lift, [1, 0, 1, 0])
  assert.deepEqual(fromPad(pad([0, 0], { [PAD.rb]: 1 }), createDrive()).lift, [0, 1, 0, 1])
  assert.equal(fromPad(pad([0.4, 0], { [PAD.left]: 1 }), createDrive()).steer, -1)
  assert.deepEqual(fromPad({ axes: [], buttons: [] }, createDrive()), createDrive())
})

test('touch: drift and hop have their own buttons, both pedals also drift, boost also accelerates', () => {
  assert.deepEqual(fromTouch(0.03, true, false, false, createDrive()), drive({ throttle: 1 }))
  assert.deepEqual(fromTouch(1, true, true, false, createDrive()), drive({ throttle: 1, steer: 1, handbrake: 1 }))
  assert.deepEqual(fromTouch(-1, false, false, true, createDrive()), drive({ throttle: 1, steer: -1, boost: true }))
  assert.deepEqual(fromTouch(0, true, false, false, createDrive(), true), drive({ throttle: 1, handbrake: 1 }))
  assert.deepEqual(fromTouch(0, true, false, false, createDrive(), false, true), drive({ throttle: 1, hop: 1 }))
  assert.equal(fromTouch(0, false, true, false, createDrive()).brake, 1)
})

test('touch: pulling the hop button to a side raises that side of the car instead of hopping', () => {
  assert.equal(pulled(6, -9), null)
  assert.deepEqual([pulled(0, -40), pulled(3, 40), pulled(-40, 8), pulled(40, 8)], [[0, 1], [2, 3], [0, 2], [1, 3]])
  assert.deepEqual(fromTouch(0, false, false, false, createDrive(), false, true, pulled(-40, 8)), drive({ lift: [1, 0, 1, 0] }))
  const held = createDrive()
  fromTouch(0, false, false, false, held, false, true, pulled(0, -40))
  assert.deepEqual(fromTouch(0, false, false, false, held), drive())
})

test('devices add up: the strongest command wins', () => {
  const keys = fromKeys(new Set(['KeyW', 'KeyA']), createDrive())
  const stick = fromPad(pad([0.6, 0], { [PAD.lt]: 1 }), createDrive())
  assert.deepEqual(merge(structuredClone(keys), stick), drive({ throttle: 1, brake: 1, steer: -1 }))
  const hop = fromPad(pad([0, 0], { [PAD.y]: 1, [PAD.lb]: 1 }), createDrive())
  assert.deepEqual(merge(fromKeys(new Set(['Numpad6']), createDrive()), hop), drive({ hop: 1, lift: [1, 1, 1, 1] }))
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
  assert.ok(frames > 3 && frames < 10, `${frames} frames to full lock`)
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

test('rumble: the strongest hit wins, a bomb far away and the keyboard stay silent, reduced motion too', async () => {
  const { Events } = await source('core/events.ts')
  const { Rumble } = await source('input/rumble.ts')
  const felt = []
  const { getGamepads } = navigator
  navigator.getGamepads = () => [{ vibrationActuator: { playEffect: async (_, { duration, strongMagnitude }) => felt.push([duration, strongMagnitude]) } }, null]
  try {
    let device = 'gamepad'
    const events = new Events()
    const rumble = new Rumble(events, () => device)
    const at = { x: 0, y: 0, z: 0 }
    events.emit('boom', { position: at, radius: 7, source: 'bomb', car: false })
    assert.equal(felt.length, 0)
    events.emit('crash', { force: 0.4, speed: 12, position: at })
    events.emit('wreck', { position: at })
    events.emit('crash', { force: 0.4, speed: 12, position: at })
    assert.equal(felt.length, 2)
    assert.ok(felt[1][0] > felt[0][0] && felt[1][1] > felt[0][1])
    device = 'keyboard'
    events.emit('wreck', { position: at })
    device = 'gamepad'
    rumble.calm = true
    events.emit('wreck', { position: at })
    rumble.calm = false
    rumble.dispose()
    events.emit('wreck', { position: at })
    assert.equal(felt.length, 2)
  } finally {
    navigator.getGamepads = getGamepads
  }
})
