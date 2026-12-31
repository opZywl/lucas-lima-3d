import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

const { DT, TRACKS, kit, play, sanctuary } = await import('../dev/dragoes.breu.acts.mjs')
const { follow } = await import('../dev/dragoes.world.mjs')
const { Eye } = await import('../dev/dragoes.breu.eye.mjs')
const { Breu } = await import('../src/wings/beasts/breu.ts')
const { IDEAS } = await import('../src/wings/beasts/breu/plan.ts')
const { M } = await import('../src/wings/beasts/breu/self.ts')
const { overhead, wash } = await import('../src/wings/beasts/breu/acts/sky.ts')
const { realm, car, studio, field, events, climate, sounds } = kit
const SPOTS = [0.08, 0.2, 0.3, 0.46, 0.5, 0.6, 0.7, 0.8, 0.88]
const FINE = Array.from({ length: 36 }, (_, i) => (i + 0.5) / 36)

const tryout = (name, tracks, options = {}, enough = 3, wanted = () => true, spots = SPOTS) => {
  const found = []
  for (const track of tracks) for (const from of spots) {
    if (found.length >= enough) return found
    const breu = new Breu(realm)
    const stats = play(breu, name, track, { from, ...options })
    if (stats.began && wanted(stats)) found.push(stats)
    breu.dispose()
  }
  return found
}

const stand = (x, z, yaw, pace = 0) => {
  car.afloat = false
  car.airborne = false
  car.position.set(x, field.floor(x, z) + 0.6, z)
  car.forward.set(-Math.sin(yaw), 0, -Math.cos(yaw))
  car.velocity.set(-Math.sin(yaw) * pace, 0, -Math.cos(yaw) * pace)
  car.speed = pace
  follow(studio.camera, car, 0)
  studio.stage.sight.aim(studio.camera)
}

const ROADS = Object.keys(TRACKS).filter((name) => !TRACKS[name].afloat)
const SEAS = Object.keys(TRACKS).filter((name) => TRACKS[name].afloat)

test('every act of his can be seen somewhere, and none of them breaks', () => {
  car.lights = false
  const missing = []
  for (const { name } of IDEAS) {
    if (['home', 'launch', 'landing', 'snatch'].includes(name)) continue
    realm.storm = name === 'storm' ? 1 : 0
    const found = tryout(name, [...ROADS, ...SEAS], {}, 3, undefined, ['loom', 'peak'].includes(name) ? FINE : SPOTS)
    if (!found.length) missing.push(name)
    for (const one of found) {
      assert.ok(one.pace < 78, `${name}: ${one.pace.toFixed(0)} m/s at ${one.where}`)
      assert.ok(one.turn < 5.4, `${name}: turned at ${one.turn.toFixed(1)} rad/s`)
      assert.equal(one.solid, 0, `${name}: opened inside something`)
      assert.ok(one.touch < 0.3, `${name}: ${one.touch.toFixed(2)} s inside something, ${one.touched}`)
      assert.ok(one.near > 3 + 6 * M, `${name}: ${one.near.toFixed(1)} m from the car`)
    }
  }
  realm.storm = 0
  assert.deepEqual(missing, [])
})

