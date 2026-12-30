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

test('a bell always starts something: an event with no room hands over to another one', async () => {
  const stage = await openStage({ biome: 'serra', seed: 4 })
  const { happenings } = stage
  stage.put(-399, -82, 0)
  assert.equal(await stage.start('party'), false, 'no room for a party on this slope')
  assert.equal(happenings.phase, 'idle')
  const { director } = happenings
  const pick = director.pick.bind(director)
  const asked = []
  director.pick = (biome, allows = () => true) => {
    const id = asked.length ? pick(biome, allows) : 'party'
    asked.push(id)
    return id
  }
  assert.ok(happenings.ring('serra'))
  for (let i = 0; i < 4000 && happenings.phase !== 'soon'; i++) await new Promise((done) => setTimeout(done, 2))
  assert.equal(happenings.phase, 'soon')
  assert.equal(asked[0], 'party')
  assert.notEqual(happenings.play.entry.id, 'party')
  assert.ok(!director.recent.includes('party'), 'what never opened is not remembered')
})

test('the treasure: two chests are dug up, the third one runs away and is caught', async () => {
  const stage = await openStage({ biome: 'praia', seed: 6 })
  const { happenings } = stage
  stage.put(20, 306, Math.PI)
  assert.ok(await stage.start('treasure'))
  const me = new Player(stage)
  me.pace = 10
  let ran = 0
  for (let i = 0; i < 9000 && happenings.phase !== 'idle'; i++) {
    const { play, phase } = happenings
    me.drive(phase === 'run' ? me.nearest(play.peek()) : null)
    stage.step()
    if (phase === 'run' && play.place) ran += 1 / 60
  }
  assert.ok(stage.news.some((line) => line.endsWith('won treasure')), stage.news.join(' | '))
  assert.ok(ran > 0.5, 'the last chest ran')
  assert.equal(happenings.play, null)
})

test('the treasure: a clock that ends while the second chest opens is no victory', async () => {
  const stage = await openStage({ biome: 'praia', seed: 6 })
  const { happenings } = stage
  stage.put(20, 306, Math.PI)
  assert.ok(await stage.start('treasure'))
  happenings.play.seconds = 20.5
  const me = new Player(stage)
  me.pace = 10
  for (let i = 0; i < 9000 && happenings.phase !== 'idle'; i++) {
    const { play, phase } = happenings
    me.drive(phase === 'run' ? me.nearest(play.peek()) : null)
    stage.step()
  }
  assert.ok(stage.news.some((line) => line.endsWith('lost treasure')), stage.news.join(' | '))
})

test('nothing new starts while the car is carried, beside the skull peak or in the middle of a scene, and at sea only what belongs there', async () => {
  const stage = await openStage({ biome: 'praia', seed: 9, extra: withHunt })
  const { happenings, state, vehicle, world } = stage
  const { director } = happenings
  let view = null
  director.tick = (dt, seen) => ((view = seen), null)
  const look = (steps = 1) => {
    for (let i = 0; i < steps; i++) (stage.input(), stage.step())
    return view
  }
  stage.put(20, 306, Math.PI)
  assert.equal(look().free, true)
  for (const id of ['party', 'meteors', 'hunt']) assert.equal(view.allows(id), true, id)

  world.engine.ctx.events.emit('hush', { seconds: 3 })
  assert.equal(look().free, false)
  assert.equal(look(200).free, true)

  const carried = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(vehicle), 'ride')
  let ride = null
  Object.defineProperty(vehicle, 'ride', { configurable: true, get: () => ride })
  assert.ok(carried)
  ride = {}
  assert.equal(look().free, false)
  ride = null

  stage.put(210, -250, 0)
  assert.equal(look().free, false, 'the peak belongs to the black dragon')

  stage.put(20, 430, 0, { afloat: true })
  look(60)
  assert.equal(state.afloat, true)
  assert.equal(view.allows('hunt'), true)
  for (const id of ['party', 'meteors', 'fireworks', 'balloons']) assert.equal(view.allows(id), false, id)
  director.open('hunt')
  director.close()
  assert.equal(view.allows('hunt'), false, 'never twice in a row out there')

  stage.put(20, 306, Math.PI)
  assert.ok(await stage.start('meteors'))
  look(30)
  ride = {}
  look(60)
  assert.equal(happenings.phase, 'soon', 'a short lift is no reason to end')
  look(80)
  assert.ok(['fade', 'idle'].includes(happenings.phase), happenings.phase)

  ride = null
  stage.put(20, 306, Math.PI)
  assert.ok(await stage.start('meteors'))
  stage.put(20, 430, 0, { afloat: true })
  look(240)
  assert.ok(['soon', 'run'].includes(happenings.phase), 'crossing some water is fine')
  look(200)
  assert.ok(['fade', 'idle'].includes(happenings.phase), 'whoever sails away has left the stars behind')
})

test('balloons in the plaza: the way from one to the next is open, never through the market stalls', async () => {
  const stage = await openStage({ biome: 'lucas', seed: 5 })
  const { happenings } = stage
  const { kit } = happenings
  const shut = []
  let hops = 0
  for (const [x, z] of [[35, 6], [62, 28], [79, -2], [40, 40], [4, 28], [3, -20], [30, -45], [-50, 34], [-39, -38], [17, -71]])
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      stage.put(x, z, yaw)
      assert.ok(await stage.start('balloons'), `no balloons at ${x}, ${z}`)
      const seats = happenings.play.peek()
      assert.ok(seats.length >= 20, `${seats.length} balloons at ${x}, ${z}`)
      seats.slice(1).forEach((to, i) => {
        const from = seats[i]
        const long = Math.hypot(to.x - from.x, to.z - from.z)
        hops++
        if (long > 16 || !kit.lane(from, to.x, to.y + 0.9, to.z, 0.9)) shut.push(`${from.x.toFixed(0)},${from.z.toFixed(0)} to ${to.x.toFixed(0)},${to.z.toFixed(0)}`)
      })
    }
  happenings.stop()
  assert.ok(shut.length <= 3, `${shut.length} of ${hops}: ${[...new Set(shut)].slice(0, 12).join(' | ')}`)
})
