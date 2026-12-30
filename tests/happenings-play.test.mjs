import assert from 'node:assert/strict'
import { test } from 'node:test'
import '../dev/happenings.hook.mjs'
const { openStage, Player, withHunt } = await import('../dev/happenings.rig.ts')

test('the chase: a boat that leans on a ship hits it and is thrown off, never dragged along', async () => {
  const stage = await openStage({ biome: 'praia', extra: withHunt })
  const { happenings, world, state } = stage
  stage.put(60, 410, Math.PI)
  for (let i = 0; i < 240; i++) (stage.input(), stage.step())
  assert.ok(await stage.start('hunt'))
  assert.ok(happenings.play.within > 270, 'the start is never too far to begin')
  const me = new Player(stage)
  me.pace = 30
  me.boost = true
  const side = { x: 0, z: 0 }
  let glued = 0
  let worst = 0
  for (let i = 0; i < 9000 && happenings.phase !== 'idle'; i++) {
    const ships = world.hunt.pursuit.hounds.filter(({ out, vessel }) => !out && vessel.ship.mode === 'sail').map(({ vessel }) => vessel.ship)
    const near = me.nearest(ships)
    me.drive(near && { x: near.x + near.vx * 0.8, z: near.z + near.vz * 0.8, ram: true })
    stage.step()
    const touch = ships.some((ship) => {
      ship.local(state.position.x, state.position.z, side)
      return ship.mode === 'sail' && Math.abs(side.x) - ship.beam < 3 && Math.abs(side.z) - ship.half < 3
    })
    glued = touch ? glued + 1 / 60 : 0
    worst = Math.max(worst, glued)
  }
  assert.ok(stage.news.some((line) => line.endsWith('won hunt')), stage.news.join(' | '))
  assert.ok(worst < 1.2, `${worst.toFixed(2)} s against a hull`)
})
