import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import '../dev/dragoes.hook.mjs'

const { openWorld } = await import('../dev/dragoes.world.mjs')
const { ARENA, Clash, Traffic } = await import('../src/wings/beasts/clash.ts')
const { Track } = await import('../src/content/motion/track.ts')

const DT = 1 / 60
const { realm, car, studio, events, ground } = await openWorld()
const costa = JSON.parse(readFileSync(new URL('../public/assets/biomes/costa.json', import.meta.url), 'utf8'))

const hull = { v: { x: 0, y: 0, z: 0 }, w: { x: 0, y: 0, z: 0 }, linvel: () => ({ ...hull.v }), angvel: () => ({ ...hull.w }), setLinvel: (v) => (hull.v = v), setAngvel: (w) => (hull.w = w) }
const sail = (x, z) => {
  Object.assign(hull, { v: { x: 0, y: 0, z: 0 }, w: { x: 0, y: 0, z: 0 } })
  car.position.set(x, 0.4, z)
  car.afloat = true
  realm.joined.vehicle = { body: hull, ride: null }
}
const row = (goal, power) => {
  const { position } = car
  const away = Math.hypot(goal[0] - position.x, goal[1] - position.z) || 1
  for (const [k, d] of [['x', goal[0] - position.x], ['z', goal[1] - position.z]]) hull.v[k] += ((d / away) * power - hull.v[k]) * DT * 1.1
  hull.v.y += (-position.y * 6 - hull.v.y) * DT * 3
  position.x += hull.v.x * DT
  position.y += hull.v.y * DT
  position.z += hull.v.z * DT
}

test('the fight plays once from the omen to the draw without a jump', () => {
  const clash = new Clash(realm)
  const acts = []
  const off = events.on('dragon', ({ kin, act }) => acts.push(`${kin} ${act}`))
  sail(-75, 500)
  clash.start()
  const worst = { giant: 0, head: 0, fist: 0, ring: 0, near: 1e9, far: 0, cost: 0 }
  let old = null
  let time = 0
  while (clash.on && time < 120) {
    time += DT
    realm.update(DT, time)
    row([-75, 500], 0)
    const from = performance.now()
    clash.update(DT)
    worst.cost += performance.now() - from
    if (!clash.on) break
    const { fossa, marulho } = clash
    const gap = Math.hypot(fossa.x - marulho.x, fossa.z - marulho.z)
    worst.near = Math.min(worst.near, gap)
    worst.far = Math.max(worst.far, gap)
    for (const beast of [fossa, marulho]) worst.ring = Math.max(worst.ring, Math.hypot(beast.x - ARENA.x, beast.z - ARENA.z))
    const now = [[fossa.x, fossa.y, fossa.z], [marulho.x, marulho.y, marulho.z], ...marulho.heads.map(({ spot }) => [...spot]), ...fossa.fists.map((fist) => [...fist]), [...fossa.lamp]]
    if (old && time > 3.2) now.forEach((p, i) => {
      const pace = Math.hypot(p[0] - old[i][0], p[1] - old[i][1], p[2] - old[i][2]) / DT
      const key = i < 2 ? 'giant' : i < 7 ? 'head' : 'fist'
      worst[key] = Math.max(worst[key], pace)
    })
    old = now
  }
  off()
  console.log(time.toFixed(0), 's', JSON.stringify(worst, (_, v) => (typeof v === 'number' ? +v.toFixed(2) : v)), 'ms por quadro', (worst.cost / (time / DT)).toFixed(4))
  console.log([...new Set(acts)].join(', '))
  assert.ok(time > 80 && time < 90, 'one fight lasts its score')
  assert.ok(worst.giant < 34, 'no giant slides')
  assert.ok(worst.head < 80, 'no head jumps')
  assert.ok(worst.fist < 125, 'no fist jumps')
  assert.ok(worst.near > 30, 'they never stand inside one another')
  assert.ok(worst.ring < 62, 'they stay in their ring of sea')
  for (const act of ['fossa omen', 'fossa rise', 'marulho rise', 'fossa shove', 'marulho spout', 'fossa throw', 'marulho bite', 'marulho stone', 'fossa slam', 'fossa daze', 'marulho draw']) assert.ok(acts.includes(act), act)
  assert.ok(clash.wait > 500, 'the next one is ten minutes away')
})

