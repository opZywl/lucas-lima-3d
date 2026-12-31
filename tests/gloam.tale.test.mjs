import test from 'node:test'
import assert from 'node:assert/strict'
import { cast, live, park } from '../dev/mata.fuga.mjs'
import { drive, forest } from '../dev/mata.ronda.mjs'
import { breath } from '../dev/mata.palmo.mjs'
import { filmed, YARD } from '../dev/mata.camera.mjs'

const DT = 1 / 60
const DEN = { x: 223, z: -176 }
const way = { x: 0, z: 0, yaw: 0 }

const lane = (s, dir = 1, off = 0) => {
  const { x, z, yaw } = forest.road.at(s, way)
  return [x + Math.cos(yaw) * off, z - Math.sin(yaw) * off, dir > 0 ? yaw : yaw + Math.PI]
}

const beside = (car, { x, z }) => {
  const a = Math.abs((x - car.x) * car.fx + (z - car.z) * car.fz) - 2.1
  const b = Math.abs((z - car.z) * car.fx - (x - car.x) * car.fz) - 1.05
  return Math.max(a, b)
}

function watcher({ dog, wolf, car, tale, den }) {
  const seen = { scenes: [], slide: 0, tight: 9, near: 9, wolf: 9, deep: 99, jump: 0, stretch: 0, reach: 0, lost: 0 }
  const paws = [dog, wolf].map(({ quad }) => ({ quad, x: quad.x, z: quad.z, at: new Float32Array(12) }))
  let scene = tale.scene
  let fast = false
  return {
    seen,
    look() {
      if (tale.scene !== scene) seen.scenes.push((scene = tale.scene))
      for (const own of paws) {
        const { quad, at } = own
        const { gait } = quad
        const moved = Math.hypot(quad.x - own.x, quad.z - own.z)
        const told = own === paws[0] || wolf.veil < 0.9
        if (told && own === paws[0]) seen.jump = Math.max(seen.jump, moved)
        for (let i = 0; i < 4; i++) {
          if (told && moved < 1 && !gait.air[i] && at[i * 3 + 1] === gait.y[i]) seen.slide = Math.max(seen.slide, Math.hypot(gait.x[i] - at[i * 3], gait.z[i] - at[i * 3 + 2]))
          at[i * 3] = gait.x[i]
          at[i * 3 + 1] = gait.y[i]
          at[i * 3 + 2] = gait.z[i]
        }
        own.x = quad.x
        own.z = quad.z
      }
      const { chain } = dog
      if (!chain.loose) {
        seen.stretch = Math.max(seen.stretch, chain.pull)
        seen.reach = Math.max(seen.reach, Math.hypot(dog.hook[0] - den.stone.x, dog.hook[2] - den.stone.z))
      }
      if (tale.on && chain.loose && !dog.hop.on) {
        if (car.speed < 1 && !fast) seen.near = Math.min(seen.near, beside(car, dog))
        if (Math.hypot(dog.x - den.center.x, dog.z - den.center.z) > den.room) seen.tight = Math.min(seen.tight, forest.burrow.room(dog.x, dog.z))
        seen.lost = Math.max(seen.lost, Math.abs(forest.road.near(dog.x, dog.z).off) - 5.6)
      }
      fast = car.speed > 1
      if (wolf.act === 'told' && !wolf.leap.on && wolf.veil < 0.9) {
        if (car.speed < 1) seen.wolf = Math.min(seen.wolf, beside(car, wolf.quad))
        seen.deep = Math.min(seen.deep, Math.hypot(wolf.quad.x - DEN.x, wolf.quad.z - DEN.z))
      }
    }
  }
}

function escape(place, kind, seed) {
  const all = cast(seed)
  const { dog, wolf, car, tale, heard } = all
  for (let i = 0; i < 240; i++) {
    park(car, ...place)
    live(all, DT)
  }
  heard.length = 0
  const eye = watcher(all)
  const began = tale.start(kind)
  let t = 0
  while (t < 90 && (tale.on || wolf.here)) {
    park(car, ...place)
    live(all, DT)
    eye.look()
    t += DT
  }
  return { ...eye.seen, began, t, dog, heard: heard.map(({ name }) => name) }
}

function home(name, { dog, scenes, t }) {
  const { stone, reach } = dog.den
  assert.ok(!dog.chain.loose && dog.tether, `${name}: the chain is off`)
  assert.ok(Math.hypot(dog.x - stone.x, dog.z - stone.z) < reach - 2, `${name}: he is not home`)
  assert.ok(scenes.includes('lock') && scenes.includes('sulk'), `${name}: did not come back on his own feet, ${scenes.join(' ')}`)
  assert.ok(t < 60, `${name}: took ${t.toFixed(0)} s`)
}

