import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createJudge, packs, species, targets, yawTo } from '../dev/mapa.juiz.mjs'
import { createSight, greenOf } from '../dev/mapa.mira.mjs'
import { createStage } from '../dev/mapa.quadro.mjs'
import { blocked } from '../tools/doorsteps.mjs'

const arrivals = JSON.parse(readFileSync(new URL('../shared/arrivals.json', import.meta.url), 'utf8'))
const byId = new Map(arrivals.map((one) => [one.id, one]))

test('every mark of the map has one place to arrive', () => {
  assert.equal(byId.size, arrivals.length)
  assert.deepEqual(targets.filter(({ id }) => !byId.has(id)).map(({ id }) => id), [])
  assert.deepEqual(arrivals.filter(({ id }) => !targets.some((target) => target.id === id)).map(({ id }) => id), [])
  for (const { id, at } of targets) assert.ok(Math.hypot(byId.get(id).at[0] - at[0], byId.get(id).at[1] - at[1]) < 0.2, `${id} moved, run dev/mapa.chegadas.mjs`)
})

test('no plant stands between the camera and the car where the trip ends', () => {
  assert.deepEqual(blocked(), [], 'run node tools/doorsteps.mjs')
})

const judge = await createJudge()

const besideOf = ({ x, z, yaw }, { look }) => {
  const turn = yawTo(x, z, ...look) - yaw
  return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))
}

test('what is worth the trip stands beside the car in the first picture, not behind it and not behind a wall', () => {
  const sight = createSight(judge, packs, species, [])
  const great = targets.filter(({ look, own }) => look && own)
  assert.ok(great.length >= 10)
  for (const target of great) {
    const spot = byId.get(target.id)
    const beside = besideOf(spot, target)
    assert.ok(beside > 0.15 && beside < 0.35, `${target.id} lies ${beside.toFixed(2)} rad beside the car`)
    assert.deepEqual([spot.look[0], spot.look[2]], target.look, `${target.id}: the camera looks elsewhere`)
    assert.ok(sight(spot, target).seen > 0.35, `${target.id} is hidden`)
  }
})

test('the first picture shows the place itself: big, uncovered and beside the car', () => {
  const stage = createStage(judge, packs, greenOf(judge.ground, packs, species, []))
  const places = targets.filter(({ look, own }) => look && !own)
  assert.ok(places.length >= 42)
  const wrong = []
  for (const target of places) {
    const spot = byId.get(target.id)
    stage.choose(target)
    const { seen, tall, wide, junk } = stage.judge(spot, spot.y ?? judge.ground.height(spot.x, spot.z), spot.look)
    const beside = besideOf(spot, target)
    const faults = [
      (spot.look[0] !== target.look[0] || spot.look[2] !== target.look[1]) && 'the camera looks elsewhere',
      !(beside > 0.05 && beside < 0.6) && `${beside.toFixed(2)} rad beside the car`,
      seen < 0.4 && `only ${(seen * 100).toFixed(0)} % uncovered`,
      Math.max(tall / 0.6, wide / 0.7) < 0.3 && `small, ${wide.toFixed(2)} by ${tall.toFixed(2)} of the frame`,
      !target.fixed && junk > 0.14 && `${(junk * 100).toFixed(0)} % of the frame is something else close by`
    ].filter(Boolean)
    if (faults.length) wrong.push(`${target.id}: ${faults.join(', ')}`)
  }
  assert.deepEqual(wrong, [])
})

test('every arrival is dry or afloat, clear, faces its thing, stays put and can leave', () => {
  const wrong = targets.flatMap((target) => judge.judge(byId.get(target.id), target).map((fault) => `${target.id}: ${fault}`))
  assert.deepEqual(wrong, [])
})
