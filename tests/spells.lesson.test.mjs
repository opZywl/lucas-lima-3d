import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import '../dev/happenings.hook.mjs'
import { withRegions } from '../dev/magia.points.mjs'
const { openStage } = await import('../dev/happenings.rig.ts')
const { SCALE, ENOUGH, Tracing, facing, lay, nearest } = await import('../src/happenings/rules/tracing.ts')
const { FIGURES } = await import('../src/spells/draw/signs.ts')

const ROOM = 96
const ORDER = ['circle', 'eight', 'braces']
const lessons = JSON.parse(readFileSync(new URL('../public/assets/spells/boards.json', import.meta.url)))
const flat = () => 0

test('class: the beads of a sign lie a metre apart, at its true size, and there is room for all of them', () => {
  for (const figure of ORDER) {
    const beads = lay(FIGURES[figure], { x: 40, z: -7 }, 0.7, flat)
    assert.ok(beads.length > 40 && beads.length <= ROOM, `${figure} ${beads.length}`)
    for (const [i, bead] of beads.entries()) {
      const next = beads[i + 1]
      if (!next || next.stroke !== bead.stroke) continue
      const gap = Math.hypot(next.x - bead.x, next.z - bead.z)
      assert.ok(gap > 0.6 && gap < 1.3, `${figure} ${gap.toFixed(2)}`)
    }
  }
  const round = lay(FIGURES.circle, { x: 0, z: 0 }, 2, flat)
  for (const { x, z } of round) assert.ok(Math.abs(Math.hypot(x, z) - SCALE) < 0.1)
})

test('class: no sign on closed ground or over a step', () => {
  const at = { x: 0, z: 0 }
  assert.equal(lay(FIGURES.circle, at, 0, (x) => (x > 3 ? NaN : 0)), null)
  assert.equal(lay(FIGURES.circle, at, 0, (x) => (x > 3 ? 4 : 0)), null)
  assert.ok(lay(FIGURES.circle, at, 0, (x) => x * 0.2))
})

test('class: light sticks to what the car touched, and a sign is done a little before its last bead', () => {
  const trace = new Tracing(ROOM)
  const beads = lay(FIGURES.circle, { x: 0, z: 0 }, 0, flat)
  trace.open(beads)
  assert.equal(trace.touch(beads[0].x, 9, beads[0].z, 1), 0, 'not from the sky')
  assert.ok(trace.touch(beads[0].x, 0, beads[0].z, 1) > 3)
  assert.equal(trace.touch(beads[0].x, 0, beads[0].z, 2), 0, 'only once')
  let last = 0
  while (!trace.done) trace.touch(beads[last].x, 0, beads[last++].z, 3)
  assert.ok(trace.share >= ENOUGH && trace.share < 1)
  trace.fill(4)
  assert.equal(trace.share, 1)
  assert.ok(beads.every((_, i) => trace.lit[i] >= 0))
})

test('class: the lesson ahead of the car comes before one as near behind it, and a sign is read from the car', () => {
  const [ahead, behind, close, far] = [[[0, -40, 0]], [[0, 40, 0]], [[0, -5, 0]], [[0, -400, 0]]]
  assert.deepEqual(nearest([behind, far, close, ahead], { x: 0, z: 0 }, { x: 0, z: -1 }), [ahead, behind])
  for (const [dx, dz] of [[1, 0], [-1, 0.2], [0.3, -1]]) {
    const yaw = facing('eight', dx, dz, 1.1)
    assert.ok(dx * Math.sin(yaw) + dz * Math.cos(yaw) >= 0)
    assert.ok(Math.abs(Math.sin(yaw - 1.1)) < 1e-9)
  }
})

test('class: the places chosen for the signs are still free (else: dev/magia.boards.mjs --write)', async () => {
  const stage = await openStage({ biome: 'mistico', extra: withRegions })
  const { kit } = stage.happenings
  const fits = lessons.filter((lesson) => lesson.every(([x, z, turn], i) => lay(FIGURES[ORDER[i]], { x, z }, turn, (x, z) => kit.free(x, z, 1.1, 7))))
  assert.ok(lessons.length >= 12, String(lessons.length))
  assert.ok(fits.length >= lessons.length * 0.7, `${fits.length} of ${lessons.length}`)
})

const STARTS = [[220, 5, -90], [193, 5.4, -140], [350, -62, 160], [234, -30, 0]]
const PACE = 9

const finger = ({ state, happenings, each }) => {
  let at = null
  each.push((dt) => {
    const { play, phase } = happenings
    at ??= state.position.clone()
    const goal = phase === 'run' ? play.peek().map((bead) => [Math.hypot(bead.x - at.x, bead.z - at.z), bead]).sort(([a], [b]) => a - b)[0] : null
    if (goal) at.add(at.clone().set(goal[1].x - at.x, goal[1].y - at.y, goal[1].z - at.z).multiplyScalar(Math.min(1, (PACE * dt) / (goal[0] || 1))))
    state.position.copy(at)
  })
}

test('class: three signs, three spells, on time, and nothing stays behind', async () => {
  for (const [i, [x, z, yaw]] of STARTS.entries()) {
    const stage = await openStage({ biome: 'mistico', seed: i + 1, extra: withRegions })
    const { happenings } = stage
    const cast = []
    stage.world.spells = { cast: (id) => (cast.push(id), true) }
    stage.put(x, z, (yaw * Math.PI) / 180)
    const before = stage.count()
    assert.ok(await stage.start('lesson'), `it starts at ${x}, ${z}`)
    finger(stage)
    for (let n = 0; n < 9000 && happenings.phase !== 'idle'; n++) stage.step()
    assert.equal(happenings.phase, 'idle')
    assert.equal(stage.news.at(-1).split(' ')[1], 'won')
    assert.deepEqual(cast, ['hue', 'clone', 'turbo'])
    assert.deepEqual(stage.count(), before)
  }
})
