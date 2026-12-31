import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three/webgpu'
import '../dev/santuario.hook.mjs'

const { openWorld } = await import('../dev/dragoes.world.mjs')
const { openRig } = await import('../dev/lair.rig.ts')
const { FLOOR, TURN, inward, outward } = await import('../src/lair/plan.ts')
const { Breu } = await import('../src/wings/beasts/breu.ts')
const { route } = await import('../src/wings/beasts/breu/acts/lair.ts')
const { veil } = await import('../src/wings/beasts/breu/sight.ts')
const { closed } = await import('../src/wings/closed.ts')
const { CameraRig } = await import('../src/camera/rig.ts')
const stone = await openRig({ regions: ['natal'] })
assert.ok(await stone.ready())
const kit = await openWorld()
const { realm, car, studio, field, events, climate, sounds } = kit
climate.weights = { natal: 1 }
climate.biome = 'natal'
climate.night = 1
const DT = 1 / 48
let bumped = null
const vehicle = { ride: null, carry(ride) { this.ride = ride; return true }, body: { linvel: () => car.velocity, setLinvel: (v) => (inward(car.position.x, car.position.z)[1] < 8 && (bumped = v)), angvel: () => car.velocity, setAngvel() {} } }
const lens = []
Object.assign(car, { boost: false, wrecked: false, reverse: false })
const chase = new CameraRig(studio.camera, stone.ground)
chase.obstacle = (from, to) => stone.physics.clearance(from, to, 'camera')
const survey = (at, high, aside, dt, facing) => {
  lens.push({ x: at.x, y: at.y, z: at.z, high, aside, facing })
  chase.survey(at, high, aside, dt, facing)
}
Object.assign(realm.joined, { vehicle, rig: { kick() {}, heed: (at) => chase.heed(at), survey } })

const turn = (yaw) => {
  car.forward.set(-Math.sin(yaw), 0, -Math.cos(yaw))
  car.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), yaw)
}
const put = (u, y, v, yaw = TURN) => {
  const [x, z] = outward(u, v)
  car.position.set(x, y, z)
  turn(yaw)
}
const stand = (x, z, yaw) => {
  car.position.set(x, field.floor(x, z) + 0.6, z)
  turn(yaw)
}
const honk = () => events.emit('horn', { position: car.position })

function visit({ start, drive, seconds, wait = 60, act = null, stop = null }) {
  const breu = new Breu(realm)
  const tales = []
  const log = { breu, tales, gap: 1e9, sunk: 1e9, pace: 0, touch: 0, landed: null, homes: 0, frames: 0, lens }
  const off = events.on('dragon', ({ kin, act: told }) => kin === 'breu' && tales.push(told))
  lens.length = sounds.length = 0
  bumped = null
  breu.fresh = false
  breu.wait = wait
  vehicle.ride = null
  if (!act && wait > 20) {
    stand(96, -222, 0)
    for (let t = 0; t < 9.5; t += DT) breu.update(DT)
  }
  start()
  car.velocity.set(0, 0, 0)
  chase.snap(car)
  studio.camera.updateMatrixWorld()
  for (let i = 0; act && i < 30 && breu.act === 'away'; i++) {
    studio.stage.sight.aim(studio.camera)
    realm.update(DT, 0)
    breu.update(DT)
    breu.perform(act)
  }
  let old = null
  for (let time = 0; time < seconds; time += DT) {
    const before = car.position.clone()
    if (vehicle.ride) {
      const going = vehicle.ride.carry(DT, car.position, car.quaternion)
      car.forward.set(0, 0, -1).applyQuaternion(car.quaternion)
      if (!going) {
        vehicle.ride = null
        log.landed = [...inward(car.position.x, car.position.z), car.position.y]
        log.up = 1 - 2 * (car.quaternion.x ** 2 + car.quaternion.z ** 2)
      }
    } else if (!log.landed) drive?.(time, breu)
    car.velocity.copy(car.position).sub(before).divideScalar(DT)
    car.speed = car.velocity.length()
    stone.physics.focus.x = car.position.x
    stone.physics.focus.y = car.position.y
    stone.physics.focus.z = car.position.z
    if (log.frames % 24 === 0) stone.physics.update(DT)
    realm.update(DT, time)
    breu.update(DT)
    chase.update({ dt: DT, time }, car)
    studio.camera.updateMatrixWorld()
    studio.stage.sight.aim(studio.camera)
    studio.stage.begin()
    breu.show()
    studio.stage.end()
    const { spot, yaw } = breu.flyer
    assert.ok(Number.isFinite(spot[0] + spot[1] + spot[2] + yaw), breu.act)
    log.frames++
    log.homes += breu.home ? 1 : 0
    if (breu.about && !breu.bolting) {
      if (old) log.pace = Math.max(log.pace, Math.hypot(spot[0] - old[0], spot[1] - old[1], spot[2] - old[2]) / DT)
      log.gap = Math.min(log.gap, breu.me.gap)
      if (breu.body.standing > 0.9) log.sunk = Math.min(log.sunk, spot[1] - FLOOR)
      else if (field.shuts(...spot)) log.touch += DT
      old = [...spot]
    } else old = null
    if (stop?.(breu, log)) break
  }
  off()
  breu.dispose()
  return log
}

