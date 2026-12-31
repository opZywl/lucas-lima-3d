import assert from 'node:assert/strict'
import test from 'node:test'
import '../dev/dragoes.hook.mjs'
import { openAir, pointsOf, readWays } from '../dev/voo.air.mjs'

globalThis.self ??= globalThis
const { Group, PerspectiveCamera } = await import('three/webgpu')
const { assets } = await import('../dev/dragoes.raster.mjs')
const { Route } = await import('../src/wings/sky/route.ts')
const { Stage } = await import('../src/skies/draw/stage.ts')
const { Crew } = await import('../src/skies/draw/crew.ts')
const { Fleet } = await import('../src/skies/brooms/fleet.ts')
const { Roost } = await import('../src/skies/owls/roost.ts')
const { Caravan } = await import('../src/skies/carpets/caravan.ts')

const CARPETS = ['rugs', 'market', 'scout', 'high']
const ways = readWays()
const air = await openAir()
const spots = pointsOf('perch').map((point) => ({ ...point, region: point.pack }))
const gapOf = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

const open = async () => {
  const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 4000)
  const parent = new Group()
  const stage = await Stage.open({ assets, camera, quality: { tier: 'high' } }, parent)
  const crew = await Crew.open({ assets, camera, quality: { tier: 'high' } }, parent, null)
  const said = []
  const scene = { car: { x: 193, y: 16, z: 5.4 }, pace: 0, eye: camera.position, train: null, gate: null, calm: false, here: null, say: (name) => said.push(name) }
  const roost = new Roost(spots, stage)
  const fleet = new Fleet(stage)
  const caravan = new Caravan(stage, {}, parent)
  const look = (x, y, z, to) => {
    camera.position.set(x, y, z)
    camera.lookAt(to.x, to.y, to.z)
    camera.updateMatrixWorld(true)
  }
  const paint = (dt) => {
    stage.begin()
    crew.begin()
    roost.paint(stage, null)
    fleet.paint(stage, crew, dt)
    caravan.paint(stage, crew, dt)
    crew.end()
    stage.end()
  }
  const step = (dt = 1 / 60) => {
    roost.update(dt, scene)
    fleet.update(dt, scene)
    caravan.update(dt, scene)
    paint(dt)
  }
  return { camera, stage, crew, scene, said, roost, fleet, caravan, look, paint, step }
}

test('the carpets keep to their own lanes, far from brooms and from the taxi', () => {
  const p = [0, 0, 0]
  const sample = (points, closed) => {
    const route = new Route(points, closed, 1)
    return Array.from({ length: Math.floor(route.length) }, (_, s) => [...route.at(s, p)])
  }
  const lanes = Object.fromEntries(CARPETS.map((name) => [name, sample(ways.ways[name].points, true)]))
  const others = [
    ...Object.entries(ways.ways).map(([name, { points }]) => [name, sample(points, true), 2.7]),
    ...Object.entries(ways.rides).map(([name, { points }]) => [name, sample(points, false), 5.6])
  ]
  for (const [name, lane] of Object.entries(lanes)) for (const [other, points, room] of others) {
    if (other === name) continue
    for (const a of lane) for (const b of points) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > room, `${name} meets ${other} at ${a.map(Math.round)}`)
  }
})

