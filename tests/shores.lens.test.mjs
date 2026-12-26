import test from 'node:test'
import assert from 'node:assert/strict'
import { watchLens } from '../dev/balao.lens.mjs'
import { EXITS } from '../src/shores/rules/exits.ts'
import { Route } from '../src/shores/rules/route.ts'

const watch = await watchLens()
const angles = [0, Math.PI, 1.6, -1.6].map((side) => ({ side }))

const check = (tag, list) => {
  const most = { inside: 0, blocked: 0, crown: 0, hidden: 0, swing: 0 }
  for (const spec of EXITS)
    for (const up of [true, false])
      for (const options of list) {
        const seen = watch(new Route(spec), up, options)
        const name = `${spec.id} ${up ? 'sobe' : 'desce'} ${JSON.stringify(options)}`
        assert.equal(seen.inside, 0, `${name}: camera dentro da pedra em ${seen.where.join(' ')}`)
        assert.ok(seen.blocked <= 3, `${name}: carro escondido ${seen.blocked} quadros em ${seen.bad.join(' ')}`)
        assert.ok(seen.crown <= 8, `${name}: camera ${seen.crown} quadros dentro de copa em ${seen.leaves.join(' ')}`)
        assert.ok(seen.hidden <= 24, `${name}: copa na frente do carro ${seen.hidden} quadros`)
        for (const key of Object.keys(most)) most[key] = Math.max(most[key], seen[key])
      }
  console.log(tag, `dentro ${most.inside} tapado ${most.blocked} copa ${most.crown} copa na frente ${most.hidden} giro por quadro ${most.swing.toFixed(1)} graus`)
  return most
}

test('a camera do voo nunca entra em pedra nem perde o carro, com ele parado em qualquer direcao', () => {
  assert.ok(check('voo', angles).swing < 7.5)
})

test('a camera aguenta a meia-volta', () => {
  assert.ok(check('meia-volta', [{ turnAt: 1 }, { turnAt: 3 }, { turnAt: 4 }]).swing < 7.5)
})

test('com menos movimento a camera tambem fica livre', () => {
  check('calmo', [{ still: true }])
})