const inside = (speed, until) => (time) => {
  const [u, v] = inward(car.position.x, car.position.z)
  if (v > until && !bumped) put(u * 0.99, FLOOR + 0.6, v - speed * DT)
}

test('asleep on his bed he opens one eye for a car that comes in, and stays where he is', () => {
  let shut = 1
  let open = 1
  let one = 0
  const log = visit({
    start: () => put(3, FLOOR + 0.6, 50),
    drive: (time, breu) => {
      inside(9, 13)(time)
      const { lids } = breu.body.wish
      const [, v] = inward(car.position.x, car.position.z)
      if (v > 36 && time > 0.5) shut = Math.min(shut, lids)
      if (time > 9) {
        open = Math.min(open, lids)
        one = Math.max(one, Math.abs(breu.body.face.wink[0] - breu.body.face.wink[1]))
      }
    },
    seconds: 14
  })
  assert.ok(shut > 0.9, 'he is awake before anybody comes in')
  assert.ok(open < 0.4, `the eye opens only to ${(1 - open).toFixed(2)}`)
  assert.ok(one > 0.8, 'both eyes are open')
  assert.ok(log.tales.includes('nest'))
  assert.ok(!log.tales.includes('wake'))
  assert.equal(log.homes, log.frames, 'the eyes of the skull go out while he sleeps')
  assert.ok(sounds.some(([name]) => name === 'purr'), 'he does not growl')
})

const face = ({ me }) => {
  const [x, y, z] = [0, 1, 2].map((i) => (me.skull[i] + me.nose[i]) / 2)
  const seen = new Vector3(x, y, z).project(studio.camera)
  return { x: seen.x, y: seen.y, hid: veil(studio.camera.position, car.position, Math.atan2(-car.forward.x, -car.forward.z), x, y, z, 0.7, 'natal') }
}

test('whoever comes in sees his face over the car, asleep and when he wakes up', () => {
  for (const u of [-7, -2, 0, 3, 7]) {
    let slept = null
    let woke = null
    visit({
      start: () => put(u, FLOOR + 0.6, 34),
      drive: (time) => (inside(9, 13)(time), time > 8 && time < 8 + DT * 1.5 && honk()),
      seconds: 14,
      stop: (breu, { tales }) => {
        if (breu.act === 'nest') slept = face(breu)
        if (breu.act === 'wrath' && !vehicle.ride) woke = face(breu)
        return !!vehicle.ride || tales.includes('wake')
      }
    })
    for (const [name, at] of [['asleep', slept], ['awake', woke]]) {
      assert.ok(at, `${u}: never ${name}`)
      assert.ok(Math.abs(at.x) < 0.85 && Math.abs(at.y) < 0.9, `${u}: ${name} at ${at.x.toFixed(2)}, ${at.y.toFixed(2)} of the picture`)
      assert.ok(at.hid < 0, `${u}: the car covers ${at.hid.toFixed(2)} m of him, ${name}`)
    }
  }
  const outside = visit({ start: () => put(3, FLOOR + 0.6, 50), seconds: 4 })
  assert.equal(outside.lens.length, 0, 'on the ledge the picture is the usual one')
})

