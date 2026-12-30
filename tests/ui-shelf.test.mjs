import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Shelf } from '../src/ui/shelf.ts'

const prize = (kind, key) => ({ kind, key })

test('one prize at a time, achievements first', () => {
  const shelf = new Shelf()
  shelf.push(prize('step', 'a'), 0)
  shelf.push(prize('place', 'b'), 0)
  shelf.push(prize('unlock', 'c'), 0)
  shelf.push(prize('reward', 'd'), 0)
  assert.deepEqual([1, 2, 3, 4, 5].map((now) => shelf.take(now)?.key), ['c', 'd', 'b', 'a', undefined])
})

test('nothing shows while an event runs, and after a breath the prizes come', () => {
  const shelf = new Shelf()
  shelf.hold(true, 0)
  shelf.push(prize('unlock', 'a'), 1)
  shelf.push(prize('step', 'old'), 2)
  for (let now = 2; now < 60; now++) assert.equal(shelf.take(now), null)
  shelf.push(prize('step', 'new'), 58)
  shelf.hold(false, 60)
  assert.equal(shelf.take(60.2), null)
  assert.equal(shelf.take(61).key, 'a')
  assert.equal(shelf.take(61).key, 'new')
  assert.equal(shelf.take(61), null)
})

test('many achievements at once become one note', () => {
  const shelf = new Shelf()
  for (const key of ['a', 'b', 'c', 'd']) shelf.push(prize('unlock', key), 0)
  shelf.push(prize('reward', 'hat'), 0)
  const bundle = shelf.take(1)
  assert.equal(bundle.kind, 'unlock')
  assert.deepEqual(bundle.list.map(({ key }) => key), ['a', 'b', 'c', 'd'])
  assert.equal(shelf.take(1).key, 'hat')
  assert.equal(shelf.length, 0)
})

test('the same goal told twice waits only once, with the last number', () => {
  const shelf = new Shelf()
  shelf.push({ ...prize('step', 'trees'), value: 3 }, 0)
  shelf.push({ ...prize('step', 'trees'), value: 4 }, 1)
  shelf.push({ ...prize('unlock', 'trees'), value: 5 }, 2)
  assert.equal(shelf.length, 1)
  assert.equal(shelf.take(2).value, 5)
})
