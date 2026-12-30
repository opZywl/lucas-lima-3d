import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import '../dev/dragoes.hook.mjs'

const { Driver, follow, openWorld, wrap } = await import('../dev/dragoes.world.mjs')
const { Breu } = await import('../src/wings/beasts/breu.ts')
const { M } = await import('../src/wings/beasts/breu/self.ts')
const { Coals } = await import('../src/wings/beasts/coals.ts')
const { Pack } = await import('../src/wings/beasts/flock.ts')
const { Trio } = await import('../src/wings/beasts/trio.ts')
const { Route } = await import('../src/wings/sky/route.ts')

const DT = 1 / 60
const kit = await openWorld()
const { realm, car, studio, field, events } = kit
const SEA = [[-60, 0, -500], [-150, 0, -520], [-260, 0, -500], [-360, 0, -450]]
const SOUTH = [[-10, 0, 660], [90, 0, 650], [200, 0, 610], [300, 0, 560]]
const line = (points) => {
  const route = new Route(points, false, 4)
  return Array.from({ length: 160 }, (_, i) => [...route.at((route.length * i) / 159, [0, 0, 0])])
}

const cast = () => {
  const coals = new Coals(realm)
  const trio = new Trio(realm, realm.rovers, coals)
  const breu = new Breu(realm)
  breu.wait = 1e9
  const pack = new Pack(realm, trio, breu)
  return { coals, trio, breu, pack }
}

const ship = (x, z, vx, vz, radius = 9, mast = 13) => {
  const own = { id: 'fake', x, y: 1.2, z, vx, vz, yaw: Math.atan2(-vx, -vz), radius, mast, sound: true, hits: [], hit(blow, at, power) {
    own.hits.push({ blow, power, gap: Math.hypot(at.x - own.x, at.z - own.z) })
  } }
  return own
}

const watch = (name, flyer, limits = {}) => {
  const { step = 62, turn = 5.2 } = limits
  let old = null
  return (loose = false) => {
    const { spot, yaw } = flyer
    assert.ok(Number.isFinite(spot[0] + spot[1] + spot[2] + yaw + flyer.pitch + flyer.roll), `${name}: not a number`)
    if (old && !loose) {
      const pace = Math.hypot(spot[0] - old[0], spot[1] - old[1], spot[2] - old[2]) / DT
      assert.ok(pace < step, `${name}: jumped at ${pace.toFixed(0)} m/s near ${[...spot].map((v) => v.toFixed(0))}`)
      const swing = Math.abs(wrap(yaw - old[3])) / DT
      assert.ok(swing < turn, `${name}: turned at ${swing.toFixed(1)} rad/s`)
    }
    old = [spot[0], spot[1], spot[2], yaw]
  }
}

const sail = (points, speed, all, seconds, each) => {
  const driver = new Driver(car, points, { speed, afloat: true })
  driver.now = speed
  follow(studio.camera, car, 0)
  studio.stage.sight.aim(studio.camera)
  for (let t = 0; t < seconds; t += DT) {
    driver.step(DT)
    follow(studio.camera, car, DT)
    studio.stage.sight.aim(studio.camera)
    realm.update(DT, t)
    if (each?.(t, DT) === false) return t
    all.trio?.update(DT, t)
    all.breu?.update(DT)
    all.pack?.update(DT)
    all.coals?.update(DT)
  }
  return seconds
}

const attack = ({ place = [-185, -556, -5.2, 3], radius = 9, mast = 13, sinks = 2, seconds = 30, each = null } = {}) => {
  const all = cast()
  const target = ship(...place, radius, mast)
  const real = target.hit
  target.hit = (...args) => {
    real(...args)
    if (target.hits.filter(({ power }) => power > 0.5).length >= sinks) target.sound = false
  }
  const tales = []
  const off = events.on('dragon', ({ kin, act }) => kin === 'breu' && tales.push(act))
  const found = { all, target, tales, closest: Infinity, away: 0, folds: 0, began: false, inside: 0, done: false }
  let look = null
  let folded = false
  sail(line(SEA), 9, { ...all, trio: null }, seconds, (t) => {
    target.x += target.vx * DT
    target.z += target.vz * DT
    const { breu } = all
    if (t > 0.5 && !found.began) {
      found.began = breu.assault(target)
      look = watch('breu', breu.flyer, { step: 78 })
    }
    if (!look) return
    if (breu.act === 'away') {
      found.done = true
      return
    }
    look(breu.bolting || folded)
    if (folded && !breu.bolting) {
      found.folds++
      const gap = Math.hypot(breu.x - target.x, breu.z - target.z)
      if (gap < target.radius + 1 && breu.y < 9) found.inside++
    }
    folded = breu.bolting
    if (breu.about) found.closest = Math.min(found.closest, Math.hypot(breu.x - car.position.x, breu.y - car.position.y, breu.z - car.position.z))
    each?.(found, t)
  })
  off?.()
  all.breu.dispose()
  all.trio.dispose()
  return found
}

