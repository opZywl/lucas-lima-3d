import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import test from 'node:test'
import '../dev/dragoes.hook.mjs'
import { inside, openAir, pointsOf, readWays, signature } from '../dev/voo.air.mjs'

globalThis.self ??= globalThis
const { Group, PerspectiveCamera } = await import('three/webgpu')
const { assets } = await import('../dev/dragoes.raster.mjs')
const { Route } = await import('../src/wings/sky/route.ts')
const { Mode } = await import('../src/wings/birds/bird.ts')
const { Stage } = await import('../src/skies/draw/stage.ts')
const { Crew } = await import('../src/skies/draw/crew.ts')
const { Fleet } = await import('../src/skies/brooms/fleet.ts')
const { Roost } = await import('../src/skies/owls/roost.ts')
const { Line } = await import('../src/rails/line.ts')
const { LENGTH, Timetable } = await import('../src/rails/timetable.ts')

const BAKE = 'run: node --experimental-strip-types --no-warnings dev/voo.field.mjs'
const V = [187.9, 19.3, -0.7]
const LOOK = [0.643, 0.12, 0.766]
const ways = readWays()
const air = await openAir()
const spots = pointsOf('perch').map((point) => ({ ...point, region: point.pack }))
const line = new Line(air.layout.rails[0].points)
const CROSS = 539.8

const open = async () => {
  const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 4000)
  camera.position.set(...V)
  camera.lookAt(V[0] + LOOK[0] * 100, V[1] + LOOK[1] * 100, V[2] + LOOK[2] * 100)
  camera.updateMatrixWorld(true)
  const parent = new Group()
  const ctx = { assets, camera, quality: { tier: 'high' } }
  const stage = await Stage.open(ctx, parent)
  const crew = await Crew.open(ctx, parent, null)
  const gate = { x: 0, y: 0, z: 0, shut: false }
  line.at(CROSS, gate, 0, 0)
  const table = new Timetable(line)
  const scene = { car: { x: 193, y: 16, z: 5.4 }, pace: 0, eye: camera.position, train: null, gate, calm: false, here: null, say: () => false }
  const roost = new Roost(spots, stage)
  const fleet = new Fleet(stage)
  const step = (dt = 1 / 60, draw = true) => {
    table.advance(dt)
    gate.shut = line.ahead(CROSS, table.s) < LENGTH + 3 || table.due(CROSS) < 7
    roost.update(dt, scene)
    fleet.update(dt, scene)
    if (!draw) return
    stage.begin()
    crew.begin()
    roost.paint(stage, scene.here)
    fleet.paint(stage, crew, dt)
    crew.end()
    stage.end()
  }
  return { camera, stage, crew, scene, gate, roost, fleet, step }
}

test('the ways of the sky were made for the packs of today', () => {
  assert.equal(ways.made, signature(), `the perches, docks or chimneys moved, ${BAKE}`)
})

test('nothing stands in the way of a broom or of a patrol owl', () => {
  const p = [0, 0, 0]
  for (const [name, { room, points }] of Object.entries(ways.ways)) {
    const route = new Route(points, true, 1)
    for (let s = 0; s < route.length; s += 1) {
      route.at(s, p)
      assert.ok(air.free(p[0], p[1], p[2], room - 0.25), `${name} hits something at ${p.map(Math.round)}, ${BAKE}`)
      assert.ok(!inside(air.woods, p[0], p[2]), `${name} enters the forest at ${p.map(Math.round)}`)
    }
  }
})

test('most owls have somewhere to fly to and the way is free', () => {
  const start = new Set(ways.links.map(([from]) => from))
  assert.ok(start.size >= ways.perches.length * 0.85, `only ${start.size} of ${ways.perches.length} perches have a way out`)
  const p = [0, 0, 0]
  for (const [from, to, ...flat] of ways.links) {
    const [a, b] = [from, to].map((i) => ways.perches[i])
    const points = [[a[1], a[2] + 0.7, a[3]], ...Array.from({ length: flat.length / 3 }, (_, i) => flat.slice(i * 3, i * 3 + 3)), [b[1], b[2] + 0.7, b[3]]]
    const route = new Route(points, false, 1)
    for (let s = 3; s < route.length - 3; s += 1) {
      route.at(s, p)
      assert.ok(air.free(p[0], p[1], p[2], 0.4, 31, 0.4), `owl from ${from} to ${to} hits something at ${p.map(Math.round)}, ${BAKE}`)
    }
  }
})

test('from the arrival at least three fliers cross the picture at any second', async () => {
  const { stage, roost, fleet, step } = await open()
  let least = 99
  for (let i = 0; i < 600 * 20; i++) {
    step(1 / 20, i % 20 === 0)
    if (i % 20) continue
    const seen = [...roost.all.filter(({ owl }) => owl.mode !== Mode.Perched).map(({ owl }) => owl), ...fleet.riders].filter(({ x, y, z }) => stage.sight.sees(x, y, z, 0)).length
    least = Math.min(least, seen)
  }
  assert.ok(least >= 3, `only ${least} in the picture`)
})

