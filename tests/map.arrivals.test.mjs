import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createJudge, packs, species, targets, yawTo } from '../dev/mapa.juiz.mjs'
import { createSight } from '../dev/mapa.mira.mjs'

const arrivals = JSON.parse(readFileSync(new URL('../shared/arrivals.json', import.meta.url), 'utf8'))
const byId = new Map(arrivals.map((one) => [one.id, one]))

test('every mark of the map has one place to arrive', () => {
  assert.equal(byId.size, arrivals.length)
  assert.deepEqual(targets.filter(({ id }) => !byId.has(id)).map(({ id }) => id), [])
  assert.deepEqual(arrivals.filter(({ id }) => !targets.some((target) => target.id === id)).map(({ id }) => id), [])
  for (const { id, at } of targets) assert.ok(Math.hypot(byId.get(id).at[0] - at[0], byId.get(id).at[1] - at[1]) < 0.2, `${id} moved, run dev/mapa.chegadas.mjs`)
})

const judge = await createJudge()

test('what is worth the trip stands beside the car in the first picture, not behind it and not behind a wall', () => {
  const sight = createSight(judge, packs, species, [])
  const great = targets.filter(({ look }) => look)
  assert.ok(great.length >= 16)
  for (const target of great) {
    const spot = byId.get(target.id)
    const turn = yawTo(spot.x, spot.z, ...target.look) - spot.yaw
    const beside = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))
    assert.ok(beside > 0.15 && beside < 0.35, `${target.id} lies ${beside.toFixed(2)} rad beside the car`)
    assert.deepEqual([spot.look[0], spot.look[2]], target.look, `${target.id}: the camera looks elsewhere`)
    assert.ok(sight(spot, target).seen > 0.35, `${target.id} is hidden`)
  }
})

test('every arrival is dry or afloat, clear, faces its thing, stays put and can leave', () => {
  const wrong = targets.flatMap((target) => judge.judge(byId.get(target.id), target).map((fault) => `${target.id}: ${fault}`))
  assert.deepEqual(wrong, [])
})
