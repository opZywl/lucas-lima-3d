import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createJudge, targets } from '../dev/mapa.juiz.mjs'

const arrivals = JSON.parse(readFileSync(new URL('../shared/arrivals.json', import.meta.url), 'utf8'))
const byId = new Map(arrivals.map((one) => [one.id, one]))

test('every mark of the map has one place to arrive', () => {
  assert.equal(byId.size, arrivals.length)
  assert.deepEqual(targets.filter(({ id }) => !byId.has(id)).map(({ id }) => id), [])
  assert.deepEqual(arrivals.filter(({ id }) => !targets.some((target) => target.id === id)).map(({ id }) => id), [])
  for (const { id, at } of targets) assert.ok(Math.hypot(byId.get(id).at[0] - at[0], byId.get(id).at[1] - at[1]) < 0.2, `${id} moved, run dev/mapa.chegadas.mjs`)
})

test('the boat lands at the sanctuary landing, looking at the giant', () => {
  const { x, z, yaw, afloat } = byId.get('sanctuary')
  assert.deepEqual([x, z, afloat], [-518, -34, true])
  assert.ok(Math.abs(yaw - Math.PI / 2) < 0.01)
})

test('every arrival is dry or afloat, clear, faces its thing, stays put and can leave', async () => {
  const judge = await createJudge()
  const wrong = targets.flatMap((target) => judge.judge(byId.get(target.id), target).map((fault) => `${target.id}: ${fault}`))
  assert.deepEqual(wrong, [])
})
