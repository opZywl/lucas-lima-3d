import test from 'node:test'
import assert from 'node:assert/strict'
import { climb, onTrouble, watch } from '../src/core/rescue.ts'

const walk = (webgpu) => {
  const steps = []
  for (let at = 0, modern = webgpu; ; modern = false) {
    const next = climb(at, modern)
    if (next === null) return steps
    assert.ok(next > at, 'every try must be a different one')
    steps.push((at = next))
  }
}

test('a world that fails tries the plain renderer, then the light one, and then stops', () => {
  assert.deepEqual(walk(true), [1, 2])
  assert.deepEqual(walk(false), [2])
})

test('losing the graphics is told once per loss and the renderer still does its own part', () => {
  const heard = []
  const own = []
  const renderer = { onDeviceLost: (info) => own.push(info.message), onError: (info) => own.push(info.message) }
  watch(renderer)
  onTrouble((trouble) => heard.push(trouble))
  renderer.onDeviceLost({ message: 'gone' })
  renderer.onError({ message: 'bad pipeline' })
  assert.deepEqual(own, ['gone', 'bad pipeline'])
  assert.deepEqual(heard, ['lost', 'broken'])
})
