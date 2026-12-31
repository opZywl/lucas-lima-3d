import assert from 'node:assert/strict'
import test from 'node:test'

const { openSouth, visit } = await import('../dev/dragoes.south.mjs')

const SPOTS = [[14, 346], [-62, 338], [108, 336], [-20, 326], [60, 332], [-120, 330], [92, 336]]
const FAR = [14, 518]
const LONG = 24
const world = await openSouth({ seed: 5 })
const { realm, car, studio, ship, hunt } = world
const zoom = 720 / (2 * Math.tan((studio.camera.fov * Math.PI) / 360))
const mean = (list) => list.reduce((a, b) => a + b, 0) / (list.length || 1)

test('from the sand: his shadow first, then he himself, then the whole fight in front of the open sea', () => {
  const sun = realm.joined.engine.sky.sunDirection
  const size = []
  const open = []
  let passes = 0
  for (const [i, [x, z]] of SPOTS.entries()) {
    world.fresh((i * 41) % ship.route.length)
    world.stand(x, z, Math.atan2(x - FAR[0], z - FAR[1]))
    let lens = 1e9
    let born = null
    let shade = 1e9
    let under = 0
    let shown = 1e9
    const big = []
    const clear = []
    const { began, seconds, tales } = visit(world, { watch: ({ x: bx, y, z: bz, there, since, away, hidden, passed, fought }) => {
      if (!there) return
      born ??= hidden
      lens = Math.min(lens, away)
      const drop = (y - car.position.y) / sun.y
      const gap = Math.hypot(bx - sun.x * drop - car.position.x, bz - sun.z * drop - car.position.z)
      if (gap < shade && since < 6) {
        shade = gap
        under = since
      }
      if (world.framed(bx, y, bz)) shown = Math.min(shown, since)
      if (!fought) return
      big.push((LONG / away) * zoom)
      clear.push(realm.clear(bx, y + 2, bz) ? 1 : 0)
    } })
    const where = `${x},${z}`
    assert.ok(began !== null, `${where}: nothing in 90 s`)
    assert.ok(seconds < 40, `${where}: he stays ${seconds.toFixed(0)} s`)
    assert.ok(lens > 12, `${where}: ${lens.toFixed(1)} m from the lens`)
    assert.ok(tales.includes('bolt') && ship.heat > 0, `${where}: the ship was not hit`)
    if (tales.includes('pass')) {
      passes++
      assert.equal(born, true, `${where}: he was born in sight`)
      assert.ok(shade < 9, `${where}: his shadow passes ${shade.toFixed(1)} m from the car`)
      assert.ok(under < shown, `${where}: he is seen at ${shown.toFixed(1)} s, his shadow at ${under.toFixed(1)} s`)
    }
    size.push(mean(big))
    open.push(mean(clear))
  }
  console.log('passes', passes, 'of', SPOTS.length, '| size', size.map((v) => v.toFixed(0)).join(' '), '| clear', open.map((v) => v.toFixed(2)).join(' '))
  assert.ok(passes >= SPOTS.length - 1, 'he almost never comes over the beach')
  assert.ok(mean(size) > 120 && Math.min(...size) > 80, 'too small to be seen')
  assert.ok(mean(open) > 0.6, 'he fights before the rocks')
})

test('the ship that sails into the picture is attacked soon: its own hull is no company', () => {
  const waits = [0, 1, 2, 3, 4, 5].map((k) => {
    world.fresh((k / 6) * ship.route.length)
    world.stand(14, 346, Math.atan2(14 - FAR[0], 346 - FAR[1]))
    return visit(world, { seconds: 60 }).began ?? 60
  })
  console.log('waits', waits.map((v) => v.toFixed(0)).join(' '), 's')
  assert.ok(realm.rovers.some(({ x, z, r }) => r > 5 && Math.hypot(x - ship.x, z - ship.z) < 12), 'the harness has no hulls in the air lanes')
  assert.ok(mean(waits) < 25 && Math.max(...waits) < 45, `waits ${waits.map((v) => v.toFixed(0))}`)
})

test('whoever has the sea behind is left in peace, whoever has it beside is called after a while and sees him cross the picture', () => {
  for (const [yaw, least, most] of [[0, null, null], [Math.PI - 1.15, 26, 90], [Math.PI - 0.85, 0, 90]]) {
    world.fresh(60)
    world.stand(14, 346, yaw)
    let crossed = 0
    const { began } = visit(world, { seconds: 95, watch: ({ x, y, z, there, fought }) => (crossed += there && !fought && world.framed(x, y, z) ? 1 / 40 : 0) })
    if (least === null) assert.equal(began, null, `a fight behind his back after ${began} s`)
    else {
      assert.ok(began >= least && began <= most, `called after ${began} s`)
      assert.ok(crossed > 2.5, `on the screen for ${crossed.toFixed(1)} s only`)
    }
  }
})

test('he waits until the blue mother and her young have passed', () => {
  const mother = realm.rover(4)
  realm.family = [mother]
  world.fresh(60)
  world.stand(14, 346)
  Object.assign(mother, { x: 14, y: 30, z: 270 })
  assert.equal(visit(world, { seconds: 60 }).began, null)
  Object.assign(mother, { x: -300, y: 60, z: 100 })
  assert.ok(visit(world, { seconds: 90 }).began !== null)
})

test('in a storm there is no shadow, so he comes with a bolt', () => {
  const { events } = world
  events.emit('happening', { id: 'storm', state: 'start' })
  for (let i = 0; i < 400; i++) world.step(1 / 40)
  world.fresh(60)
  world.stand(14, 346)
  let lens = 1e9
  const { began, tales } = visit(world, { watch: ({ there, away }) => (lens = there ? Math.min(lens, away) : lens) })
  events.emit('happening', { id: 'storm', state: 'stop' })
  for (let i = 0; i < 400; i++) world.step(1 / 40)
  assert.ok(began !== null && tales.includes('bolt'))
  assert.ok(!tales.includes('pass'))
  assert.ok(lens > 12, `${lens.toFixed(1)} m from the lens`)
})

test('ten minutes on the sand: the first one soon, then long rests, and nobody but him hunts there', () => {
  world.fresh(20, 25)
  world.stand(14, 346)
  const kins = new Set()
  const starts = []
  let last = null
  visit(world, { seconds: 0 })
  const DT = 1 / 30
  for (let time = 0; time < 600; time += DT) {
    world.step(DT)
    const { now } = hunt.raids
    if (now && now !== last) starts.push(time)
    if (now) kins.add(now.kin)
    last = now
  }
  const rests = starts.slice(1).map((time, i) => (time - starts[i]) / 60)
  console.log('fights at', starts.map((time) => (time / 60).toFixed(1)).join(' '), 'min')
  assert.deepEqual([...kins], ['breu'])
  assert.ok(starts[0] < 180, `the first after ${starts[0]} s`)
  assert.ok(starts.length >= 2 && starts.length <= 3, `${starts.length} fights`)
  assert.ok(Math.min(...rests) > 3.4 && Math.max(...rests) < 7, `rests ${rests.map((v) => v.toFixed(1))}`)
})
