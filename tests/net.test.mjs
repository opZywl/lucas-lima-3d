import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { needs } from '../src/core/early.ts'
import { again, steady } from '../src/core/net.ts'

const HOME = 'https://ilha.test/mundo/'
const quick = [1, 1, 1]
const scope = (answers) => {
  const calls = []
  return { calls, fetch: async (input) => { calls.push(String(input.url ?? input)); const next = answers.shift(); if (next instanceof Error) throw next; return { status: next, ok: next < 400 } } }
}
const mine = (url) => url.pathname.startsWith('/mundo/assets/')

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

test('um cancelamento para na hora', async () => {
  let count = 0
  await assert.rejects(again(async () => { count++; throw Object.assign(new Error('fim'), { name: 'AbortError' }) }, quick))
  assert.equal(count, 1)
})

test('tudo que e pedido adiantado existe e nada e pedido duas vezes', () => {
  for (const first of ['lucas', 'natal', 'praia', 'serra']) {
    const { land, home, soon, after } = needs(first)
    const all = [...land, ...home, ...soon, ...after]
    assert.deepEqual(all.filter((path) => !existsSync(new URL(`../public/assets/${path}`, import.meta.url))), [])
    assert.equal(new Set(all).size, all.length)
  }
})
