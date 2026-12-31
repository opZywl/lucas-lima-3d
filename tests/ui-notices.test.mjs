import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { beforeEach, mock, test } from 'node:test'

registerHooks({
  resolve: (name, context, next) => next(name.startsWith('.') && !/\.[a-z]+$/.test(name) ? `${name}.ts` : name, context),
  load: (url, context, next) => (url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context))
})

class Piece {
  children = []
  heard = new Map()
  text = ''
  get textContent() {
    return this.text + this.children.map((child) => child.textContent ?? child).join('')
  }
  set textContent(text) {
    this.text = text
  }
  append(...nodes) {
    for (const node of nodes) if (node instanceof Piece) node.parent = this
    this.children.push(...nodes)
  }
  remove() {
    this.parent.children = this.parent.children.filter((node) => node !== this)
  }
  replaceWith(node) {
    node.parent = this.parent
    this.parent.children = this.parent.children.map((old) => (old === this ? node : old))
  }
  setAttribute() {}
  addEventListener(kind, run) {
    this.heard.set(kind, run)
  }
}
globalThis.document = { hidden: false, createElement: () => new Piece() }

let clock = 0
mock.method(performance, 'now', () => clock)
mock.timers.enable({ apis: ['setInterval'] })
const pass = (seconds) => {
  for (let i = 0; i < seconds * 10; i++) {
    clock += 100
    mock.timers.tick(100)
  }
}

const { Toasts, goalNote } = await import('../src/ui/toasts.ts')
const { sailing, tricks } = await import('../src/input/guide.ts')

const words = (text) => ({ en: `${text} EN.`, pt: `${text} PT.` })
const plain = (text, more) => ({ text: words(text), icon: 'info', ...more })
const goal = (id) => goalNote({ id, group: 'driving', icon: 'car', title: words(id), hint: words('how'), value: 1, total: 1, done: true })
const said = ({ element, side }) => [...element.children, ...side.children].map((note) => note.textContent)

let locale
let toasts
beforeEach(() => {
  clock += 60000
  locale = { lang: 'pt', t: (text) => text[locale.lang] }
  toasts = new Toasts(locale, () => true)
})

test('a phone shows one notice at a time, a computer up to three', () => {
  for (const [single, most] of [[true, 1], [false, 3]]) {
    toasts = new Toasts(locale, () => true)
    toasts.single = () => single
    const seen = new Set()
    let peak = 0
    for (const name of ['ONE', 'TWO', 'THREE']) toasts.show(plain(name))
    for (const name of ['four', 'five']) toasts.show(goal(name))
    for (let i = 0; i < 300; i++) {
      pass(0.1)
      const now = said(toasts)
      peak = Math.max(peak, now.length)
      now.forEach((text) => seen.add(text))
    }
    assert.equal(peak, most)
    assert.equal(seen.size, 5, 'nothing is lost while it waits')
    assert.deepEqual(said(toasts), [])
  }
})

test('behind the title, a panel, a photo or the arrival card a notice waits and keeps its time', () => {
  let covered = true
  toasts.covered = () => covered
  toasts.show(plain('LATER'))
  pass(90)
  assert.deepEqual(said(toasts), [])
  covered = false
  pass(0.2)
  assert.deepEqual(said(toasts), ['LATER PT.'])
  pass(2)
  covered = true
  pass(30)
  assert.deepEqual(said(toasts), ['LATER PT.'])
  covered = false
  pass(1)
  assert.deepEqual(said(toasts), ['LATER PT.'])
  pass(1)
  assert.deepEqual(said(toasts), [])
})

test('only what the photo itself has to say goes over the photo, and it leaves again', () => {
  toasts.covered = () => true
  toasts.show(plain('LATER'))
  toasts.show(plain('SAVED', { over: true, key: 'photo' }))
  assert.deepEqual(said(toasts), ['SAVED PT.'])
  toasts.show(plain('SAVED AGAIN', { over: true, key: 'photo' }))
  assert.deepEqual(said(toasts), ['SAVED AGAIN PT.'])
  pass(5)
  assert.deepEqual(said(toasts), [])
})

test('a notice on screen follows the language', () => {
  toasts.show(plain('HERE'))
  locale.lang = 'en'
  toasts.write()
  assert.deepEqual(said(toasts), ['HERE EN.'])
  pass(5)
  assert.deepEqual(said(toasts), [])
})

test('on a phone every lesson is a short notice in both languages', () => {
  for (const { touch } of [tricks, sailing]) {
    for (const lang of ['en', 'pt']) {
      assert.match(touch.text[lang], /^[^a-z]+\.$/)
      assert.ok(touch.detail[lang].length > 10 && touch.detail[lang].length <= 48, touch.detail[lang])
    }
    toasts.show(touch)
    assert.equal(said(toasts).at(-1), touch.text.pt + touch.detail.pt)
  }
})
