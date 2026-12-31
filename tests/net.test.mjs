import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { needs } from '../src/core/early.ts'
import { again, asked, shelve, steady, tidy, within } from '../src/core/net.ts'

const HOME = 'https://ilha.test/mundo/'
const quick = [1, 1, 1]
const scope = (answers) => {
  const calls = []
  return { calls, fetch: async (input) => { calls.push(String(input.url ?? input)); const next = answers.shift(); if (next instanceof Error) throw next; return { status: next, ok: next < 400 } } }
}
const mine = (url) => url.pathname.startsWith('/mundo/assets/')

test('a insistencia vale no site publicado, que abre com endereco relativo, e no servidor local', () => {
  for (const [base, page, inside, outside] of [
    ['./', 'https://ilha.test/mundo/?go', 'https://ilha.test/mundo/assets/a.glb', 'https://ilha.test/outro/a.glb'],
    ['./', 'https://ilha.test/mundo/index.html', 'https://ilha.test/mundo/assets/a.glb?x1', 'https://lucas-lima.xyz/mundo/assets/a.glb'],
    ['/', 'http://localhost:5199/dev/mundo.html', 'http://localhost:5199/assets/a.glb', 'https://ilha.test/assets/a.glb']
  ]) {
    const ours = within(base, page)
    assert.ok(ours(new URL(inside)), inside)
    assert.ok(!ours(new URL(outside)), outside)
  }
})

test('um arquivo que falha com 503 e pedido de novo ate chegar', async () => {
  const net = scope([503, 429, 200])
  steady(net, mine, HOME, quick)
  assert.equal((await net.fetch('/mundo/assets/a.glb')).status, 200)
  assert.equal(net.calls.length, 3)
})

test('a rede que cai no meio tambem ganha outra chance', async () => {
  const net = scope([new TypeError('rede'), 200])
  steady(net, mine, HOME, quick)
  assert.equal((await net.fetch('/mundo/assets/a.glb')).status, 200)
})

test('um 404 nao e insistido e pedidos de fora passam direto', async () => {
  const net = scope([404, 503])
  steady(net, mine, HOME, quick)
  assert.equal((await net.fetch('/mundo/assets/a.glb')).status, 404)
  assert.equal((await net.fetch('https://lucas-lima.xyz/api/site')).status, 503)
  assert.equal(net.calls.length, 2)
})

test('depois da ultima tentativa a resposta ruim chega a quem pediu', async () => {
  const net = scope([503, 503, 503, 503])
  steady(net, mine, HOME, quick)
  assert.equal((await net.fetch('/mundo/assets/a.glb')).status, 503)
  assert.equal(net.calls.length, 4)
})

test('sem internet ele espera a volta, por mais que demore', async () => {
  const lost = () => new TypeError('Failed to fetch')
  const net = scope([...Array.from({ length: 12 }, lost), 200])
  let probes = 0
  steady(net, mine, HOME, quick, async () => (probes++, false), 1)
  assert.equal((await net.fetch('/mundo/assets/a.glb')).status, 200)
  assert.equal(net.calls.length, 13)
  assert.equal(probes, 9)
})

test('com o site respondendo ele tenta uma ultima vez e desiste', async () => {
  let count = 0
  await assert.rejects(again(async () => { count++; throw new TypeError('sumiu') }, quick, async () => true, 1), /sumiu/)
  assert.equal(count, 5)
})

test('o que chegou adiantado e entregue uma vez, sem baixar de novo', async () => {
  const net = scope([200])
  steady(net, mine, HOME, quick)
  const early = new Response('ilha', { headers: { 'content-type': 'application/wasm' } })
  shelve(`${HOME}assets/a.wasm?x1`, Promise.resolve(early))
  const first = await net.fetch('/mundo/assets/a.wasm?x1')
  assert.equal(first.headers.get('content-type'), 'application/wasm')
  assert.equal(await first.text(), 'ilha')
  assert.deepEqual(net.calls, [])
  assert.equal((await net.fetch('/mundo/assets/a.wasm?x1')).status, 200)
  assert.equal(net.calls.length, 1)
})

test('se o adiantado falhou, ou ja foi arrumado, o pedido vai para a rede', async () => {
  const net = scope([200, 200, 200])
  steady(net, mine, HOME, quick)
  shelve(`${HOME}assets/a.glb`, Promise.reject(new TypeError('rede')))
  shelve(`${HOME}assets/b.glb`, Promise.resolve({ ok: false, status: 503 }))
  shelve(`${HOME}assets/c.glb`, Promise.resolve(new Response('c')))
  assert.equal((await net.fetch('/mundo/assets/a.glb')).status, 200)
  assert.equal((await net.fetch('/mundo/assets/b.glb')).status, 200)
  tidy()
  assert.equal((await net.fetch('/mundo/assets/c.glb')).status, 200)
  assert.equal(net.calls.length, 3)
})

test('um cancelamento para na hora', async () => {
  let count = 0
  await assert.rejects(again(async () => { count++; throw Object.assign(new Error('fim'), { name: 'AbortError' }) }, quick))
  assert.equal(count, 1)
})

test('o que o mundo ja pediu nao e pedido de novo pelo adiantado', async () => {
  const net = scope([200])
  steady(net, mine, HOME, quick)
  assert.equal(asked(`${HOME}assets/d.glb`), false)
  await net.fetch('/mundo/assets/d.glb')
  assert.equal(asked(`${HOME}assets/d.glb`), true)
})

test('tudo que e pedido adiantado existe e nada e pedido duas vezes', () => {
  for (const first of ['lucas', 'natal', 'praia', 'serra', 'mistico']) {
    const { land, home, soon, crowd, near, after } = needs(first)
    const all = [...land, ...home, ...soon, ...crowd, ...near, ...after]
    assert.ok(land.includes(`biomes/${first}.json`) && !land.includes(home[0]))
    assert.deepEqual(all.filter((path) => !existsSync(new URL(`../public/assets/${path}`, import.meta.url))), [])
    assert.equal(new Set(all).size, all.length)
  }
})
