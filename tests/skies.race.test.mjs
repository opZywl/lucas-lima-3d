import assert from 'node:assert/strict'
import test from 'node:test'
import { DT, Driver, START, openRace } from '../dev/voo.corrida.mjs'
import { appetite } from '../dev/apetite.mjs'
const { inside, openAir, readWays } = await import('../dev/voo.air.mjs')
const { lampsOf } = await import('../dev/voo.race.mjs')

const BAKE = 'run: node --experimental-strip-types --no-warnings dev/voo.field.mjs'
const COLUMN = [0, 0.7, 1.35]
const air = await openAir()
const { race: plan } = readWays()

const spare = ({ marks }) => {
  const held = []
  for (let mark = marks.take(); mark; mark = marks.take()) held.push(mark)
  for (const mark of held) mark.free()
  return held.length
}

const gapOf = (rider, { position, forward }) => {
  const dx = rider.x - position.x
  const dz = rider.z - position.z
  const long = Math.abs(dx * forward.x + dz * forward.z) - 2.1
  const wide = Math.abs(dx * forward.z - dz * forward.x) - 0.95
  const high = Math.abs(rider.y - position.y - 1.4) - 1
  return Math.max(long, wide, high)
}

const run = async (top, seed) => {
  const rig = await openRace({ seed })
  const { race, happenings, state } = rig
  rig.put(START.x, START.z, START.yaw)
  const before = spare(happenings.kit)
  assert.ok(await rig.start('brooms'))
  const { play } = happenings
  const driver = new Driver(rig, top)
  const seen = { top, seed, touched: 0, walls: [], seconds: 0, order: [], verdict: '', words: null, score: '', party: [] }
  let done = 0
  for (let n = 0; n < 9000 && happenings.phase !== 'idle'; n++) {
    const { phase } = happenings
    if (phase === 'run') driver.drive()
    else rig.input({ brake: Math.abs(state.speed) > 0.5 ? 1 : 0 })
    rig.step()
    if (race.order.length && race.mood === 'run') {
      const { position: at, forward: f } = state
      seen.party = race.order.map((i) => {
        const { x, y, z } = race.riders[i]
        if (!air.free(x, y, z, 0.1)) seen.walls.push(`party ${[x, y, z].map(Math.round)}`)
        return [(x - at.x) * f.x + (z - at.z) * f.z, (z - at.z) * f.x - (x - at.x) * f.z].map((v) => +v.toFixed(1))
      })
    }
    if (phase !== 'run') continue
    seen.seconds += DT
    assert.ok(play.done - done <= 1, 'one gate after the other')
    done = play.done
    for (const rider of race.riders) {
      if (gapOf(rider, state) < 0) seen.touched++
      if (!air.free(rider.x, rider.y, rider.z, 0.15)) seen.walls.push([rider.x, rider.y, rider.z].map(Math.round).join())
    }
    if (happenings.phase !== 'fade') continue
    seen.verdict = rig.news.at(-1).split(' ')[1]
    seen.score = play.score
    seen.words = play.words(seen.verdict)
  }
  seen.order = race.order.map((i) => race.who[i])
  assert.equal(happenings.phase, 'idle')
  assert.equal(race.out, false, 'the riders went home')
  assert.equal(play.group.visible, false)
  assert.ok(spare(happenings.kit) >= before - 1, 'the marks are given back, but for the one of a bell')
  return seen
}