test('the first meeting: he rises behind the letters, roars, passes over the car and is gone', () => {
  climate.weights = { lucas: 1 }
  climate.biome = 'lucas'
  climate.night = 0.4
  const { blast, engine, people } = realm.joined
  const shaken = []
  const frights = []
  const sky = { spells: [] }
  realm.joined.blast = { letters: { down: 0, tremble: (seconds) => shaken.push(seconds) } }
  realm.joined.engine = { sky }
  realm.joined.people = { bodies: () => [{ x: 4, y: 14, z: 48 }], mind: { news: { hail() {}, boom: ({ x, z }, radius) => frights.push(Math.hypot(x - 4, z - 48) / radius) } }, applaud() {} }
  const hushes = []
  let dark = 0
  let windy = 0
  const tales = []
  const offs = [events.on('hush', ({ seconds }) => hushes.push(seconds)), events.on('dragon', ({ kin, act }) => kin === 'breu' && tales.push(act))]
  stand(0.2, 61, 0)
  const breu = new Breu(realm)
  let time = 100
  let long = 0
  let above = 0
  let near = 1e9
  for (; time < 125; time += DT) {
    follow(studio.camera, car, DT)
    studio.stage.sight.aim(studio.camera)
    realm.update(DT, time)
    breu.update(DT)
    dark = Math.max(dark, sky.spells[0]?.weight ?? 0)
    windy = Math.max(windy, climate.squall ?? 0)
    if (breu.act === 'away') {
      if (long > 0 && time > 100 + long + 6) break
      continue
    }
    long += DT
    const [x, y, z] = breu.flyer.spot
    if (breu.bolting || !breu.about) continue
    near = Math.min(near, Math.hypot(x - car.position.x, y - car.position.y, z - car.position.z))
    if (breu.body.standing > 0.8 && z < 36.6 && Math.abs(x) < 9 && y > 17.28) above += DT
  }
  for (const off of offs) off?.()
  const after = [sky.spells[0].weight, climate.squall]
  breu.dispose()
  Object.assign(realm.joined, { blast, engine, people })
  assert.ok(tales.includes('debut') && tales.includes('roar') && tales.at(-1) === 'gone', tales.join())
  assert.ok(long > 5 && long < 10, `${long.toFixed(1)} s`)
  assert.ok(above > 2.4, `only ${above.toFixed(1)} s above the letters`)
  assert.ok(near > 3 + 8 * M, `${near.toFixed(1)} m from the car`)
  assert.ok(hushes[0] >= 8 && hushes.at(-1) <= 1, `the cards waited ${hushes.join()} s`)
  assert.ok(shaken.length === 1 && shaken[0] > 1, 'the letters tremble with his roar')
  assert.ok(frights.some((far) => far < 3.2) && frights.every((far) => far > 1.15), `people run, and nobody is thrown: ${frights.map((far) => far.toFixed(1))}`)
  assert.ok(dark > 0.6 && windy > 1, `lamps ${dark.toFixed(2)}, wind ${windy.toFixed(1)}`)
  assert.deepEqual(after, [0, 0], 'lamps and wind come back')
  assert.equal(sky.spells.length, 0)
})

test('however steeply he comes down on the car, he passes well above it', () => {
  let passes = 0
  for (const far of [12, 20, 30, 45, 58, 80])
    for (const high of [20, 30, 40, 55])
      for (let from = 0; from < 6; from += 1.05) {
        stand(20, -326, from + 0.4, 9)
        const breu = new Breu(realm)
        const { me, body, flyer } = breu
        breu.update(DT)
        const [s, c] = [Math.sin(from), Math.cos(from)]
        me.begin(20 + s * far, car.position.y + high, c * far - 326, from, 0, 0, -9)
        flyer.velocity[0] = -s * 26
        flyer.velocity[2] = -c * 26
        body.fade = 0
        const pass = overhead(me)
        let [near, lens] = [1e9, 1e9]
        for (let time = 0; time < 9 && !pass.next().done && body.fade < 0.9; time += DT) {
          car.position.addScaledVector(car.velocity, DT)
          follow(studio.camera, car, DT)
          realm.update(DT, 10 + time)
          me.dt = DT
          near = Math.min(near, Math.hypot(flyer.spot[0] - car.position.x, flyer.spot[1] - car.position.y, flyer.spot[2] - car.position.z))
          lens = Math.min(lens, Math.hypot(flyer.spot[0] - studio.camera.position.x, flyer.spot[1] - studio.camera.position.y, flyer.spot[2] - studio.camera.position.z))
        }
        breu.dispose()
        passes += near < 60 ? 1 : 0
        assert.ok(near > 13 && lens > 10, `from ${far} m away and ${high} m up: ${near.toFixed(1)} m from the car, ${lens.toFixed(1)} m from the lens`)
      }
  assert.ok(passes > 130, `only ${passes} passes`)
})

test('the car never hides his face', () => {
  for (const [name, still, enough] of [['block', false, 8], ['block', true, 10], ['loom', false, 5], ['loom', true, 6], ['peak', false, 5], ['peak', true, 8]]) {
    let [stood, masked, faced, high, count] = [0, 0, 0, 0, 0]
    for (const from of FINE)
      for (const track of ROADS) {
        if (count >= enough) break
        const breu = new Breu(realm)
        const eye = new Eye()
        let own = 0
        let landed = 0
        play(breu, name, track, {
          from,
          still,
          watch: (_, { me, body, bolting }) => {
            if (body.standing < 0.8) landed = me.clock
            if (bolting || me.clock < landed + 1 || body.fade > 0.1) return
            eye.judge(realm, car, field, me.spot, true, DT)
            own += DT
            if (eye.masked) masked += DT
            if (eye.face) faced += DT
            high += eye.tall * DT
          }
        })
        breu.dispose()
        stood += own
        if (own > 0) count++
      }
    const note = `${name} ${still ? 'before a car that stands' : 'before a car that drives'}, ${count} times:`
    assert.ok(count >= 3, `${note} too seldom`)
    assert.ok(masked < 0.12 * stood, `${note} hidden by the car ${((100 * masked) / stood).toFixed(0)}% of ${stood.toFixed(0)} s`)
    assert.ok(faced > 0.8 * stood, `${note} face to be seen ${((100 * faced) / stood).toFixed(0)}%`)
    assert.ok(high < 0.98 * stood, `${note} head at ${(high / stood).toFixed(2)} of the picture`)
  }
})

