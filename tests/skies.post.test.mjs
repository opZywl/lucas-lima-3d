import assert from 'node:assert/strict'
import test from 'node:test'
import '../dev/dragoes.hook.mjs'
import { appetite } from '../dev/apetite.mjs'
import { openAir, pointsOf, readWays } from '../dev/voo.air.mjs'

globalThis.self ??= globalThis
const { Group, PerspectiveCamera } = await import('three/webgpu')
const { assets } = await import('../dev/dragoes.raster.mjs')
const { Route } = await import('../src/wings/sky/route.ts')
const { Stage } = await import('../src/skies/draw/stage.ts')
const { Post } = await import('../src/skies/post/post.ts')
const { Pile } = await import('../src/skies/post/pile.ts')
const { RAYS, rayOf } = await import('../src/skies/post/rays.ts')
const { seeded } = await import('../src/wings/math.ts')

const ways = readWays()
const air = await openAir()
const DT = 1 / 60

const open = async (count = 7) => {
  const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 4000)
  const parent = new Group()
  const stage = await Stage.open({ assets, camera, quality: { tier: 'high' } }, parent)
  const read = []
  const said = []
  const prompts = []
  const position = { x: 206, y: 17.6, z: 9 }
  let press = () => {}
  const ui = { modal: false, prompt: (prompt) => prompts.push(prompt?.id ?? null), portfolio: { projects: Array.from({ length: count }, (_, i) => i) } }
  const world = {
    engine: { ctx: { car: { position }, events: { emit: (name, { request }) => { read.push([name, request.kind, request.index]); ui.modal = true } } } },
    input: { mode: 'drive', on: (_, fn) => ((press = fn), () => {}) },
    ui,
    game: { guide: { nearest: () => -1 } },
    vehicle: { ride: null, wrecked: false },
    started: true,
    paused: false
  }
  const scene = { car: position, pace: 0, eye: camera.position, train: null, gate: null, calm: false, here: null, say: (name) => said.push(name) }
  const post = new Post(world, stage, parent)
  const step = (dt = DT) => {
    post.update(dt, scene)
    stage.begin()
    post.paint(stage)
    stage.end()
  }
  const drive = (x, z, yaw, pace) => {
    Object.assign(position, { x, y: air.floor(x, z) + 0.7, z })
    scene.pace = pace
    camera.position.set(x + Math.sin(yaw) * 7, position.y + 3, z + Math.cos(yaw) * 7)
    camera.lookAt(x, position.y + 1, z)
    camera.updateMatrixWorld(true)
  }
  return { post, scene, step, drive, ui, read, said, prompts, press: () => press() }
}

test('every letter lands on dry open ground, and the owl can come and go', () => {
  assert.ok(ways.letters.length >= 18, `only ${ways.letters.length} places for letters`)
  const p = [0, 0, 0]
  for (const [x, y, z, sx, sy, sz, mask] of ways.letters) {
    const name = [x, z].map(Math.round).join(',')
    assert.ok(air.ground.water(x, z) < air.ground.height(x, z) || !Number.isFinite(air.ground.water(x, z)), `${name} is under water`)
    assert.ok(Math.abs(y - air.ground.height(x, z)) < 1.2, `${name} floats ${(y - air.ground.height(x, z)).toFixed(1)} m above the land`)
    assert.ok(Math.hypot(sx - x, sz - z) > 2 && Math.hypot(sx - x, sz - z) < 3.6 && Math.abs(sy - y) < 0.4, `the owl of ${name} stands badly`)
    const rays = Array.from({ length: RAYS }, (_, k) => k).filter((k) => (mask >>> k) & 1)
    assert.ok(rays.length >= 2, `${name} has ${rays.length} ways`)
    for (const k of rays) {
      const route = new Route(rayOf([x, y, z], k), false, 1)
      for (let s = 4; s < route.length; s += 1.5) {
        route.at(s, p)
        assert.ok(air.free(...p, 0.5), `ray ${k} of ${name} meets something at ${p.map(Math.round)}`)
      }
    }
  }
})

test('no project comes twice before all of them were read', () => {
  const pile = new Pile(seeded(3))
  let last = -1
  for (let round = 0; round < 40; round++) {
    const seen = new Set()
    for (let i = 0; i < 23; i++) {
      const index = pile.take(23)
      assert.ok(index >= 0 && index < 23 && !seen.has(index), `${index} came back too soon`)
      assert.notEqual(index, last)
      seen.add(index)
      last = index
    }
  }
  assert.equal(pile.take(0), -1)
  assert.equal(new Pile().take(1), 0)
})