test('the race: road, street and bridge leave room for four brooms and for every lantern', () => {
  assert.ok(plan, BAKE)
  assert.ok(plan.gates.length >= 14)
  for (const [i, [x, y, z, up, wide]] of plan.points.entries()) {
    const [ax, , az] = plan.points[Math.max(0, i - 1)]
    const [bx, , bz] = plan.points[Math.min(plan.points.length - 1, i + 1)]
    const long = Math.hypot(bx - ax, bz - az)
    assert.ok(!inside(air.woods, x, z))
    assert.ok(up >= 2.1 && up <= 3.6 && wide >= 1.1, `${x}, ${z}: ${up} m high, ${wide} m wide`)
    for (const side of [-wide, 0, wide]) for (const more of COLUMN) {
      const spot = [x - ((bz - az) / long) * side, y + up + more, z + ((bx - ax) / long) * side]
      assert.ok(air.free(...spot, 0.15), `a rider hits something at ${spot.map(Math.round)}, ${BAKE}`)
    }
  }
  let was = 0
  for (const [s, x, y, z, yaw, half, top] of plan.gates) {
    assert.ok(s - was >= 12 && s - was <= 42, `${was} to ${s}`)
    was = s
    for (const spot of lampsOf({ x, y, z, yaw, half, top })) assert.ok(air.free(...spot, 0.3), `a lantern in a wall at ${spot.map((v) => Math.round(v))}, ${BAKE}`)
  }
})

test('the race: a good driver wins, a slow one does not, nobody flies into a wall or through the car', { timeout: 240000 }, async () => {
  const fast = [await run(17, 1), await run(19, 22), await run(24, 333)]
  const slow = [await run(8, 4), await run(10, 55)]
  for (const one of [...fast, ...slow]) {
    const name = JSON.stringify(one)
    assert.deepEqual(one.walls.slice(0, 5), [], name)
    assert.ok(one.touched <= 20, name)
    assert.equal(one.party.length, 4, name)
    assert.ok(one.party.every(([long, wide]) => long > 2 && long < 14 && Math.abs(wide) < 6), `everybody waits in front of the car: ${name}`)
    assert.ok(one.score.endsWith(`${plan.gates.length}/${plan.gates.length}`), name)
  }
  for (const one of fast) assert.ok(one.verdict === 'won' && one.words[0].pt === 'PRIMEIRO LUGAR.', JSON.stringify(one))
  for (const one of slow) assert.ok(one.verdict === 'lost' && one.words[0].pt !== 'PRIMEIRO LUGAR.' && one.order.length === 4, JSON.stringify(one))
})

test('the race: no short cut, no start from afar, and stopping in the middle sends everybody home', { timeout: 120000 }, async () => {
  const rig = await openRace({ seed: 8 })
  const { race, happenings } = rig
  rig.put(246, -62, 0)
  assert.equal(await rig.start('brooms'), true)
  for (let n = 0; n < 2400 && happenings.phase === 'soon'; n++) (rig.input(), rig.step())
  assert.equal(happenings.phase, 'fade', 'nobody came to the line')
  for (let n = 0; n < 900 && happenings.phase !== 'idle'; n++) (rig.input(), rig.step())
  assert.equal(race.out, false)
  rig.put(START.x, START.z, START.yaw)
  assert.ok(await rig.start('brooms'))
  for (let n = 0; n < 900 && happenings.phase === 'soon'; n++) (rig.input(), rig.step())
  assert.equal(happenings.phase, 'run')
  const { play } = happenings
  const last = race.gates.at(-1)
  assert.ok(Math.hypot(play.place.x - last.x, play.place.z - last.z) < play.entry.reach)
  rig.put(last.x, last.z, last.yaw)
  assert.ok(play.done <= 1, `${play.done} gates for free`)
  assert.equal(happenings.phase, 'run')
  happenings.stop()
  let high = 0
  for (let n = 0; n < 900 && happenings.phase !== 'idle'; n++) {
    rig.input()
    rig.step()
    if (race.out) high = Math.max(high, race.riders[0].y - last.y)
  }
  assert.equal(race.out, false)
  assert.ok(high > 5, `${high}`)
})

test('the race: a frame of four racers leaves no rubbish', async () => {
  const { race, scene, crew, shelf } = await openRace({ seed: 3 })
  race.line()
  race.go()
  const frame = () => {
    race.update(DT, scene)
    shelf.begin()
    crew.begin()
    race.paint(shelf, crew, DT)
    crew.end()
    shelf.end()
  }
  const each = appetite(frame, 300, 9000)
  assert.ok(each < 9000, `${each.toFixed(0)} bytes per frame`)
})