test('his lightning strikes a ship that sails at six metres a second', () => {
  const { target, tales, closest, folds, began, inside, done } = attack()
  assert.equal(began, true)
  assert.ok(target.hits.length >= 2, `only ${target.hits.length} bolts landed`)
  assert.ok(target.hits.every(({ blow, power, gap }) => blow === 'bolt' && power > 0 && gap <= target.radius), JSON.stringify(target.hits))
  assert.ok(tales.includes('strike') && tales.includes('bolt'), tales.join())
  assert.ok(folds >= 2, `only ${folds} folds`)
  assert.equal(inside, 0, 'opened inside the ship')
  assert.ok(closest > 5, `came ${closest.toFixed(1)} m near the player`)
  assert.ok(done, 'the raid never ended')
})

test('over the sinking ship he hovers, roars and is gone', () => {
  let over = 0
  let stood = 0
  const { tales, done } = attack({ seconds: 40, each: ({ all, target }) => {
    const { breu } = all
    if (!breu.about || breu.bolting) return
    stood = Math.max(stood, breu.body.standing)
    if (!target.sound && breu.body.wish.jaw > 0.6 && Math.hypot(breu.x - target.x, breu.z - target.z) < 12 * M + 6) over = Math.max(over, breu.y)
  } })
  assert.ok(tales.includes('crow') && tales.includes('roar'), tales.join())
  assert.ok(over > 6 * M + 4 && over < 14 * M + 9, `roared at ${over.toFixed(1)} m`)
  assert.ok(stood < 0.3, 'he never lands on a ship')
  assert.ok(done, 'never left the ship')
})

test('a net in the air finds only stars', () => {
  let thrown = 0
  const { target, tales } = attack({ sinks: 3, seconds: 34, each: ({ all }) => {
    const { breu } = all
    if (!breu.free || breu.me.clock < 4 || thrown > 1 || breu.flyer.spot[1] > 20) return
    thrown++
    breu.threatened({ x: 0, y: 0, z: 0 })
  } })
  assert.ok(thrown > 0, 'nobody threw')
  assert.ok(tales.includes('dodge'), tales.join())
  assert.ok(target.hits.length >= 2, `only ${target.hits.length} bolts landed`)
})

test('a net holds him for a moment, then he tears it and roars', () => {
  const all = cast()
  const tales = []
  const off = events.on('dragon', ({ kin, act }) => kin === 'breu' && tales.push(act))
  let caught = 0
  let from = 0
  let lowest = 99
  let free = false
  const look = watch('breu', all.breu.flyer, { step: 78 })
  let folded = false
  sail(line(SEA), 9, { breu: all.breu, pack: all.pack }, 40, (t) => {
    const { breu } = all
    if (t > 0.5 && !caught && breu.act === 'away') ['escort', 'sweep', 'pass'].some((name) => breu.perform(name))
    if (breu.act === 'away') return
    look(breu.bolting || folded || breu.act === 'snared')
    folded = breu.bolting
    if (!caught && breu.free && breu.y < 8 + 14 * M) {
      caught = t
      from = breu.y
      breu.netted(3)
      assert.equal(breu.free, false)
      assert.ok(breu.bound > 1 && breu.bound < 1.4, `held for ${breu.bound} s`)
    }
    if (caught) lowest = Math.min(lowest, breu.y)
    if (caught && breu.act === 'rise') free = true
  })
  off?.()
  assert.ok(caught, 'nobody caught him')
  assert.ok(tales.includes('netted') && tales.includes('loose') && tales.includes('roar'), tales.join())
  assert.ok(lowest < 2 || lowest < from - 4, `never came down, ${from.toFixed(1)} to ${lowest.toFixed(1)}`)
  assert.ok(free, 'never flew again')
  all.breu.dispose()
  all.trio.dispose()
})

test('by day both of them raid, and one attack keeps one attacker', () => {
  const count = { breu: 0, brasa: 0 }
  for (let k = 0; k < 24; k++) {
    const all = cast()
    for (let i = 0; i < k; i++) all.breu.body.random()
    const target = ship(150, 640, 5, -1.5)
    target.id = `fake${k}`
    let who = null
    let again = null
    sail(line(SOUTH), 8, all, 9, (t) => {
      target.x += target.vx * DT
      target.z += target.vz * DT
      if (t > 6 && !who) who = all.pack.assault(target)
      else if (t > 7 && !again) again = all.pack.assault(target)
    })
    if (who) count[who]++
    if (again) assert.equal(again, who, 'the attacker changed')
    all.breu.dispose()
    all.trio.dispose()
  }
  console.log('atacantes de dia', JSON.stringify(count))
  assert.ok(count.breu >= 8, `the dark one came ${count.breu} times`)
  assert.ok(count.brasa >= 1, `a Brasa came ${count.brasa} times`)
})