test('at home he keeps guard, circles, crowns himself and warns every boat', () => {
  realm.joined.sanctuary = sanctuary
  for (const name of ['guard', 'rounds', 'crowning', 'warn']) {
    const [one] = tryout(`home:${name}`, ['chegada'], { seconds: 60 }, 1, ({ acts }) => acts.has(name))
    assert.ok(one, `${name} never began`)
    assert.ok(one.pace < 78, `${name}: ${one.pace.toFixed(0)} m/s at ${one.where}`)
    assert.equal(one.solid, 0, `${name}: opened inside something`)
  }
  realm.joined.sanctuary = undefined
})

test('a boat before the crown sees him low over the water, not above its picture', () => {
  realm.joined.sanctuary = sanctuary
  for (const [name, least] of [['rounds', 3], ['warn', 1.6]]) {
    let best = 0
    for (const from of [0.4, 0.5, 0.56, 0.62, 0.68, 0.74]) {
      let seen = 0
      let high = 0
      const watch = (_, { act, body, bolting, flyer }) => {
        if (act !== name || bolting || body.standing > 0.2) return
        const { position } = studio.camera
        const [x, y, z] = flyer.spot
        const far = Math.hypot(x - position.x, z - position.z)
        if (far > 80 + 100 * M) return
        if (Math.atan2(y - position.y, far) < 0.3) seen += DT
        else high += DT
      }
      const breu = new Breu(realm)
      const { began } = play(breu, `home:${name}`, 'chegada', { from, seconds: 45, watch })
      breu.dispose()
      if (began && seen > high) best = Math.max(best, seen)
    }
    assert.ok(best > least, `${name}: only ${best.toFixed(1)} s in the picture`)
  }
  realm.joined.sanctuary = undefined
})

test('whoever drives straight at him finds only soot', () => {
  let met = 0
  for (const name of ['block', 'loom', 'peak']) for (const track of ROADS) for (const from of SPOTS) {
    const breu = new Breu(realm)
    let near = 1e9
    const chase = (_, own) => {
      if (!own.about || own.bolting || own.body.standing < 0.5) return
      const dx = own.x - car.position.x
      const dz = own.z - car.position.z
      const far = Math.hypot(dx, dz) || 1
      car.velocity.set((dx / far) * 21, 0, (dz / far) * 21)
      car.position.x += car.velocity.x * DT
      car.position.z += car.velocity.z * DT
      near = Math.min(near, far)
    }
    const { points, speed } = TRACKS[track]
    const stats = play(breu, name, track, { from, seconds: 14, still: true, watch: chase })
    if (stats.began && near < 1e8) {
      met++
      assert.ok(near > 2.2 + 3.8 * M, `${name} on ${track}: ${near.toFixed(1)} m, ${points.length} ${speed}`)
    }
    breu.dispose()
  }
  assert.ok(met > 8, `only ${met} tries`)
})

test('he goes with one bolt and comes with the next, and nobody can catch him meanwhile', () => {
  let folds = 0
  let steps = 0
  let old = null
  let longest = 0
  let since = 0
  const watch = (_, own) => {
    const { spot } = own.flyer
    if (own.bolting) {
      since += DT
      assert.equal(own.free, false, 'caught while bolting')
      if (old) {
        const pace = Math.hypot(spot[0] - old[0], spot[1] - old[1], spot[2] - old[2]) / DT
        assert.ok(pace < 90 || own.body.fade >= 1, `he slid at ${pace.toFixed(0)} m/s while he could be seen`)
        steps++
      }
    } else {
      if (since) folds++
      longest = Math.max(longest, since)
      since = 0
    }
    old = [...spot]
  }
  for (const track of ROADS) for (const from of FINE) {
    if (folds) break
    const breu = new Breu(realm)
    old = null
    since = 0
    play(breu, 'loom', track, { from, watch })
    breu.dispose()
  }
  assert.ok(folds >= 1 && steps > 20, `${folds} bolts, ${steps} steps`)
  assert.ok(longest > 0.5 && longest < 1.5, `a bolt took ${longest.toFixed(2)} s`)
})

