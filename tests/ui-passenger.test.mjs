import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { beforeEach, mock, test } from 'node:test'

registerHooks({
  resolve: (name, context, next) => next(name.startsWith('.') && !/\.[a-z]+$/.test(name) ? `${name}.ts` : name, context),
  load: (url, context, next) => (url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, url.endsWith('.json') ? { ...context, importAttributes: { type: 'json' } } : context))
})

class Piece {
  children = []
  style = {}
  dataset = {}
  hidden = false
  #text = ''
  classList = { toggle() {}, add() {}, remove() {} }
  get textContent() {
    return this.#text + this.children.map((child) => child.textContent ?? child).join('')
  }
  set textContent(text) {
    this.children = []
    this.#text = text
  }
  get firstElementChild() {
    return this.children[0] ?? new Piece()
  }
  setAttribute(name, value) {
    if (name === 'hidden') this.hidden = value !== false
  }
  append(...nodes) {
    this.children.push(...nodes)
  }
  replaceChildren(...nodes) {
    this.#text = ''
    this.children = nodes.filter(Boolean)
  }
  replaceWith() {}
  addEventListener() {}
  querySelector() {
    return new Piece()
  }
  getContext() {
    return new Proxy({}, { get: () => () => ({}) })
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 10, height: 10 }
  }
  getAnimations() {
    return []
  }
  animate() {
    return { finished: Promise.resolve(), cancel() {} }
  }
}
Object.assign(globalThis, {
  document: { createElement: () => new Piece() },
  ResizeObserver: class { observe() {} },
  Image: Piece,
  Path2D: class {},
  devicePixelRatio: 1,
  innerHeight: 844
})

mock.timers.enable({ apis: ['setTimeout'] })

const { Hud } = await import('../src/ui/hud.ts')
const { Locale } = await import('../src/ui/i18n.ts')
const { sailing, tricks } = await import('../src/input/guide.ts')

const spot = { x: 0, y: 0, z: 0 }
const car = (more) => ({ position: spot, forward: { x: 0, y: 0, z: -1 }, speed: 0, throttle: 0, afloat: false, ...more })

let told
let hud
const start = (device) => {
  told = []
  hud = new Hud(new Locale('pt'), device, { map() {}, menu() {}, camera() {}, mute() {}, interact() {}, respawn() {}, tell: (tip) => told.push(tip) }, () => false)
  hud.minimap.update = () => {}
  hud.element.hidden = false
  for (let i = 0; i < 100; i++) hud.update(0.2, car())
}
const drive = (seconds, more) => {
  for (let i = 0; i < seconds * 5; i++) hud.update(0.2, car(more))
}
const card = () => {
  const find = (node) => (node.className?.startsWith?.('prompt') ? node : node.children?.map?.(find).find(Boolean))
  return find(hud.element)
}

beforeEach(() => start('touch'))

test('a passenger gets no lesson about driving, and gets it after the ride', () => {
  hud.riding = true
  drive(60, { speed: 12 })
  drive(1, { afloat: true })
  assert.deepEqual(told, [])
  hud.riding = false
  drive(60, { speed: 12 })
  drive(1, { afloat: true })
  assert.deepEqual(told, [tricks.touch, sailing.touch])
})

test('a pedal held on a ride never offers the way back to the road', () => {
  hud.riding = true
  drive(8, { throttle: 1 })
  assert.equal(card().hidden, true)
  hud.riding = false
  drive(4, { throttle: 1 })
  assert.equal(card().hidden, false)
})

test('on a phone the big region card stays away during a ride, on a computer it does not', () => {
  hud.setBiome('natal')
  assert.equal(hud.arriving, true)
  hud.riding = true
  assert.equal(hud.arriving, false)
  hud.setBiome('mistico')
  assert.equal(hud.arriving, false)
  start('keyboard')
  hud.riding = true
  hud.setBiome('mistico')
  assert.equal(hud.arriving, true)
})