test('nobody fights a ship that the player cannot see, and no red one is sent through the rock', () => {
  const north = JSON.parse(readFileSync(new URL('../src/hunt/data/routes.json', import.meta.url), 'utf8')).north
  const ask = (x, z, afloat, facing = 1) => {
    const all = cast()
    car.afloat = afloat
    car.airborne = false
    car.position.set(x, field.floor(x, z) + 0.6, z)
    car.velocity.set(0, 0, 0)
    let raids = 0
    let runs = 0
    for (const [tx, tz] of north) {
      const long = Math.hypot(tx - x, tz - z)
      car.forward.set((facing * (tx - x)) / long, 0, (facing * (tz - z)) / long)
      follow(studio.camera, car, 0)
      studio.stage.sight.aim(studio.camera)
      const { position: eye } = studio.camera
      const target = ship(tx, tz, 0, 0)
      all.breu.leave()
      if (all.pack.assault(target)) raids++
      const from = { x: eye.x - car.forward.x * 42, y: 0, z: eye.z - car.forward.z * 42 }
      from.y = Math.max(27, field.floor(from.x, from.z) + 24)
      const one = all.pack.fugitive('brasa', from, Math.atan2(-car.forward.x, -car.forward.z))
      if (!one) continue
      runs++
      all.pack.runaways.length = 0
    }
    all.breu.dispose()
    all.trio.dispose()
    return { raids, runs, tries: north.length }
  }
  for (const [x, z] of [[-62, -326], [-189, -289], [70, -324]]) assert.deepEqual(ask(x, z, false), { raids: 0, runs: 0, tries: north.length }, `${x},${z}`)
  const sea = ask(-20, -535, true)
  assert.ok(sea.raids >= sea.tries * 0.8 && sea.runs === sea.tries, JSON.stringify(sea))
  assert.equal(ask(-20, -535, true, -1).raids, 0, 'a fight behind the back of the player')
})

test('a Brasa still spits her coals at a ship by day', () => {
  const all = cast()
  const target = ship(-20, 560, 5, -1.5)
  const looks = all.trio.riders.map((rider, i) => watch(`brasa ${i}`, rider.body.flyer))
  let began = false
  sail(line(SOUTH), 8, all, 48, (t) => {
    target.x += target.vx * DT
    target.z += target.vz * DT
    if (t > 6 && !began) began = all.trio.raid(target)
    if (t > 0.1) looks.forEach((look, i) => look(all.trio.riders[i].body.flyer.busy))
  })
  assert.ok(began, 'nobody went')
  assert.ok(target.hits.length >= 1, 'no coal landed')
  assert.ok(target.hits.every(({ blow }) => blow === 'fire'))
  assert.ok(all.trio.riders.every(({ act }) => act !== 'raid'), 'a raid never ended')
  all.breu.dispose()
  all.trio.dispose()
})

for (const kin of ['cub', 'brasa']) {
  test(`a small ${kin} rides in its cage, bursts out, circles the player and flies home`, () => {
    const all = cast()
    const one = all.pack.captive(kin, 5)
    const cage = { x: 0, y: 1.6, z: 0, yaw: 0 }
    let freed = false
    let near = Infinity
    let round = 0
    let last = null
    let gone = 0
    const look = watch(kin, one.body.flyer, { turn: 6.4 })
    const end = sail(line(SOUTH), 7, { pack: all.pack }, 70, (t) => {
      cage.x = car.position.x + car.forward.x * 16
      cage.z = car.position.z + car.forward.z * 16
      cage.yaw = t * 0.1
      if (!freed) {
        one.place(cage.x, cage.y, cage.z, cage.yaw, 0.9)
        one.mood(0.7, 0.6)
      }
      if (t > 0.2 && !freed) {
        assert.ok(Math.hypot(one.x - cage.x, one.z - cage.z) < 0.7, 'left its cage')
        assert.ok(one.y > cage.y && one.y < cage.y + 0.8, `stands at ${(one.y - cage.y).toFixed(2)}`)
      }
      if (t > 4 && !freed) {
        freed = true
        one.release(car.velocity.x * 0.5, 7, car.velocity.z * 0.5)
      }
      look(t < 0.1 || one.body.flyer.busy || one.act === 'burst')
      if (freed && one.act === 'joy') {
        const own = Math.hypot(one.x - car.position.x, one.y - car.position.y, one.z - car.position.z)
        near = Math.min(near, own)
        const cx = car.position.x + car.forward.x * 11.5
        const cz = car.position.z + car.forward.z * 11.5
        const turn = Math.atan2(one.z - cz, one.x - cx)
        if (last !== null) round += wrap(turn - last)
        last = turn
      }
      if (one.gone) return false
      gone = t
    })
    assert.ok(one.gone, `still about after ${end.toFixed(0)} s in ${one.act}`)
    assert.ok(Math.abs(round) > 5.5, `only turned ${round.toFixed(1)} rad round the player`)
    assert.ok(near > 3 && near < 14, `closest ${near.toFixed(1)} m`)
    assert.ok(gone > 14, 'left too soon')
    assert.equal(all.pack.runaways.length <= 1, true)
    all.breu.dispose()
    all.trio.dispose()
  })
}