test('a honk is answered with a roar', () => {
  let answers = 0
  const off = events.on('dragon', ({ kin, act }) => kin === 'breu' && act === 'answer' && answers++)
  let tries = 0
  for (const track of ROADS) for (const from of SPOTS) {
    if (answers) break
    const breu = new Breu(realm)
    let honked = false
    const stats = play(breu, 'block', track, { from, still: true, seconds: 12, watch: (_, own) => {
      if (honked || own.bolting || own.body.standing < 0.9) return
      honked = true
      events.emit('horn', { position: car.position })
    } })
    if (stats.began) tries++
    breu.dispose()
  }
  off?.()
  assert.ok(answers > 0, `no answer in ${tries} tries`)
})

test('his landing shakes the car, and never throws it', () => {
  const breu = new Breu(realm)
  const { me } = breu
  const { joined } = realm
  const { rig, vehicle } = joined
  const lifts = []
  const kicks = []
  joined.rig = { ...rig, kick: (force) => kicks.push(force) }
  joined.vehicle = { ride: null, body: { linvel: () => ({ x: 0, y: 0, z: 0 }), setLinvel: ({ y }) => lifts.push(y) } }
  stand(150, 5, 0)
  me.tick(DT)
  for (const far of [14 + 10 * M, 30 + 60 * M]) me.stamp(150 + far, field.floor(150 + far, 5), 5)
  joined.rig = rig
  joined.vehicle = vehicle
  breu.dispose()
  assert.equal(kicks.length, 1)
  assert.equal(lifts.length, 1)
  assert.ok(kicks[0] < 1 && lifts[0] > 0 && lifts[0] < 3.3, `kick ${kicks[0]}, lift ${lifts[0]}`)
})

test('his bolt rocks the car and leaves it charged, and that is all', () => {
  const breu = new Breu(realm)
  const { me } = breu
  let given = 0
  let blasts = 0
  let kicks = 0
  const { joined } = realm
  const { physics, rig } = joined
  joined.vehicle = { charge: (seconds) => (given = seconds) }
  joined.physics = { dynamics: { blast: () => blasts++, bodies: [] } }
  joined.rig = { ...rig, kick: () => kicks++ }
  car.position.set(150, field.floor(150, 5) + 0.6, 5)
  me.impact(154, field.floor(154, 5), 5, { power: 4 })
  assert.ok(given >= 3, 'the boost was not filled')
  assert.equal(blasts, 1)
  assert.equal(kicks, 1)
  assert.ok(me.charged > 0)
  for (let i = 0; i < 60 * 8; i++) me.tick(DT)
  assert.equal(me.charged, 0, 'the charge never ends')
  joined.vehicle = undefined
  joined.physics = physics
  joined.rig = rig
  breu.dispose()
})

test('with a panel open neither his shove, his wings nor the charge of his bolt moves the car', () => {
  const { joined } = realm
  const { vehicle } = joined
  const moved = (paused, does) => {
    const breu = new Breu(realm)
    let speed = 5
    let spin = 0
    const body = {
      linvel: () => ({ x: speed, y: 0, z: 0 }),
      setLinvel: ({ x, y, z }) => (speed = Math.hypot(x, y, z)),
      angvel: () => ({ x: 0, y: 0, z: 0 }),
      setAngvel: ({ x, y, z }) => (spin = Math.hypot(x, y, z))
    }
    joined.vehicle = { body, ride: null }
    joined.paused = paused
    Object.assign(car, { throttle: 1, reverse: false, airborne: false, afloat: false })
    car.position.set(150, field.floor(150, 5) + 0.6, 5)
    car.forward.set(1, 0, 0)
    does(breu.me)
    joined.paused = false
    joined.vehicle = vehicle
    car.throttle = 0
    breu.dispose()
    return Math.abs(speed - 5) + spin
  }
  const shove = (me) => me.stamp(150, field.floor(150, 5), 12, 1)
  const charge = (me) => {
    me.charged = 3
    for (let i = 0; i < 60 * 3; i++) me.tick(DT)
  }
  for (const does of [shove, wash, charge]) {
    assert.ok(moved(false, does) > 0.1, 'the car feels nothing at all')
    assert.equal(moved(true, does), 0)
  }
})