function clean(name, { slide, tight, near, wolf, deep, jump, stretch, reach }) {
  assert.ok(reach < 14, `${name}: ${reach.toFixed(2)} m from the stone on the chain`)
  assert.ok(slide < 0.03, `${name}: a paw slid ${slide.toFixed(3)} m`)
  assert.ok(tight > 1.15, `${name}: ${tight.toFixed(2)} m from a trunk`)
  assert.ok(near > 1.2, `${name}: his middle came to ${near.toFixed(2)} m from the car`)
  assert.ok(wolf > 0.7, `${name}: the wolf came to ${wolf.toFixed(2)} m from the car`)
  assert.ok(deep > 12, `${name}: the wolf went into the den, ${deep.toFixed(1)} m`)
  assert.ok(jump < 0.6, `${name}: he jumped ${jump.toFixed(2)} m in one frame`)
  assert.ok(stretch < 0.12, `${name}: the chain grew ${stretch.toFixed(3)}`)
}

const PLACES = {
  'in front of the den': [232, -172, 1.57],
  'inside the den': [226, -170, 0.9],
  'before the den': lane(130),
  'in the bend': lane(146),
  'beside the sign': lane(156, 1, 2.6),
  'past the door': lane(164),
  'coming back': lane(178, -1),
  'far up the road': lane(190, -1)
}

const SOME = { eyes: ['in front of the den', 'in the bend', 'coming back'], deaf: ['inside the den', 'before the den', 'past the door'] }

for (const kind of ['bite', 'eyes', 'deaf']) {
  test(`the escape, ${kind}: from every place where a car may stand he ends at home, on the chain, on his own feet`, () => {
    for (const [name, place] of Object.entries(PLACES)) {
      if (SOME[kind] && !SOME[kind].includes(name)) continue
      const run = escape(place, kind, 5)
      assert.ok(run.began, `${name}: did not begin`)
      home(name, run)
      clean(name, run)
      const bitten = run.heard.includes('wolfSnap')
      assert.equal(bitten, kind !== 'eyes', `${name}: wolfSnap ${bitten}`)
      assert.ok(run.heard.includes(kind === 'eyes' ? 'howlFar' : 'howl'), `${name}: no howl`)
      if (bitten) assert.equal(run.heard.filter((sound) => sound === 'barkFinally').length, kind === 'deaf' ? 0 : 1, `${name}: finally ${kind === 'deaf' ? 'woke up' : 'did not yelp'}`)
    }
  })
}

test('a car in his door sends him out by another way, a car deep in the den keeps him company', () => {
  const run = escape([236, -174, 1.4], 'bite', 5)
  assert.equal(run.began, true)
  assert.ok(!run.dog.chain.loose)
  const all = cast(5)
  const { car, tale } = all
  for (let i = 0; i < 60 * 80; i++) {
    park(car, 228, -176, 1.57)
    live(all, DT)
    assert.ok(!tale.on)
  }
})

test('a car that drives through the escape gets the whole scene and nobody is touched', () => {
  for (const speed of [7, 11]) {
    const all = cast(5)
    const { dog, wolf, car, tale } = all
    const eye = watcher(all)
    let s = 60
    let near = 99
    let started = false
    for (let t = 0; t < 90 && (!started || tale.on || wolf.here); t += DT) {
      const gap = tale.on && dog.chain.loose ? Math.hypot(dog.x - car.x, dog.z - car.z) : 99
      s += Math.min(speed, Math.max(0, (gap - 14) * 1.2)) * DT
      drive(car, Math.min(s, 232), DT)
      if (!started && (161 - s) / speed < 7) started = tale.start('bite', true)
      live(all, DT)
      eye.look()
      if (tale.on && dog.chain.loose) near = Math.min(near, beside(car, dog))
    }
    home(`at ${speed} m/s`, { ...eye.seen, dog, t: 0 })
    assert.ok(eye.seen.slide < 0.03 && eye.seen.jump < 0.6, `at ${speed} m/s: slid ${eye.seen.slide}, jumped ${eye.seen.jump}`)
    assert.ok(near > 1.2, `at ${speed} m/s: ${near.toFixed(2)} m from the car`)
  }
})

test('when the visitor drives far away in the middle of it the dog is at home on the chain at once', () => {
  const all = cast(5)
  const { dog, wolf, car, tale } = all
  for (let i = 0; i < 240; i++) {
    park(car, ...lane(130))
    live(all, DT)
  }
  tale.start('bite')
  for (let i = 0; i < 60 * 17; i++) {
    park(car, ...lane(130))
    live(all, DT)
  }
  assert.ok(dog.chain.loose, 'he should be out by now')
  for (let i = 0; i < 60; i++) {
    park(car, 0, 0, 0)
    live(all, DT)
  }
  assert.equal(tale.on, false)
  assert.ok(!dog.chain.loose && dog.tether && !wolf.told)
})