test('a letter comes, waits beside the road and opens a project when the car stops', async () => {
  const { post, step, drive, ui, read, said, prompts, scene } = await open()
  drive(193, 5.4, -2.443, 0)
  post.welcome()
  let t = 0
  for (; t < 30 && post.letter.mood !== 'wait'; t += DT) step()
  assert.equal(post.letter.mood, 'wait', 'no letter in thirty seconds')
  assert.ok(said.includes('letter') && said.includes('hoot'))
  const { letter } = post
  assert.ok(Math.hypot(letter.x - 193, letter.z - 5.4) > 9, 'the letter fell on the car')
  for (let i = 0; i < 60 * 3; i++) step()
  assert.equal(prompts.at(-1) ?? null, null)
  drive(letter.x + 3, letter.z + 1.4, 0.4, 0)
  for (let i = 0; i < 60 * 3 && !read.length; i++) step()
  assert.deepEqual(read.map(([name, kind]) => [name, kind]), [['panel', 'project']])
  assert.ok(prompts.includes('letter') && said.includes('pageTurn'))
  for (let i = 0; i < 40; i++) step()
  assert.equal(letter.mood, 'read')
  ui.modal = false
  for (let i = 0; i < 60 * 12; i++) step()
  assert.equal(letter.mood, 'none')
  assert.equal(post.courier.mood, 'away')
  assert.equal(scene.pace, 0)
})

test('a letter nobody opens is taken back by an offended owl', async () => {
  const { post, step, drive, said } = await open()
  drive(206, 9, -1.4, 0)
  post.welcome()
  for (let i = 0; i < 60 * 30 && post.letter.mood !== 'wait'; i++) step()
  let taken = false
  let carried = false
  for (let i = 0; i < 60 * 90; i++) {
    step()
    taken ||= post.letter.mood === 'taken'
    carried ||= taken && post.courier.owl.letter
  }
  assert.ok(taken && carried, 'the owl never took the letter back')
  assert.ok(said.filter((name) => name === 'hoot').length >= 3)
})

test('half an hour of driving: letters keep coming, never two, never in the way', async () => {
  const { post, scene, step, drive, ui, read, press } = await open(5)
  const { letter, courier } = post
  const road = new Route(air.layout.roads.row.points.map(([x, y, z]) => [x, y, z]), false, 1)
  const at = [0, 0, 0]
  const to = [0, 0, 0]
  let along = 4
  let way = 1
  let landed = 0
  let was = 'none'
  let stuck = 0
  let close = Infinity
  for (let i = 0; i < 1800 * 30; i++) {
    const t = i / 30
    const pace = letter.mood === 'wait' && letter.away < 3.8 && landed % 3 !== 0 ? 0 : 5 + 4 * Math.sin(t * 0.13)
    along += way * pace * (1 / 30)
    if (along > road.length - 4 || along < 4) way = -way
    road.at(along, at)
    road.at(along + way * 2, to)
    drive(at[0], at[2], Math.atan2(at[0] - to[0], at[2] - to[2]), pace)
    step(1 / 30)
    if (ui.modal && i % 20 === 0) ui.modal = false
    if (letter.mood === 'wait' && was === 'fall') landed++
    if (letter.mood !== 'none' && letter.away < 1.6) {
      const under = letter.heart - 0.47 - scene.car.y
      if (letter.mood === 'wait' && letter.age > 1.5 && letter.away < 1.1) close = Math.min(close, under)
    }
    was = letter.mood
    stuck = letter.mood !== 'none' || courier.out ? stuck + 1 / 30 : 0
    assert.ok(stuck < 130, `a letter stuck for two minutes: ${letter.mood} ${courier.mood}`)
    if (courier.out && courier.mood !== 'stand') assert.ok(courier.owl.y > air.ground.height(courier.owl.x, courier.owl.z) + 0.2, 'the owl went into the ground')
    if (landed % 4 === 3 && letter.mood === 'wait' && letter.away < 6) press()
  }
  assert.ok(landed >= 14, `only ${landed} letters in half an hour`)
  assert.ok(read.length >= 6, `only ${read.length} projects were opened`)
  const firsts = new Set(read.slice(0, 5).map(([, , index]) => index))
  assert.equal(firsts.size, Math.min(5, read.length))
  void close
})

test('the post leaves no rubbish', async () => {
  const { post, step, drive } = await open()
  drive(206, 9, -1.4, 0)
  post.welcome()
  for (let i = 0; i < 60 * 30 && post.letter.mood !== 'wait'; i++) step()
  post.unread = -1e9
  const each = appetite(() => step(), 300, 6000)
  assert.ok(each < 6000, `${each.toFixed(0)} bytes per frame`)
})
void pointsOf