test('half an hour of carpets: all keep going, the empty one never loses its friends', async () => {
  const { caravan, scene } = await open()
  const { all, picnic, pup, sleeper, reader } = caravan
  const run = all.map(() => 0)
  const was = all.map(({ along }) => along)
  const moods = {}
  let far = 0
  let tight = Infinity
  let hits = 0
  for (let i = 0; i < 1800 * 20; i++) {
    const t = i / 20
    scene.car.x = 236 + 50 * Math.sin(t * 0.021)
    scene.car.z = 4 + 26 * Math.cos(t * 0.017)
    scene.car.y = air.ground.height(scene.car.x, scene.car.z) + 0.7
    if (i % 1100 === 0) caravan.horn(scene.car.x, scene.car.y, scene.car.z)
    if (i % 2300 === 0) caravan.boom(scene.car.x, scene.car.y, scene.car.z)
    caravan.update(1 / 20, scene)
    moods[pup.mood] = (moods[pup.mood] ?? 0) + 1
    far = Math.max(far, gapOf(picnic.rug, pup.self.rug))
    tight = Math.min(tight, gapOf(picnic.rug, pup.self.rug))
    assert.ok(gapOf(sleeper.rug, reader.rug) > 20, 'the reader caught up with the sleeper')
    all.forEach((floater, k) => {
      const { rug, route, along } = floater
      assert.ok(Number.isFinite(rug.x + rug.y + rug.z + rug.yaw + rug.pitch + rug.roll), `carpet ${k} is lost`)
      const moved = along - was[k]
      run[k] += moved < -route.length / 2 ? moved + route.length : moved
      was[k] = along
      if (i % 5 === 0 && !air.free(rug.x, rug.y, rug.z, 1.1)) hits++
    })
    if (i % 1200 === 1199) {
      run.forEach((metres, k) => assert.ok(metres > 40, `carpet ${k} flew only ${metres.toFixed(0)} m in a minute`))
      run.fill(0)
    }
  }
  assert.equal(hits, 0, `${hits} looks found a carpet inside something`)
  assert.ok(far < 22, `the empty carpet fell ${far.toFixed(1)} m behind`)
  assert.ok(tight > 3.9, `the empty carpet came within ${tight.toFixed(1)} m of the picnic`)
  assert.ok(moods.sniff > 200 && moods.dash > 40, `the empty carpet never plays: ${JSON.stringify(moods)}`)
})

test('the teapot serves every cup and never pours beside it', async () => {
  const { caravan, look, step } = await open()
  const { picnic } = caravan
  const [tea] = picnic.goods
  const cups = picnic.folk.filter(({ role }) => role === 'sip')
  const served = new Set()
  const pour = [0, 0, 0]
  let worst = 0
  for (let i = 0; i < 60 * 40; i++) {
    const { rug } = picnic
    look(rug.x + 5, rug.y + 2.5, rug.z + 5, rug)
    step()
    if (tea.flow < 0.9 || i < 60) continue
    const { cup } = cups[tea.who]
    tea.lip(pour)
    worst = Math.max(worst, Math.hypot(pour[0] - cup[0], pour[2] - cup[2]))
    assert.ok(pour[1] > cup[1] + 0.05, 'the spout is under the cup')
    served.add(tea.who)
  }
  assert.equal(served.size, cups.length)
  assert.ok(worst < 0.09, `the tea falls ${(worst * 100).toFixed(0)} cm beside the cup`)
})

test('beside every carpet the whole sky stays inside its budget', async () => {
  const { caravan, stage, crew, look, step } = await open()
  for (const floater of caravan.all) {
    let most = 0
    let draws = 0
    for (let i = 0; i < 90; i++) {
      const { rug } = floater
      look(rug.x + 4, rug.y + 2.2, rug.z + 5, rug)
      step()
      const cloths = caravan.all.filter(({ rug }) => rug.group.visible && stage.sight.sees(rug.x, rug.y, rug.z, 2.5))
      most = Math.max(most, stage.flock.chunks * 32 + crew.crowd.triangles + cloths.reduce((sum, { rug: { near, far } }) => sum + (near.visible ? near : far).geometry.index.count / 3, 0))
      draws = Math.max(draws, cloths.length + 2)
    }
    assert.ok(most < 45000, `${most} triangles beside ${floater.load.weave}`)
    assert.ok(draws <= 8, `${draws} draws beside ${floater.load.weave}`)
  }
})

test('a frame of carpets leaves no rubbish', async () => {
  const { caravan, look, paint, scene } = await open()
  const frame = () => {
    const { rug } = caravan.picnic
    look(rug.x + 5, rug.y + 2.5, rug.z + 5, rug)
    caravan.update(1 / 60, scene)
    void paint
  }
  for (let i = 0; i < 6000; i++) frame()
  const rubbish = Array.from({ length: 5 }, () => {
    globalThis.gc?.()
    const before = process.memoryUsage().heapUsed
    for (let i = 0; i < 300; i++) frame()
    return (process.memoryUsage().heapUsed - before) / 300
  })
  const each = rubbish.sort((a, b) => a - b)[2]
  assert.ok(each < 9000, `${each.toFixed(0)} bytes per frame`)
})
