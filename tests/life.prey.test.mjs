import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
globalThis.self ??= globalThis
const { Prey } = await import('../src/life/prey/prey.ts')
const { DENS, HOMES, PEAK, PERCHES } = await import('../src/life/prey/spots.ts')
const { SHAPES, STONES, topOf } = await import('../src/life/prey/stones.ts')
const { Fence } = await import('../src/life/mind/fence.ts')
const { Footing } = await import('../src/life/mind/footing.ts')
const { Danger } = await import('../src/life/mind/danger.ts')
const { Rig } = await import('../src/life/skin/rig.ts')
const { Body } = await import('../src/life/skin/body.ts')
const { clipsOf } = await import('../src/life/skin/clips.ts')
const { createIsland } = await import('../dev/fisica.island.ts')

const { species } = JSON.parse(fs.readFileSync(new URL('../public/assets/life/zoo.json', import.meta.url), 'utf8'))
const films = new Map([...clipsOf(new Body(new Rig('goat', species.goat)))].map((clip) => [clip.name, clip]))
const speeds = ['walk', 'trot', 'run'].map((name) => films.get(name).speed)
const island = await createIsland({ regions: [], solids: false })
const ground = island.ground ?? island.physics.ground

const field = () => {
  const fence = new Fence()
  const prey = new Prey(ground, fence)
  const danger = new Danger()
  const senses = { danger, footing: new Footing(ground, fence), company: null }
  const car = { position: { x: 900, y: 0, z: 0 }, velocity: { x: 0, z: 0 }, forward: { x: 0, z: -1 } }
  const hunter = { about: false, x: 0, y: 200, z: 0 }
  prey.hunter = () => hunter
  let time = 0
  const run = (seconds, each) => {
    for (let i = 0; i < seconds * 60; i++) {
      time += 1 / 60
      danger.read(car, 1 / 60)
      each?.(i / 60)
      prey.tick(1 / 60)
      for (const goat of prey.goats) {
        if (goat.act && goat.state === 'free' && (goat.clock -= 1 / 4) < 0) goat.act = null
        prey.live(goat, 1 / 60, senses, speeds, time)
      }
    }
  }
  return { prey, run, hunter, car }
}

const tops = STONES.map(({ shape, x, z, size }) => ({ x, z, radius: SHAPES[shape].radius * size }))
const sound = (goat) => [goat.x, goat.y, goat.z, goat.yaw, goat.pitch, goat.roll, goat.scale, goat.speed].every(Number.isFinite)

test('prey: every home, perch and den is dry, off the road and outside the mountain', () => {
  for (const [x, z] of [...HOMES.map((home) => home.at), ...PERCHES, ...DENS]) {
    assert.ok(Math.hypot(x - PEAK.x, z - PEAK.z) > PEAK.radius, `${x} ${z}`)
    assert.notEqual(ground.surface(x, z), 'asphalt', `${x} ${z}`)
    assert.ok(ground.height(x, z) > 30, `${x} ${z}`)
  }
})

test('prey: left alone, the herd lives on its meadow and stays on the ground', () => {
  const { prey, run } = field()
  let flights = 0
  run(240, () => {
    for (const goat of prey.goats) {
      assert.ok(sound(goat))
      if (goat.flying) flights++
      else if (goat.high) assert.equal(goat.y, goat.deck)
      else {
        assert.ok(Math.abs(goat.y - ground.height(goat.x, goat.z)) < 1.2, `${goat.y} against ${ground.height(goat.x, goat.z)}`)
        assert.ok(tops.every(({ x, z, radius }) => Math.hypot(x - goat.x, z - goat.z) > radius * 0.55), `inside a stone at ${goat.x} ${goat.z}`)
      }
      assert.ok(Math.hypot(goat.x - goat.homeX, goat.z - goat.homeZ) < 26)
      assert.notEqual(ground.surface(goat.x, goat.z), 'asphalt')
    }
  })
  assert.ok(flights > 60)
  assert.ok(prey.ready)
})

