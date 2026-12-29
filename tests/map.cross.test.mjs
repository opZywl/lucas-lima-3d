import assert from 'node:assert/strict'
import test from 'node:test'
import { Cross } from '../src/ui/map/cross.ts'

const element = () => {
  const own = new Map()
  const names = new Set()
  return {
    style: {},
    hidden: false,
    classList: { toggle: (name, on) => (on ? names.add(name) : names.delete(name)), has: (name) => names.has(name) },
    append: () => {},
    setAttribute: (key, value) => own.set(key, value),
    getAttribute: (key) => own.get(key),
    addEventListener: (kind, run) => own.set(`on ${kind}`, run),
    focus() { globalThis.document.activeElement = this },
    click: () => own.get('on click')?.()
  }
}
globalThis.document = { createElement: element, activeElement: null }

const pad = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [null, pad] }, configurable: true })

const WIDE = 1000
const HIGH = 800
const pins = [{ id: 'near', name: 'NEAR.', x: 640, y: 400 }, { id: 'far', name: 'FAR.', x: 900, y: 100 }]

const table = () => {
  const said = { picked: null, looks: 0, factor: 1, lit: null }
  const field = {
    size: () => ({ wide: WIDE, high: HIGH, unit: WIDE, aspect: 1.25 }),
    place: (u, v) => ({ x: u * WIDE, y: (v * WIDE) / 1.25 }),
    home: () => ({ u: 0.5, v: 0.5 }),
    look: (u, v, factor) => { said.looks++; said.factor *= factor },
    nearest: (x, y, reach) => pins.filter((pin) => Math.hypot(pin.x - x, pin.y - y) < reach).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0] ?? null,
    picked: () => pins.find(({ id }) => id === said.picked) ?? null,
    pick: (id) => { said.picked = id },
    light: (id) => { said.lit = id }
  }
  pad.axes = [0, 0, 0, 0]
  for (const button of pad.buttons) Object.assign(button, { pressed: false, value: 0 })
  const cross = new Cross('choose', field)
  const run = (seconds) => { for (let t = 0; t < seconds; t += 1 / 60) cross.update(1 / 60) }
  return { cross, said, run }
}

test('the cross sleeps until somebody steers and leaves the focus alone', () => {
  const { cross, run } = table()
  globalThis.document.activeElement = 'title'
  run(0.5)
  assert.equal(cross.on, false)
  assert.equal(cross.node.hidden === true || cross.node.getAttribute('hidden') === '', true)
  assert.equal(globalThis.document.activeElement, 'title')
})

test('the stick moves it, letting go brings it onto the closest pin and A picks that one', () => {
  const { cross, said, run } = table()
  pad.axes = [1, 0, 0, 0]
  run(0.17)
  assert.equal(cross.on, true)
  assert.equal(globalThis.document.activeElement, cross.node)
  assert.ok(cross.u * WIDE > 590 && cross.u * WIDE < 640, `${cross.u * WIDE}`)
  pad.axes = [0, 0, 0, 0]
  run(0.8)
  assert.ok(Math.abs(cross.u * WIDE - 640) < 1, `${cross.u * WIDE}`)
  assert.equal(said.lit, 'near')
  assert.equal(cross.node.getAttribute('aria-label'), 'NEAR.')
  cross.node.click()
  assert.equal(said.picked, 'near')
})

test('walking away from the picked pin closes its card', () => {
  const { said, run } = table()
  said.picked = 'near'
  pad.axes = [-1, 0, 0, 0]
  run(0.5)
  assert.equal(said.picked, null)
})

test('it never leaves the sheet', () => {
  for (const axes of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    const { cross, run } = table()
    pad.axes = [...axes, 0, 0]
    run(4)
    const [x, y] = [cross.u * WIDE, (cross.v * WIDE) / 1.25]
    assert.ok(x >= 17 && x <= WIDE - 17 && y >= 17 && y <= HIGH - 17, `${axes}: ${x} ${y}`)
  }
})

test('triggers zoom in and out, and the directional buttons are never taken for the stick', () => {
  const { cross, said, run } = table()
  pad.buttons[7].value = 1
  run(0.5)
  assert.ok(said.factor > 2 && said.factor < 3, `${said.factor}`)
  pad.buttons[7].value = 0
  pad.buttons[6].value = 1
  run(0.5)
  assert.ok(Math.abs(said.factor - 1) < 0.1, `${said.factor}`)
  pad.buttons[6].value = 0
  assert.equal(cross.steering, false)
  assert.equal(cross.tapping, false)
  pad.buttons[15].pressed = true
  assert.equal(cross.steering, false)
  assert.equal(cross.tapping, true)
  pad.axes = [0.05, -0.06, 0, 0]
  assert.equal(cross.steering, false)
  pad.axes = [0, 0.7, 0, 0]
  assert.equal(cross.steering, true)
})

test('the arrow keys move it by small steps', () => {
  const { cross } = table()
  cross.nudge(0, 1)
  assert.equal(cross.on, true)
  assert.equal(cross.u, 0.5)
  assert.ok(cross.v > 0.51 && cross.v < 0.56, `${cross.v}`)
})
