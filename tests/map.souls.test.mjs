import test from 'node:test'
import assert from 'node:assert/strict'
import { source } from '../tools/snapshot.mjs'

const { Souls } = await source('world/travel/souls.ts')

const at = (kin, x) => ({ kin, x, y: 40, z: 0 })

const crowd = (breu, more) => {
  const world = {
    engine: { ctx: { events: { on() {} } } },
    ui: { chart: {} },
    hunt: { vessels: { list: [{ ship: { kind: 'patrol', mode: 'patrol', x: 9, z: 9, yaw: 0 } }] } },
    wings: {
      dragons: { pilot: { spot: [0, 60, 0] }, children: [{ pilot: { spot: [4, 60, 0] } }] },
      beasts: { breu, clash: { on: false }, flock: { prey: [at('breu', 1), at('brasa', 2), at('cub', 3)] } }
    },
    ...more
  }
  const souls = new Souls(world)
  souls.update()
  return { souls, world, breu: souls.list.find(({ kin }) => kin === 'breu') }
}

test('nobody on the map is as big as the black dragon', () => {
  const { souls, breu } = crowd({}, {})
  assert.ok(souls.list.length >= 6)
  for (const { kin, size } of souls.list) if (kin !== 'breu') assert.ok(size * 1.5 < breu.size, `${kin} is as big as BREU`)
})

test('his card tells where he sleeps only when the mountain is there', () => {
  const alone = crowd({}, { lair: null }).breu.line.pt
  assert.ok(!alone.includes('Pico'))
  const { breu } = crowd({}, { lair: {} })
  assert.match(breu.line.pt, /dorme no Pico da Caveira/)
  assert.match(breu.line.en, /sleeps inside Skull Peak/)
})