test('prey: the goats climb: many of the ledges on the wall and of the tall stones are used', () => {
  const { prey, run } = field()
  const used = new Set()
  run(400, () => {
    for (const goat of prey.goats) if (goat.high && !goat.flying) used.add(tops.findIndex(({ x, z }) => Math.hypot(x - goat.x, z - goat.z) < 0.9))
  })
  assert.ok(!used.has(-1))
  const slabs = [...used].filter((i) => STONES[i].shape === 'slab').length
  assert.ok(slabs > 5, `${slabs} ledges`)
  assert.ok(used.size - slabs > 3, `${used.size - slabs} stones`)
})

test('prey: a shadow freezes the herd, then all of it runs and hides, then all of it comes back', () => {
  const { prey, run, hunter } = field()
  run(5)
  hunter.about = true
  const seen = new Set()
  run(8, (t) => {
    hunter.x = prey.x - 60 + t * 15
    hunter.y = prey.y + 40
    hunter.z = prey.z
    for (const goat of prey.goats) seen.add(goat.state)
  })
  assert.ok(seen.has('freeze') && seen.has('bolt'))
  assert.ok(prey.goats.filter((goat) => goat.state === 'hide').length > prey.goats.length * 0.6)
  hunter.about = false
  run(60)
  assert.ok(prey.goats.every((goat) => goat.state === 'free' || goat.state === 'duel'))
})

test('prey: he is home and his eyes light up: the herd stares at the skull, hides, and grazes again soon after', () => {
  const { prey, run, hunter } = field()
  run(5)
  hunter.home = true
  run(0.4)
  const wary = prey.goats.filter((goat) => goat.state === 'freeze')
  assert.ok(wary.length > prey.goats.length * 0.7, `${wary.length} pararam`)
  assert.ok(wary.every((goat) => goat.gazePitch > 0.1), 'nao olharam para cima')
  const ran = new Set()
  run(6, () => prey.goats.forEach((goat) => goat.state === 'bolt' && ran.add(goat)))
  assert.ok(ran.size > prey.goats.length * 0.6, `${ran.size} correram`)
  run(45)
  assert.ok(prey.goats.every((goat) => goat.state === 'free' || goat.state === 'duel'), 'com ele quieto em casa elas voltam')
})

test('prey: he flies in and sleeps right above them: they hide, get used to him and graze again', () => {
  const { prey, run, hunter } = field()
  run(5)
  hunter.about = true
  const hidden = new Set()
  run(8, (t) => {
    hunter.x = 100 + t * 19
    hunter.y = 150 - t * 7.7
    hunter.z = -200 - t * 14.7
    prey.goats.forEach((goat) => goat.state !== 'free' && hidden.add(goat))
  })
  assert.equal(hidden.size, prey.goats.length)
  hunter.home = true
  run(50)
  assert.ok(prey.goats.every((goat) => goat.state === 'free' || goat.state === 'duel'), prey.goats.map((goat) => goat.state).join())
  run(3, () => (hunter.z += 9 / 60))
  assert.ok(prey.dread > 0, 'levantou e saiu: elas fogem de novo')
})

test('prey: take, carry, done: one goat less, and a kid later', () => {
  const { prey, run } = field()
  run(3)
  assert.equal(prey.nearest(-400, 300, 40), null)
  const [first] = prey.goats
  assert.ok(prey.crowded(first.x + 3, first.z, 6) && !prey.crowded(-400, 300, 40))
  assert.ok(prey.goats.every(({ slow }) => !slow), 'perguntar se tem cabra por perto nao marca nenhuma')
  const goat = prey.nearest(prey.x, prey.z, 60)
  assert.ok(goat && goat.slow > 10)
  assert.ok(prey.take(goat))
  assert.equal(prey.take(goat), false)
  assert.equal(prey.ready, false)
  run(4, (t) => prey.carry(goat, 200 + t * 9, 62 + t * 6 + Math.sin(t * 7), -322, Math.sin(t)))
  assert.ok(goat.held && sound(goat))
  assert.ok(Math.hypot(goat.x - 236, goat.z + 322) < 3 && goat.y > 82)
  prey.done(goat)
  assert.ok(goat.gone && goat.shrink === 0)
  run(58)
  assert.ok(goat.gone)
  run(75)
  assert.ok(!goat.gone && goat.young && goat.scale < goat.full * 0.9)
  assert.ok(prey.ready)
})