test('a boat that rows into the fight is pushed about but never caught', () => {
  for (const [x, z] of [[-75, 500], [-185, 590], [-290, 470]]) {
    const clash = new Clash(realm)
    sail(x, z)
    clash.start()
    let time = 0
    let near = 1e9
    let fast = 0
    let inside = 0
    while (clash.on && time < 100) {
      time += DT
      realm.update(DT, time)
      row([ARENA.x, ARENA.z], 14)
      clash.update(DT)
      if (!clash.on) break
      const gap = Math.min(...[clash.fossa, clash.marulho].filter(({ y }) => y > -18).map((beast) => Math.hypot(car.position.x - beast.x, car.position.z - beast.z)), 1e9)
      near = Math.min(near, gap)
      if (gap < 26) inside += DT
      fast = Math.max(fast, Math.hypot(hull.v.x, hull.v.z))
    }
    const start = [car.position.x, car.position.z]
    for (let i = 0; i < 600; i++) {
      row([x, z], 14)
      clash.update(DT)
    }
    const freed = Math.hypot(car.position.x - x, car.position.z - z)
    console.log(`de ${x},${z}: perto ${near.toFixed(1)}, dentro ${inside.toFixed(1)} s, rapido ${fast.toFixed(1)}, fim ${start.map((v) => v.toFixed(0))}, volta ${freed.toFixed(0)}`)
    assert.ok(near > 17, 'the hull never enters a body')
    assert.ok(fast < 32, 'nothing throws the boat like a ball')
    assert.ok(freed < Math.hypot(start[0] - x, start[1] - z), 'the boat can leave')
  }
})

test('with the map open the fight goes on, and the sea leaves the boat alone', () => {
  const pushed = (paused, [x, z]) => {
    const clash = new Clash(realm)
    sail(x, z)
    realm.joined.paused = paused
    clash.start()
    let most = 0
    for (let time = 0; clash.on && time < 100; time += DT) {
      realm.update(DT, time)
      clash.update(DT)
      most = Math.max(most, Math.hypot(hull.v.x, hull.v.y, hull.v.z), Math.hypot(hull.w.x, hull.w.y, hull.w.z))
    }
    clash.stop()
    realm.joined.paused = false
    return most
  }
  for (const spot of [[ARENA.x, ARENA.z], [ARENA.x + 30, ARENA.z], [ARENA.x + 120, ARENA.z]]) {
    assert.ok(pushed(false, spot) > 2, `nothing reaches the boat at ${spot}`)
    assert.equal(pushed(true, spot), 0, `a still boat was pushed at ${spot}`)
  }
})

test('no ship of the coast sails through a fight', () => {
  const movers = costa.movers
  const traffic = new Traffic(movers)
  assert.ok(traffic.count > 0, 'the coast has ships')
  const close = movers.findIndex(({ name }) => name === 'navio do arco')
  assert.ok(close >= 0, 'the arch ship still exists')
  const route = new Track(movers[close].points, movers[close].closed)
  let least = 1e9
  const spot = [0, 0, 0]
  for (let d = 0; d < route.length; d += 2) {
    route.at(d, spot)
    least = Math.min(least, Math.hypot(spot[0] - ARENA.x, spot[2] - ARENA.z))
  }
  let open = 0
  for (let from = 0; from < 1200; from += 10) if (traffic.clear(ARENA.x, ARENA.z, 84, from, 84)) open++
  console.log('rota mais perto', least.toFixed(0), 'janela livre', ((open / 120) * 100).toFixed(0) + '%')
  assert.ok(open > 24, 'the fight still finds its moment')
})

test('it waits for the player and for a quiet sea', () => {
  const clash = new Clash(realm)
  sail(300, -300)
  for (let t = 0; t < 200; t += DT) clash.update(DT)
  assert.equal(clash.on, false, 'nobody is there to see it')
  sail(-75, 480)
  realm.fleet = { quarries: [{ id: 'x', x: -150, y: 0, z: 480, yaw: 0, vx: 0, vz: 0, radius: 8, mast: 12, sound: 1, hit() {} }] }
  for (let t = 0; t < 120; t += DT) clash.update(DT)
  assert.equal(clash.on, false, 'a ship of the hunters is in the way')
  realm.fleet = null
  for (let t = 0; t < 12; t += DT) clash.update(DT)
  assert.equal(clash.on, true)
  sail(600, -500)
  clash.update(DT)
  assert.equal(clash.on, false, 'it stops when the player is far')
})

test('the arena is deep and free of rock', () => {
  for (let i = 0; i < 48; i++) for (const r of [0, 20, 40, 60]) {
    const x = ARENA.x + Math.cos((i / 48) * Math.PI * 2) * r
    const z = ARENA.z + Math.sin((i / 48) * Math.PI * 2) * r
    assert.ok(ground.height(x, z) < -5, `${x.toFixed(0)},${z.toFixed(0)}`)
  }
  assert.ok(studio.stage)
})
