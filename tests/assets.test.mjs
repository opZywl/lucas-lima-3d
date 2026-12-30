import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import '../dev/dragoes.hook.mjs'

registerHooks({
  load(link, context, next) {
    const got = next(link, context)
    return link.endsWith('/core/url.ts') ? { ...got, source: `import.meta.env = { BASE_URL: 'http://ilha.test/' }\n${got.source}` } : got
  }
})
const { Assets } = await import('../src/core/assets.ts')

const asked = []
let broken = true
globalThis.fetch = async (input) => {
  const path = new URL(input.url ?? input).pathname.replace('/assets/', '')
  asked.push(path)
  if (path.startsWith('no/')) return new Response('', { status: 404 })
  const bytes = new TextEncoder().encode('{"stones":[1,2,3]}')
  if (!broken) return new Response(bytes)
  broken = false
  let turn = 0
  return new Response(new ReadableStream({ pull: (out) => (turn++ ? out.error(new TypeError('network error')) : out.enqueue(bytes.subarray(0, 7))) }))
}

test('a file that breaks halfway is asked again, a missing one is not', async () => {
  const assets = new Assets()
  assert.equal((await assets.binary('hunt/fleet.bin')).byteLength, 18)
  assert.equal(asked.length, 2)
  broken = true
  assert.deepEqual(await assets.json('hunt/fleet.json'), { stones: [1, 2, 3] })
  assert.equal(asked.length, 4)
  await assert.rejects(assets.binary('no/such.bin'), /404 no\/such\.bin/)
  assert.equal(asked.length, 5)
})