for (const [why, drive, limit] of [
  ['a honk', (time) => (inside(9, 13)(time), time > 6 && time < 6 + DT * 1.5 && honk()), 2.2],
  ['a bump', inside(12, -2), 1.4]
]) {
  test(`${why} wakes him: he rises, roars, blows the car out over the ledge and flies after it`, () => {
    let up = 0
    let called = 0
    let left = 0
    let low = 1e9
    const log = visit({
      start: () => put(3, FLOOR + 0.6, 46),
      drive,
      seconds: 26,
      stop: (breu, { tales }) => {
        up ||= breu.act === 'wrath' ? breu.me.age : 0
        called ||= tales.includes('roar') ? breu.me.age : 0
        left ||= vehicle.ride ? breu.me.age : 0
        if (vehicle.ride) low = Math.min(low, car.position.y - field.floor(car.position.x, car.position.z))
        return tales.includes('gone')
      }
    })
    assert.ok(called - up > 0.4 && left - up < limit, `roar after ${(called - up).toFixed(2)} s, flight after ${(left - up).toFixed(2)} s`)
    assert.ok(log.tales.indexOf('roar') < log.tales.indexOf('wake'))
    assert.ok(log.landed && log.landed[0] < -38 && log.landed[1] > 55, `landed at ${log.landed}`)
    assert.ok(log.up > 0.99, 'it lands on its roof')
    assert.ok(low > 0.3, `the car went ${(-low).toFixed(1)} m under the snow`)
    const [ix, iz] = outward(0, 14)
    assert.ok((ix - car.position.x) * car.forward.x + (iz - car.position.z) * car.forward.z > 40, 'it does not look back at the skull')
    assert.ok(log.gap > 7, `he touched the car: ${log.gap.toFixed(1)} m`)
    assert.ok(log.gap < 22, 'he never flew over it')
    assert.ok(log.pace < 60 && log.touch < 0.3, `${log.pace.toFixed(0)} m/s, ${log.touch.toFixed(2)} s in the rock`)
    assert.ok(log.sunk > 1.2, 'he sinks into the floor')
    assert.ok(log.tales.includes('pass') && log.tales.includes('gone'))
    assert.equal(!!bumped, why === 'a bump', 'the car drives through him')
    assert.ok(log.lens.some(({ facing }) => facing) && log.lens.some(({ high, facing }) => high < 0 && !facing))
  })
}

test('a guest in the empty lair meets the master when he comes home', () => {
  for (const [v, first] of [[44, 'breath'], [2, 'landing']]) {
    const log = visit({ wait: 3, start: () => put(4, FLOOR + 0.6, v, TURN + Math.PI), seconds: 34, stop: (_, { tales }) => tales.includes('gone') })
    assert.ok(log.tales.includes(first), `${v}: ${log.tales}`)
    assert.ok(log.gap > 8, `${v}: ${log.gap.toFixed(1)} m from the car`)
    assert.equal(log.tales.includes('wake'), v === 2)
  }
})

test('from the roads around he is seen to leave the ledge and to come back to it', () => {
  const leap = visit({ act: 'launch', start: () => stand(80, -323, -1.74), seconds: 22 })
  assert.ok(leap.tales.includes('launch') && leap.tales.includes('gone'), String(leap.tales))
  assert.ok(leap.breu.me.seen > 2 || leap.tales.length > 2)
  const side = visit({ act: 'landing', start: () => stand(336, -162, 0.61), seconds: 6 })
  assert.ok(!side.tales.includes('landing'), 'he shows himself to somebody who only sees the back of the mountain')
  const back = visit({ act: 'landing', start: () => stand(80, -323, -1.74), seconds: 30, stop: (breu) => breu.act === 'away' })
  assert.ok(back.tales.includes('landing'), String(back.tales))
  assert.ok(back.homes > 48, 'he does not go in')
  for (const log of [leap, back]) assert.ok(log.touch < 0.3 && log.sunk > 1.2 && log.pace < 60, `${log.touch} ${log.sunk} ${log.pace}`)
})

const gate = [[130, -311], [116, -317], [101, -320.6], [92, -321.8], [84, -322.2], [76, -323.4]].map(([x, z]) => () => stand(x, z, Math.atan2(x - 231, z + 301)))

const ledge = (act, start, reduced = false) => {
  const eye = new Vector3()
  const end = new Vector3()
  const free = (x, y, z) => {
    eye.copy(studio.camera.position)
    const long = eye.distanceTo(end.set(x, y, z))
    return stone.physics.clearance(eye, end, 'camera') * long > long - 1.2
  }
  const sky = (x, y, z) => {
    eye.copy(studio.camera.position)
    end.set(x, y, z).sub(eye).setLength(420).add(eye)
    return stone.physics.clearance(eye, end, 'camera') > 0.999
  }
  const all = { deep: 1e9, chest: 0, wings: 0, sky: 0, frames: 0, far: [], early: 0 }
  let spied = false
  let time = 0
  realm.joined.ui = { settings: { reduced } }
  const log = visit({
    act,
    start,
    seconds: act === 'launch' ? 9 : 14,
    drive: (now, breu) => {
      time = now
      const { me, body, flyer } = breu
      const { spot, yaw } = flyer
      if (!spied) {
        const own = me.volt.bolt
        me.volt.bolt = function (from, to, ...rest) {
          const [a, b] = [[0, 0, 0], [0, 0, 0]]
          from(a)
          to(b)
          if (Math.hypot(a[0] - spot[0], a[2] - spot[2]) > 90) all.far.push({ time, a, b })
          return own.call(this, from, to, ...rest)
        }
        spied = true
      }
      if (breu.act !== act || body.standing < 0.9 || body.wish.jaw < 0.35) return
      const [, v] = inward(spot[0], spot[2])
      const s = Math.sin(yaw)
      const c = Math.cos(yaw)
      all.frames++
      all.deep = Math.min(all.deep, v)
      all.chest += free(spot[0], spot[1] + 1.6, spot[2]) ? 1 : 0
      all.sky += sky(...me.skull) ? 1 / 3 : 0
      for (const side of [-9, 9]) {
        const tip = [spot[0] + c * side, spot[1] + 6, spot[2] - s * side]
        all.wings += free(...tip) ? 0.5 : 0
        all.sky += sky(...tip) ? 1 / 3 : 0
      }
    }
  })
  realm.joined.ui = undefined
  return { ...all, tales: log.tales }
}

