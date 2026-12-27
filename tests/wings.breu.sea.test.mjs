import assert from 'node:assert/strict'
import test from 'node:test'
const { life, print } = await import('../dev/dragoes.breu.life.mjs')

for (const [name, kinds] of [['norte', 5], ['sul', 5], ['oeste', 5]])
  test(`an hour of his life while a boat sails through ${name}`, async () => {
    const found = await life(name, { minutes: 60, seed: 3 })
    print(name, found)
    assert.ok(found.first < 120, `first seen after ${found.first.toFixed(0)} s`)
    assert.ok(found.wait < 260, `waited ${found.wait.toFixed(0)} s`)
    assert.ok(found.met.length > 20, `only ${found.met.length} meetings`)
    assert.ok(Object.keys(found.acts).length >= kinds, Object.keys(found.acts).join())
    assert.deepEqual(found.twice, [], 'the same act twice running')
    assert.deepEqual(found.solid, [], 'opened inside something')
    assert.ok(found.pace < 78, `${found.pace.toFixed(0)} m/s in ${found.where}`)
    assert.ok(found.turn < 5.4, `turned at ${found.turn.toFixed(1)} rad/s in ${found.spun}`)
    assert.ok(found.near > 5, `came as near as ${found.near.toFixed(1)} m in ${found.close}`)
    assert.ok(found.touch < 1.8, `touched something for ${found.touch.toFixed(2)} s ${[...found.spots.keys()].join(' ')}`)
    assert.equal(found.rover, 0, 'flew into a balloon')
  })