test('prey: the one he dives at runs back and forth, then freezes and looks up when he is almost on it', () => {
  const { prey, run, hunter } = field()
  run(5)
  const { x, z } = prey.goats.find(({ high, cliff, young, flying }) => !high && !cliff && !young && !flying)
  const goat = prey.nearest(x, z, 0.5)
  hunter.about = true
  const from = { x: goat.x + 20, y: goat.y + 74, z: goat.z - 60 }
  let paced = 0
  run(3.4, (t) => {
    Object.assign(hunter, from, { x: from.x + Math.cos(t * 8) * 3, z: from.z + Math.sin(t * 8) * 3 })
    if (goat.state === 'dither') paced = Math.max(paced, goat.speed)
  })
  assert.ok(paced > 1.5, `nao correu de um lado para o outro (${paced.toFixed(1)})`)
  run(1.2, (t) => {
    const k = 1 - t / 1.2
    Object.assign(hunter, { x: goat.x + 9 * k, y: goat.y + 5 + 34 * k, z: goat.z - 26 * k })
  })
  assert.ok(goat.state === 'dither' && goat.still === 'freeze' && goat.speed < 0.05, `${goat.state} ${goat.still} ${goat.speed.toFixed(2)}`)
  assert.ok(goat.gazePitch > 0.3, 'nao olhou para cima')
})

test('prey: in the claw the goat is easier to see and calls out, and afterwards it is itself again', () => {
  const { prey, run } = field()
  run(3)
  const goat = prey.nearest(prey.x, prey.z, 60)
  const calls = []
  prey.cry = (who, name) => who === goat && calls.push(name)
  prey.take(goat)
  let last = [goat.scale, goat.sheen]
  const smooth = () => {
    const now = [goat.scale, goat.sheen]
    assert.ok(now.every((value, i) => Math.abs(value - last[i]) < 0.05), `${last} then ${now}`)
    last = now
  }
  run(5, (t) => {
    prey.carry(goat, 190, 80 + Math.sin(t), -310, 0)
    smooth()
  })
  assert.ok(goat.scale > goat.full * 1.2 && goat.sheen === 1, `${(goat.scale / goat.full).toFixed(2)} ${goat.sheen.toFixed(2)}`)
  assert.ok(calls.filter((name) => name === 'bleat').length > 3, calls.join())
  prey.drop(goat)
  run(8, smooth)
  assert.ok(goat.scale === goat.full && goat.sheen === 0, `${goat.scale / goat.full} ${goat.sheen}`)
})

test('prey: what he carries is where the claw is in the same frame, not one frame behind', () => {
  const { prey, run } = field()
  run(3)
  const goat = prey.nearest(prey.x, prey.z, 60)
  prey.take(goat)
  let last = null
  prey.moved = ({ x, y, z }) => (last = [x, y, z])
  run(2, (t) => {
    last = null
    prey.carry(goat, 200 + t * 22, 70, -300, 0)
    const [x, y, z] = last
    const long = 0.98 * goat.scale
    assert.ok(Math.abs(Math.hypot(x - 200 - t * 22, y - 70, z + 300) - long) < 1e-3)
  })
})