test('half an hour of sky: nobody stops, nobody leaves the free air, nobody is lost', async () => {
  const { roost, fleet, scene, step } = await open()
  const run = fleet.riders.map(() => 0)
  const was = fleet.riders.map(({ along }) => along)
  const polite = new Set()
  let hits = 0
  let looked = 0
  let trips = 0
  const away = new Map()
  for (let i = 0; i < 1800 * 20; i++) {
    const t = i / 20
    scene.car.x = 193 + 60 * Math.sin(t * 0.021)
    scene.car.z = -20 + 60 * Math.cos(t * 0.017)
    scene.car.y = air.ground.height(scene.car.x, scene.car.z) + 0.7
    if (i % 1200 === 0) roost.horn(scene.car.x, scene.car.y, scene.car.z), fleet.horn(scene.car.x, scene.car.y, scene.car.z)
    step(1 / 20, false)
    fleet.riders.forEach((rider, k) => {
      const moved = rider.along - was[k]
      run[k] += moved < -rider.route.length / 2 ? moved + rider.route.length : moved
      was[k] = rider.along
      if (rider.hold < 1) polite.add(k)
    })
    if (i % 400 === 399) {
      run.forEach((far, k) => assert.ok(far > 8 || polite.has(k), `rider ${k} (${fleet.riders[k].role}) flew only ${far.toFixed(1)} m in 20 s at minute ${(t / 60).toFixed(1)}`))
      run.fill(0)
      polite.clear()
    }
    if (i % 7 === 0) for (const { x, y, z } of fleet.riders) {
      looked++
      if (!air.free(x, y, z, 0.45)) hits++
    }
    roost.all.forEach((dweller, k) => {
      const { owl, route, loop } = dweller
      assert.ok(Number.isFinite(owl.x + owl.y + owl.z + owl.yaw + owl.pitch), `owl ${k} is lost`)
      if (loop) return
      if (route && !away.has(k)) away.set(k, t)
      if (!route && away.delete(k)) trips++
      assert.ok(!route || t - away.get(k) < 45, `owl ${k} never arrives`)
    })
  }
  assert.ok(hits / looked < 0.002, `${hits} of ${looked} looks found a rider inside something`)
  assert.ok(trips > 60, `only ${trips} owl trips in half an hour`)
  const taken = roost.seats.filter((seat) => seat.taken).length
  const owned = roost.all.filter(({ loop }) => !loop).length
  assert.ok(taken <= owned + 6, `${taken} seats taken by ${owned} owls`)
})

test('commuters wait for the train like good neighbours', async () => {
  const { fleet, gate, step } = await open()
  const street = fleet.riders.filter(({ way }) => way === 'out' || way === 'home')
  assert.equal(street.length, 2)
  let shut = 0
  let waits = 0
  for (let i = 0; i < 1800 * 20; i++) {
    step(1 / 20, false)
    shut = gate.shut ? shut + 1 / 20 : 0
    for (const rider of street) {
      if (rider.hold < 1 && rider.speed < 0.3) waits++
      if (shut > 4) assert.ok(Math.hypot(rider.x - gate.x, rider.z - gate.z) > 4, `a commuter crosses ${shut.toFixed(1)} s after the bell`)
    }
  }
  assert.ok(waits > 200, `only ${waits / 20} s of waiting in half an hour`)
})

test('one draw for owls and brooms, one for people, inside the budget', async () => {
  const { stage, crew, step } = await open()
  let most = 0
  for (let i = 0; i < 40 * 60; i++) {
    step()
    most = Math.max(most, stage.flock.chunks * 32 + crew.crowd.triangles)
  }
  assert.ok(most < 45000, `${most} triangles from the arrival`)
  assert.ok(stage.board.rows >= 76)
  const size = statSync(new URL('../public/assets/skies/flock.bin', import.meta.url)).size
  assert.ok(size < 800e3, `${size} bytes of models`)
  const meta = JSON.parse(readFileSync(new URL('../public/assets/skies/flock.json', import.meta.url)))
  assert.ok(Object.keys(meta.species).length >= 11)
})

test('a frame of sky leaves no rubbish', async () => {
  const { step } = await open()
  for (let i = 0; i < 4000; i++) step()
  const rubbish = Array.from({ length: 5 }, () => {
    globalThis.gc?.()
    const before = process.memoryUsage().heapUsed
    for (let i = 0; i < 300; i++) step()
    return (process.memoryUsage().heapUsed - before) / 300
  })
  const each = rubbish.sort((a, b) => a - b)[2]
  assert.ok(each < 23000, `${each.toFixed(0)} bytes per frame`)
})
