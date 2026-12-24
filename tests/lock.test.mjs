import test from 'node:test'
import assert from 'node:assert/strict'
import { slot } from '../tools/lock.mjs'

test('a fila libera a vaga para o proximo', async () => {
  const kind = `teste-${process.pid}`
  const first = await slot(kind, 1)
  await assert.rejects(slot(kind, 1, 50))
  first()
  const second = await slot(kind, 1, 2000)
  second()
})
