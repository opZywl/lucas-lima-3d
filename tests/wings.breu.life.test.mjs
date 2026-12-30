import assert from 'node:assert/strict'
import test from 'node:test'
const { life, print } = await import('../dev/dragoes.breu.life.mjs')
const { hours } = await import('../dev/dragoes.breu.horas.mjs')

const PLACES = (process.env.LUGARES ?? 'lucas,praia,serra,natal').split(',')

for (const name of PLACES)
  test(`an hour of his life while somebody drives through ${name}`, async () => {
    const found = await life(name, { minutes: 60, seed: 3 })
    print(name, found)
    assert.ok(found.first < 120, `first seen after ${found.first.toFixed(0)} s`)
    assert.ok(found.wait < 240, `waited ${found.wait.toFixed(0)} s`)
    assert.ok(found.met.length > 24, `only ${found.met.length} meetings`)
    assert.ok(Object.keys(found.acts).length >= 8, Object.keys(found.acts).join())
    assert.deepEqual(found.twice, [], 'the same act twice running')
    assert.deepEqual(found.solid, [], 'opened inside something')
    assert.ok(found.pace < 78, `${found.pace.toFixed(0)} m/s in ${found.where}`)
    assert.ok(found.turn < 5.4, `turned at ${found.turn.toFixed(1)} rad/s in ${found.spun}`)
    assert.ok(found.near > 9, `came as near as ${found.near.toFixed(1)} m in ${found.close}`)
    assert.ok(found.touch < 1.8, `touched something for ${found.touch.toFixed(2)} s ${[...found.spots.keys()].join(' ')}`)
    assert.equal(found.rover, 0, 'flew into a balloon')
    assert.ok(found.cost < 0.1, `${found.cost.toFixed(3)} ms per frame`)
  })

test('whatever the lot decides, he never stays away for four minutes', async () => {
  const found = await hours(Number(process.env.HORAS ?? 8), ['serra', 'natal'], 4, 21)
  for (const { place, seed, wait } of found) assert.ok(wait < 240, `${place} ${seed}: waited ${wait.toFixed(0)} s`)
})