test('prey: after a loss the others close a ring, horns out and the kid inside, and go back to graze', () => {
  const { prey, run } = field()
  run(10)
  const goat = prey.nearest(prey.x, prey.z, 60)
  prey.take(goat)
  run(4, (t) => prey.carry(goat, 200 + t * 9, 62 + t * 6, -322, 0))
  prey.done(goat)
  const flock = prey.goats.filter((other) => other !== goat && !other.cliff)
  run(34)
  const ring = flock.filter((other) => other.state === 'ring')
  assert.equal(ring.length, flock.length)
  const adults = ring.filter((other) => !other.young)
  const x = adults.reduce((sum, other) => sum + other.x, 0) / adults.length
  const z = adults.reduce((sum, other) => sum + other.z, 0) / adults.length
  for (const other of adults) {
    const far = Math.hypot(other.x - x, other.z - z)
    assert.ok(far > 1.5 && far < 4, `${far} do meio`)
    assert.ok((-Math.sin(other.yaw) * (other.x - x) - Math.cos(other.yaw) * (other.z - z)) / far > 0.8, 'chifres para fora')
    assert.ok(ring.every((one) => one === other || Math.hypot(one.x - other.x, one.z - other.z) > 1))
  }
  assert.ok(ring.filter((other) => other.young).every((kid) => Math.hypot(kid.x - x, kid.z - z) < 1.5))
  run(60)
  assert.ok(flock.every((other) => other.state === 'free' || other.state === 'duel'))
})

test('prey: a new one is only born where nobody is looking', () => {
  const { prey, run } = field()
  prey.seen = () => true
  const goat = prey.nearest(prey.x, prey.z, 60)
  prey.take(goat)
  prey.done(goat)
  run(150)
  assert.ok(goat.gone)
  prey.seen = (x) => x < 200
  let born = null
  run(6, () => (born ??= goat.gone ? null : [goat.x, goat.z]))
  assert.ok(born && born[0] >= 199, `nasceu em ${born}`)
})

test('prey: the kid stays a kid, a newborn grows up and gets its horns when nobody is looking', () => {
  const { prey, run } = field()
  const kid = prey.goats.find((other) => other.young)
  const small = kid.scale
  const goat = prey.nearest(prey.x, prey.z, 60)
  prey.take(goat)
  prey.done(goat)
  run(135)
  assert.ok(goat.young && !goat.crown && !goat.gone)
  assert.ok(goat.mother && !goat.mother.young && goat.mother !== goat)
  goat.scale = goat.full
  prey.seen = () => true
  run(3)
  assert.ok(goat.young, 'os chifres nao aparecem na frente de quem olha')
  prey.seen = () => false
  run(1)
  assert.ok(!goat.young && goat.crown && !goat.mother)
  assert.ok(kid.young && kid.scale === small)
})

test('prey: on the wall they turn along the ledge and then stand, never marching on the spot', () => {
  const { prey, run } = field()
  const wall = prey.goats.filter((goat) => goat.cliff).map((goat) => ({ goat, marching: 0 }))
  let worst = 0
  run(120, () => {
    for (const one of wall) {
      one.marching = !one.goat.flying && one.goat.speed < 0.06 && Math.abs(one.goat.spin) > 0.32 ? one.marching + 1 / 60 : 0
      worst = Math.max(worst, one.marching)
    }
  })
  assert.ok(worst < 6, `${worst} s`)
})

test('prey: in hiding every goat has a place of its own, and nobody slides while turning', () => {
  const { prey, run } = field()
  run(5)
  prey.scare(230, -330, 16)
  run(13)
  const hidden = prey.goats.filter((goat) => goat.state === 'hide')
  assert.ok(hidden.length >= prey.goats.length - 2, `${hidden.length}`)
  for (const a of hidden) for (const b of hidden) assert.ok(a === b || Math.hypot(a.x - b.x, a.z - b.z) > 0.7, `duas em ${a.x} ${a.z}`)
  const before = new Map(prey.goats.map((goat) => [goat, goat.yaw]))
  let slide = 0
  run(2, () => {
    for (const goat of hidden) {
      const turned = Math.abs(Math.atan2(Math.sin(goat.yaw - before.get(goat)), Math.cos(goat.yaw - before.get(goat)))) * 60
      if (turned > 0.4 && Math.abs(goat.spin) * 0.8 < 0.2) slide++
      before.set(goat, goat.yaw)
    }
  })
  assert.ok(slide < 5, `${slide}`)
})