test('called to a hunt while he guards the nest, he flies with both eyes open', () => {
  const { joined } = realm
  const { sanctuary: before } = joined
  joined.sanctuary = sanctuary
  const breu = new Breu(realm)
  const { wink } = breu.body.face
  const quarry = { id: 'patrol-wind', x: -430, y: 0, z: 60, yaw: 0, vx: 0, vz: 0, radius: 9, mast: 14, sound: true, hit: () => (quarry.sound = false) }
  let called = false
  let shut = 0
  play(breu, 'home:guard', 'chegada', { from: 0.25, still: true, seconds: 60, watch: () => {
    if (!called) called = wink[0] === 1 && breu.clock > 4 && breu.assault(quarry)
    else if (wink[0] || wink[1]) shut++
  } })
  joined.sanctuary = before
  breu.dispose()
  assert.ok(called, 'he never rested with one eye open')
  assert.equal(shut, 0, `${shut} frames of the hunt with one eye shut`)
})

test('thunder needs its time', () => {
  const breu = new Breu(realm)
  const { me } = breu
  studio.camera.position.set(0, 20, 0)
  studio.camera.updateMatrixWorld()
  const heard = []
  let now = 0
  const real = realm.joined.audio.play
  realm.joined.audio.play = (name) => name === 'thunder' && heard.push(now)
  for (const far of [60, 340]) {
    heard.length = 0
    now = 0
    me.crack(1, far, 20, 0)
    for (; now < 6; now += DT) me.tick(DT)
    assert.equal(heard.length, 1, `${far} m: ${heard.length} thunders`)
    assert.ok(Math.abs(heard[0] - 0.1 - far / 340) < 0.6, `${far} m: after ${heard[0].toFixed(2)} s`)
  }
  realm.joined.audio.play = real
  breu.dispose()
})

test('he never stands where the village train comes through', () => {
  climate.night = 1
  climate.weights = { natal: 1 }
  climate.biome = 'natal'
  const { train } = realm
  assert.equal(train?.count, 1, 'the timetable is known')
  let stood = 0
  for (const track of ['ring_nw', 'ring_e', 'north']) for (let k = 0; k < 24; k++) {
    const { points } = TRACKS[track]
    const at = points[Math.floor(((k + 0.5) / 24) * (points.length - 1))]
    const next = points[Math.floor(((k + 0.5) / 24) * (points.length - 1)) + 1]
    if (at[2] > -205) continue
    stand(at[0], at[2], Math.atan2(at[0] - next[0], at[2] - next[2]))
    let time = 1000 + k * 6.7
    realm.update(DT, time)
    const breu = new Breu(realm)
    breu.wait = 1e9
    breu.update(DT)
    if (!breu.perform(k % 2 ? 'block' : 'loom')) {
      breu.dispose()
      continue
    }
    for (let i = 0; i < 60 * 20 && breu.act !== 'away'; i++) {
      time += DT
      realm.update(DT, time)
      breu.wait = 1e9
      breu.update(DT)
      const { spot } = breu.flyer
      if (breu.body.standing < 0.6 || !breu.about) continue
      stood++
      assert.ok(train.clear(spot[0], spot[2], 3 + 3 * M, time, 0.1), `the train met him at ${time.toFixed(1)} s in ${breu.act} ${breu.clock.toFixed(1)}`)
    }
    breu.dispose()
  }
  assert.ok(stood > 60, `stood ${stood} frames`)
})

test('he asks for no sound that the shelf does not have', () => {
  const names = new Set(sounds.map(([name]) => name))
  const bank = JSON.parse(readFileSync(new URL('../src/audio/bank.json', import.meta.url), 'utf8'))
  const voice = JSON.parse(readFileSync(new URL('../src/wings/data/voice.json', import.meta.url), 'utf8'))
  const known = new Set([bank.clips.world, bank.clips.signal, voice].flatMap(({ clips }) => Object.keys(clips)))
  for (const name of ['purr', 'call', 'charge', 'bolt', 'thunder', 'spark', 'fold', 'unfold', 'roar', 'snort', 'snore']) assert.ok(voice.clips[name]?.length, name)
  console.log('sons', [...names].join(' '))
  assert.deepEqual([...names].filter((name) => !known.has(name)), [])
})