test('leaving and coming home he roars on the lip itself, whole in sight of the gate road and dark against the open sky', () => {
  for (const act of ['launch', 'landing']) {
    const seen = gate.map((start) => ledge(act, start)).filter(({ frames }) => frames > 0)
    const mean = (key) => seen.reduce((sum, one) => sum + one[key] / one.frames, 0) / seen.length
    assert.ok(seen.length >= 4, `${act}: only ${seen.length} places`)
    for (const { deep } of seen) assert.ok(deep >= 49, `${act}: he stops at ${deep.toFixed(0)}`)
    assert.ok(mean('chest') > 0.85 && mean('wings') > 0.85, `${act}: chest ${mean('chest').toFixed(2)}, wings ${mean('wings').toFixed(2)}`)
    assert.ok(mean('sky') > (act === 'launch' ? 0.6 : 0.3), `${act}: open sky behind ${(100 * mean('sky')).toFixed(0)}% of him`)
  }
})

test('while he stands there the sky lights up far behind him, in the open, and never for whoever asked for less motion', () => {
  for (const act of ['launch', 'landing']) {
    let lit = 0
    for (const start of gate.slice(0, 5)) {
      const { frames, far } = ledge(act, start)
      if (!frames) continue
      lit += far.length ? 1 : 0
      assert.ok(far.length <= 3, `${act}: ${far.length} bolts`)
      for (const { a, b } of far) {
        const { x, y, z } = studio.camera.position
        const mid = [0, 1, 2].map((i) => (a[i] + b[i]) / 2)
        assert.ok(field.open(x, y, z, ...mid, 6), `${act}: a bolt behind something`)
        assert.ok(!closed(mid[0], mid[2]), `${act}: a bolt over the closed sky`)
      }
    }
    assert.ok(lit >= 4, `${act}: only ${lit} times`)
    const { far, frames } = ledge(act, gate[4], true)
    assert.ok(frames > 0)
    assert.equal(far.length, 0, `${act}: bolts with reduced motion`)
  }
})

test('from every corner of the cave the way out is free of stone, and the car lands whole on its wheels', () => {
  const { physics, state, ground } = stone
  const [bx, bz] = outward(0.45, -4.4)
  const me = { car: state, spot: [bx, FLOOR + 3, bz], earth: () => 0, crowded: () => false, stamp() {}, realm: { calm: false, ctx: { ground }, joined: { physics, life: null } } }
  let far = 0
  const starts = [[0, 8, 0], [-5, 12, 0.4], [6, 6, -0.6], [0, 22, 0], [8, 18, Math.PI], [-9, -6, 0.5], [9, -10, 2], [12, -3, 1], [-8, 26, 0], [4, 44, 0], [-6, 50, 0], [9, 40, 2]]
  for (const [u, v, turned] of starts) {
    stone.put(u, FLOOR + 0.6, v, turned)
    for (let i = 0; i < 20; i++) stone.step()
    const toss = route(me)
    far += toss.far ? 1 : 0
    stone.vehicle.carry(toss)
    let hits = 0
    let time = 0
    while (stone.vehicle.ride && time < 9) {
      stone.step()
      time += 1 / 60
      const { x, y, z } = state.position
      if (time > 0.35 && physics.occupied({ x, y: y + 1.6, z }, { x: 0, y: 0, z: 0, w: 1 }, { x: 1.05, y: 1.5, z: 2.1 })) hits++
    }
    for (let i = 0; i < 150; i++) stone.step()
    const { x, z } = state.quaternion
    const from = `from ${u},${v}`
    assert.ok(time < 6, `${from}: ${time.toFixed(1)} s in the air`)
    assert.ok(hits < 3, `${from}: ${hits} frames inside something`)
    assert.ok(1 - 2 * (x * x + z * z) > 0.95, `${from}: it lies on its side`)
    assert.ok(state.speed < 0.5 && !state.wrecked, `${from}: ${state.speed.toFixed(1)} m/s`)
  }
  assert.ok(far >= starts.length - 2, `only ${far} of ${starts.length} reach the snow below`)
})