test('prey: a goat that stands still stands on level ground, never glued to the steep wall', () => {
  const { prey, run } = field()
  const still = { all: 0, steep: 0 }
  let worst = 0
  run(20)
  for (let round = 0; round < 3; round++) {
    prey.scare(prey.x, prey.z, 9)
    for (let second = 0; second < 70; second++) {
      run(1)
      for (const goat of prey.goats) {
        if (goat.flying || goat.speed > 0.15) continue
        const lean = Math.acos(Math.cos(goat.pitch) * Math.cos(goat.roll))
        still.all++
        if (lean > 0.7) still.steep++
        if (goat.state === 'hide') worst = Math.max(worst, lean)
      }
    }
  }
  assert.ok(still.all > 1500, `${still.all}`)
  assert.ok(still.steep < still.all * 0.01, `${still.steep} of ${still.all}`)
  assert.ok(worst < 0.65, `${worst}`)
})

test('prey: a goat caught in the air by the fright runs and hides with the others', () => {
  const { prey, run } = field()
  let jumper = null
  run(60, () => {
    if (jumper) return
    jumper = prey.goats.find((goat) => goat.flying && !goat.cliff) ?? null
    if (jumper) prey.scare(230, -330, 90)
  })
  assert.ok(jumper)
  assert.notEqual(jumper.state, 'free')
})

test('prey: a goat that is let go, or forgotten in the air, falls and runs home', () => {
  const { prey, run } = field()
  const goat = prey.nearest(prey.x, prey.z, 60)
  prey.take(goat)
  run(1, (t) => prey.carry(goat, 178 + 12 * t, 92, -326, 0))
  run(0.2)
  assert.equal(goat.state, 'fall')
  assert.ok(Math.abs(goat.x - 192.4) < 0.5, `it keeps its way when he lets go: ${goat.x}`)
  run(5)
  assert.ok(Math.abs(goat.y - ground.height(goat.x, goat.z)) < 2)
  run(40)
  assert.equal(goat.state, 'free')
})

test('prey: a car crossing the herd never ends inside a goat', () => {
  const { prey, run, car } = field()
  run(2)
  let inside = 0
  for (const speed of [8, 16, 26]) {
    run(70 / speed, (t) => {
      car.position.x = 160 + t * speed
      car.position.z = -313
      car.position.y = ground.height(car.position.x, -313) + 0.6
      car.velocity.x = speed
      car.forward.x = 1
      car.forward.z = 0
      for (const goat of prey.goats) if (!goat.flying && Math.abs(goat.x - car.position.x) < 1.6 && Math.abs(goat.z - car.position.z) < 0.7) inside++
    })
  }
  assert.ok(inside < 12, `${inside}`)
})

test('prey: every stone that is drawn has the size the goats think it has', () => {
  const { kinds } = JSON.parse(fs.readFileSync(new URL('../public/assets/hunt/fleet.json', import.meta.url), 'utf8'))
  for (const [shape, { tall }] of Object.entries(SHAPES)) assert.ok(Math.abs(kinds[shape].marks.top[1] - tall) < 0.01, shape)
  for (const stone of STONES) {
    assert.ok(Number.isFinite(topOf(stone, ground)))
    assert.notEqual(ground.surface(stone.x, stone.z), 'asphalt')
    assert.ok(Math.hypot(stone.x - PEAK.x, stone.z - PEAK.z) > PEAK.radius)
  }
})