test('no more than eight captives at once, and a freed place can be used again', () => {
  const all = cast()
  const held = Array.from({ length: 8 }, (_, i) => all.pack.captive(i % 2 ? 'cub' : 'brasa', i))
  assert.ok(held.every(Boolean))
  assert.equal(all.pack.captive('cub', 9), null)
  held[0].dispose()
  all.pack.update(DT)
  assert.ok(held[0].gone)
  assert.ok(all.pack.captive('cub', 9))
  all.breu.dispose()
  all.trio.dispose()
})

test('a fugitive flees along its route, dodges, falls in a net and takes off again', () => {
  const all = cast()
  const route = [[300, 3, 447], [228, 2.4, 421], [150, 3.4, 428], [60, 2.2, 470], [-60, 3, 505], [-180, 2.6, 500], [-300, 4, 455], [-400, 3, 380]]
  const path = new Route(route, false, 3)
  const one = all.pack.fugitive('cub', { x: 322, y: 3, z: 500 }, 0.6)
  assert.ok(one)
  assert.ok(all.pack.prey.includes(one))
  one.lead(route, 16)
  const look = watch('fugitive', one.body.flyer, { turn: 6 })
  let far = 0
  let hits = 0
  let acts = new Set()
  let dodged = false
  let netted = false
  let least = 9
  let left = 0
  const driver = new Driver(car, line(route.map(([x, , z]) => [x + 10, 0, z + 18])), { speed: 15, afloat: true })
  for (let t = 0; t < 90 && !one.gone; t += DT) {
    driver.step(DT)
    follow(studio.camera, car, DT)
    studio.stage.sight.aim(studio.camera)
    realm.update(DT, t)
    if (t > 9 && !dodged) {
      dodged = true
      one.threatened({ x: one.x + 12, y: 1, z: one.z + 12 })
    }
    if (t > 17 && !netted) {
      netted = true
      one.netted(3.4)
      assert.equal(one.free, false)
    }
    all.pack.update(DT)
    acts.add(one.act)
    look(one.body.flyer.busy || one.act === 'snared')
    if (one.done) {
      left += DT
      continue
    }
    if (one.act === 'flee' && t > 3) {
      const at = path.at(path.near(one.x, one.y, one.z), [0, 0, 0])
      far = Math.max(far, Math.hypot(at[0] - one.x, at[2] - one.z))
      if (field.hits(one.x, one.y, one.z, 0.8, 0.5) && !field.hits(at[0], at[1], at[2], 5, 2)) hits++
      least = Math.min(least, one.y)
    }
  }
  assert.ok(one.done, 'never arrived')
  assert.ok(acts.has('snared') && acts.has('rise'), [...acts].join())
  assert.ok(far < 16, `strayed ${far.toFixed(1)} m from the route`)
  assert.equal(hits, 0, 'flew through something')
  assert.ok(least > 0.7, `dipped to ${least.toFixed(2)}`)
  assert.ok(one.gone, `did not leave, ${one.act} after ${left.toFixed(0)} s`)
  assert.ok(!all.pack.prey.includes(one))
  all.breu.dispose()
  all.trio.dispose()
})

test('a netted Brasa falls, struggles, tears the net and flies again', () => {
  const all = cast()
  const looks = all.trio.riders.map((rider, i) => watch(`brasa ${i}`, rider.body.flyer))
  let prey = null
  let lowest = 99
  let back = false
  sail(line(SOUTH), 8, all, 40, (t) => {
    if (t > 4 && !prey) {
      prey = all.pack.prey.find(({ kin, free }) => kin === 'brasa' && free) ?? null
      prey?.netted(3)
    }
    if (prey && t < 14) lowest = Math.min(lowest, prey.y)
    if (prey && lowest < 1.5 && prey.free && prey.y > 6) back = true
    looks.forEach((look, i) => look(t < 0.1 || all.trio.riders[i].body.flyer.busy || all.trio.riders[i].act === 'snared'))
  })
  assert.ok(prey, 'nobody was free')
  assert.ok(lowest < 1.5, `never came down, ${lowest.toFixed(1)}`)
  assert.ok(back, 'never flew again')
  all.breu.dispose()
  all.trio.dispose()
})