test('no escape begins while something else happens in the world', () => {
  const all = cast(5)
  const { car, tale, hands } = all
  hands.busy = () => true
  for (let i = 0; i < 60 * 60; i++) {
    park(car, 232, -172, 1.57)
    live(all, DT)
    assert.ok(!tale.on)
  }
  hands.busy = () => false
  let t = 0
  for (; t < 120 && !tale.on; t += DT) {
    park(car, 232, -172, 1.57)
    live(all, DT)
  }
  assert.ok(tale.on, 'he should leave as soon as the world is calm')
})

test('a quarter of an hour in front of the den: an escape every two to four minutes, the chain holds in between, nobody is ever stuck', () => {
  const all = cast(8)
  const { dog, wolf, car, tale } = all
  const eye = watcher(all)
  const begun = []
  const places = [lane(130), lane(152), lane(164), [232, -172, 1.57], lane(178, -1)]
  let on = false
  let act = ''
  let since = 0
  let longest = ['', 0]
  for (let t = 0; t < 960; t += DT) {
    const still = t % 75 < 60
    const place = places[Math.floor(t / 75) % places.length]
    if (still) park(car, ...place)
    else {
      const from = forest.road.near(place[0], place[1]).s
      drive(car, Math.min(205, from + (t % 75) - 60), DT)
      car.speed = 3
    }
    live(all, DT)
    eye.look()
    if (tale.on !== on) {
      on = tale.on
      if (on) begun.push(t)
      else assert.ok(!dog.chain.loose && dog.tether, `loose at ${t.toFixed(0)} s`)
    }
    const now = `${dog.act} ${tale.scene}`
    if (now !== act) {
      act = now
      since = t
    } else if (!act.startsWith('flop') && !act.startsWith('watch') && !act.startsWith('sleep') && t - since > longest[1]) longest = [act, t - since]
    assert.ok(tale.on || !dog.chain.loose, `loose without a tale at ${t.toFixed(0)} s`)
  }
  assert.ok(begun.length >= 3, `only ${begun.length} escapes: ${begun.map((t) => t.toFixed(0)).join(' ')}`)
  const gaps = begun.slice(1).map((t, i) => t - begun[i])
  assert.ok(Math.min(...gaps) > 110, `too often: ${gaps.map((t) => t.toFixed(0)).join(' ')}`)
  assert.ok(longest[1] < 32, `${longest[1].toFixed(0)} s in ${longest[0]}`)
  assert.ok(eye.seen.slide < 0.03, `slid ${eye.seen.slide}`)
  assert.ok(eye.seen.reach < 14, `${eye.seen.reach.toFixed(2)} m from the stone on the chain`)
  assert.ok(eye.seen.stretch < 0.15, `the chain grew ${eye.seen.stretch}`)
  assert.ok(!wolf.told || tale.on)
})

test('a palm of air between the wolf and every one of the three heads until he bites', () => {
  for (const [x, z, yaw] of [lane(130), lane(186), [232, -172, 1.57]]) {
    const all = cast(5)
    const { wolf, car, tale } = all
    for (let i = 0; i < 240; i++) {
      park(car, x, z, yaw)
      live(all, DT)
    }
    assert.ok(tale.start('bite'))
    let least = 99
    let hit = 99
    for (let i = 0; i < 60 * 50 && tale.on; i++) {
      park(car, x, z, yaw)
      live(all, DT)
      if (i % 4 || wolf.act !== 'told' || wolf.leap.on) continue
      if (tale.part === 'bite') hit = Math.min(hit, breath(all, ['body']).body)
      else if (tale.scene === 'stare' || tale.scene === 'pass') least = Math.min(least, ...Object.values(breath(all)))
    }
    assert.ok(least > 0.22, `${x.toFixed(0)},${z.toFixed(0)}: ${least.toFixed(2)} m`)
    assert.ok(hit < 0.2, `${x.toFixed(0)},${z.toFixed(0)}: the bite misses by ${hit.toFixed(2)} m`)
  }
})

test('wherever a car stands, its camera sees the two of them and the dog never runs into it', () => {
  const places = [...YARD.filter(([x]) => x > 230).filter((_, i) => i % 2 === 0), ...[110, 146, 170, 194].map((s) => lane(s))]
  for (const [x, z, yaw] of places) {
    const { begun, both, show, gap, gapAt, home } = filmed(x, z, yaw)
    const name = `${x.toFixed(0)},${z.toFixed(0)}`
    assert.ok(begun, `${name}: he never leaves`)
    assert.ok(both > show * 0.8, `${name}: ${Math.round((100 * both) / show)}% of the scene is seen`)
    assert.ok(gap > -0.35, `${name}: ${gap.toFixed(2)} m into the car, ${gapAt}`)
    assert.equal(home, 'preso', name)
  }
})
