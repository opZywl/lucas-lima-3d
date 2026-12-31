import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const { BOX, gap, openAll, wander } = await import('../dev/dragoes.mystic.mjs')
const { Driver, follow, layout, seededDice } = await import('../dev/dragoes.world.mjs')
const { around, closed, crosses, fence, MARGIN, MYSTIC, outside } = await import('../src/wings/closed.ts')
const { Route } = await import('../src/wings/sky/route.ts')

const MINUTES = Number(process.env.MINUTOS ?? 0)
const SEED = Number(process.env.SEMENTE ?? 4)
const DT = 1 / 60
const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url)))
const { roads } = layout
const world = await openAll({ seed: SEED })
const { breu, trio, realm, car, camera, events, birds } = world

const zero = (found, where) => {
  for (const [kin, { box, near, at }] of Object.entries(found.kinds)) assert.equal(box, 0, `${where}: ${kin} spent ${box.toFixed(1)} s inside, ${near.toFixed(0)} m, ${at}`)
  assert.equal(found.kinds.breu?.margin ?? 0, 0, `${where}: Breu came within ${found.kinds.breu?.near.toFixed(0)} m, ${found.kinds.breu?.at}`)
  assert.ok(found.ships > 100, `${where}: a ship came within ${found.ships.toFixed(0)} m`)
}

test('the closed sky is the box of the new land and 25 m more, at every height', () => {
  assert.deepEqual({ ...MYSTIC }, BOX)
  assert.equal(MARGIN, 25)
  for (const [x, z] of [[193, 5], [260, -76], [296, 129], [134, -216], [372, 208], [110, 0], [396, 0], [200, -240], [200, 232]]) assert.ok(closed(x, z), `${x},${z} is open`)
  for (const [x, z] of [[0, 0], [108, 0], [398, 0], [200, -242], [200, 234], [0, -330], [20, 310]]) assert.ok(!closed(x, z), `${x},${z} is closed`)
  for (const name of ['castle', 'row', 'grove', 'haven', 'shore']) for (const [x, , z] of roads[name].points) assert.ok(closed(x, z), `${name} ${x},${z}`)
})

test('whoever wants to cross it goes round it, and nobody at full speed gets in', () => {
  const random = seededDice(77)
  const spot = [0, 0, 0]
  const goal = [0, 0, 0]
  let most = 0
  for (let i = 0; i < 4000; i++) {
    do {
      spot[0] = 253 + (random() - 0.5) * 760
      spot[2] = -4 + (random() - 0.5) * 900
    } while (closed(spot[0], spot[2], 12))
    const end = [253 + (random() - 0.5) * 760, 40, -4 + (random() - 0.5) * 900]
    outside(end, 12)
    let hops = 0
    let yaw = random() * 6 - 3
    for (; hops < 6; hops++) {
      goal[0] = end[0]
      goal[2] = end[2]
      around(spot[0], spot[2], yaw, goal, 12)
      yaw = Math.atan2(spot[0] - goal[0], spot[2] - goal[2])
      assert.ok(!crosses(spot[0], spot[2], goal[0], goal[2], 11.9), `${spot} to ${goal}`)
      spot[0] = goal[0]
      spot[2] = goal[2]
      if (Math.hypot(goal[0] - end[0], goal[2] - end[2]) < 0.01) break
    }
    most = Math.max(most, hops)
  }
  assert.ok(most < 4, `${most} corners`)
  let deep = 1e9
  for (let i = 0; i < 4000; i++) {
    const speed = 10 + random() * 40
    const angle = random() * Math.PI * 2
    spot[0] = 253 + Math.sin(angle) * 420
    spot[2] = -4 + Math.cos(angle) * 420
    const [tx, tz] = [140 + random() * 226, -210 + random() * 412]
    const long = Math.hypot(tx - spot[0], tz - spot[2])
    const velocity = [((tx - spot[0]) / long) * speed, 0, ((tz - spot[2]) / long) * speed]
    for (let t = 0; t < 40; t += 1 / 30) {
      spot[0] += velocity[0] / 30
      spot[2] += velocity[2] / 30
      fence(spot, velocity, 1 / 30)
      deep = Math.min(deep, gap(spot[0], spot[2]))
    }
  }
  assert.ok(deep > 12, `${deep.toFixed(1)} m`)
})

test('every fixed path of the family and of the geese, and every branch, lies outside', () => {
  const plan = read('src/wings/data/route.json')
  const p = [0, 0, 0]
  const least = (route) => {
    let near = 1e9
    for (let s = 0; s < route.length; s += 2) {
      route.at(s, p)
      near = Math.min(near, gap(p[0], p[2]))
    }
    return near
  }
  for (const [name, closedLoop] of [['points', true], ['wait', true], ['lookout', false], ['summit', false], ['greet', false]]) {
    const near = least(new Route(plan[name], closedLoop))
    assert.ok(near > MARGIN + 18, `${name}: ${near.toFixed(0)} m`)
  }
  assert.ok(least(birds.geese.route) > MARGIN, 'the geese')
  const { lanes } = realm
  for (const name of Object.keys(roads)) for (const [x, y, z] of roads[name].points) {
    if (!closed(x, z)) continue
    const at = lanes.locate(x, z, y)
    assert.ok(at < 0 || lanes.need(at, 1, 1) > 90, `${name}: a road he may stand on at ${x.toFixed(0)},${z.toFixed(0)}`)
  }
})

for (const [name, where, usual, meets] of [['dentro', 'driving through the MISTICO', 4, 0], ['borda', 'driving in and out of it', 8, 3], ['volta', 'driving round the whole land', 8, 3], ['lago', 'floating on its lake', 3, 0]]) {
  const minutes = MINUTES || usual
  test(`${minutes} minutes ${where}: no creature of ours for a single frame inside`, async () => {
    const found = await wander(name, { minutes, seed: SEED, world })
    const out = (found.seconds - found.inside) / 60
    const met = Object.values(found.acts).reduce((a, b) => a + b, 0)
    console.log(`${name}: ${((100 * found.inside) / found.seconds).toFixed(0)}% of it inside | nearest`, Object.entries(found.kinds).filter(([, { near }]) => near < 100).map(([kin, { near }]) => `${kin} ${near.toFixed(0)}`).join(', '), '| he came', JSON.stringify(found.acts), `in ${out.toFixed(1)} min outside`)
    zero(found, name)
    if (meets) assert.ok(met >= Math.floor(out / meets), `outside he only came ${met} times in ${out.toFixed(1)} min`)
  })
}

const clear = (wait = 1e9) => {
  if (breu.name) breu.leave()
  breu.fresh = false
  breu.wait = wait
}

const drive = (driver, dt = DT) => {
  const more = driver.step(dt)
  follow(camera, car, dt)
  world.step(dt)
  return more
}

const park = (x, z) => {
  const y = realm.field.floor(x, z)
  new Driver(car, [[x, y, z], [x + 1, y, z]], { speed: 0 }).step(DT)
  car.velocity.set(0, 0, 0)
  follow(camera, car, 0)
}

const witness = () => {
  const found = { kinds: {}, ships: 1e9 }
  world.probes.length = 0
  world.probes.push((kin, x, y, z) => {
    const own = (found.kinds[kin] ??= { near: 1e9, box: 0, margin: 0, at: '' })
    const far = gap(x, z)
    if (far === 0) own.box += DT
    if (far < MARGIN) own.margin += DT
    if (far > own.near) return
    own.near = far
    own.at = `${[x, y, z].map((v) => v.toFixed(0))} ${kin === 'breu' ? breu.me.act : ''}`
  })
  return found
}

test('if he is after the car when it goes in, he turns away in a big curve, roars once and leaves', () => {
  const near = (points, from) => {
    let i = points.findIndex(([x, , z]) => gap(x, z) < MARGIN)
    for (let run = 0; i > 0 && run < from; i--) run += Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2])
    return points.slice(i)
  }
  const ways = [[...roads.beach.points, ...roads.ring_e.points], [...Array.from({ length: 40 }, (_, k) => [-95 + k * 5.2, 14, 0]), ...roads.east.points]]
  const all = []
  for (const way of ways) for (const speed of [9, 14, 21]) for (const act of ['block', 'glide', 'soar']) for (const before of [30, 70]) {
    clear()
    const driver = new Driver(car, near(way, before + speed * 2.2 + 45), { speed })
    driver.now = speed
    follow(camera, car, 0)
    for (let i = 0; i < 30; i++) drive(driver)
    if (!breu.perform(act)) continue
    const one = { where: `${act} ${speed} m/s ${before} m`, at: -1, lens: 1e9, box: 1e9, roars: 0, from: 0, far: 0 }
    const off = events.on('dragon', ({ kin, act }) => one.at >= 0 && kin === 'breu' && act === 'roar' && one.roars++)
    for (let t = 0; t < 30 && breu.name; t += DT) {
      drive(driver)
      const { spot } = breu.flyer
      if (breu.name !== 'spurn') continue
      if (one.at < 0) {
        one.at = t
        one.from = gap(spot[0], spot[2])
      }
      if (!breu.about) continue
      one.last = t - one.at
      one.far = gap(spot[0], spot[2])
      one.box = Math.min(one.box, one.far)
      one.lens = Math.min(one.lens, Math.hypot(spot[0] - camera.position.x, spot[1] - camera.position.y, spot[2] - camera.position.z))
    }
    off?.()
    if (one.at >= 0) all.push(one)
  }
  clear()
  for (const { where, last, roars, box, lens, from, far } of all) console.log(where.padEnd(22), 'dura', last.toFixed(1), 's | rugidos', roars, '| caixa', from.toFixed(0), '->', far.toFixed(0), 'minimo', box.toFixed(0), 'm | lente', lens.toFixed(0), 'm')
  assert.ok(all.length >= 6, `only ${all.length} times`)
  for (const { where, box, lens, roars } of all) {
    assert.ok(box > MARGIN, `${where}: ${box.toFixed(0)} m from the box`)
    assert.ok(lens > 10, `${where}: ${lens.toFixed(1)} m from the lens`)
    assert.ok(roars < 2, `${where}: ${roars} roars`)
  }
  const whole = all.filter(({ last, roars, from, far }) => last > 4 && roars === 1 && far > from + 20)
  assert.ok(whole.length >= all.length * 0.75, `${whole.length} whole curves of ${all.length}`)
})

test('parked at the border, inside or outside, with the horn going: they stay on their side', () => {
  const found = witness()
  for (const [x, z] of [[104, 0], [112, 0], [140, 0], [206, 262], [193, 5.4], [150, -250]]) {
    clear(2)
    park(x, z)
    for (let i = 0; i < 40 * 30; i++) {
      if (i % 210 === 100) events.emit('horn', { position: car.position })
      world.step(1 / 30)
    }
  }
  zero(found, 'parked')
})

test('taken there by the map in the middle of an act, he does not follow, and he is back once the car leaves', () => {
  const found = witness()
  const ways = ['north', 'beach', 'west', 'ring_nw'].map((name) => [...roads[name].points].reverse())
  const caught = []
  for (let round = 0; round < 10; round++) {
    clear(0.2)
    const driver = new Driver(car, ways[round % ways.length], { speed: 13 })
    driver.at = 20 + 14 * (round % 3)
    driver.now = 13
    follow(camera, car, 0)
    for (let t = 0; t < 14 && !breu.name; t += DT) drive(driver)
    const delay = 0.6 + 1.1 * (round % 5)
    for (let t = 0; t < delay && breu.name; t += DT) drive(driver)
    if (!breu.name) continue
    caught.push(breu.name)
    park(193, 5.4)
    for (let t = 0; t < 12; t += 1 / 30) world.step(1 / 30)
    assert.equal(breu.about, false, `${caught.at(-1)}: still about 12 s later`)
  }
  zero(found, 'the map')
  clear(5)
  const driver = new Driver(car, ways[0], { speed: 11 })
  let first = -1
  for (let t = 0; t < 180 && first < 0; t += 1 / 30) {
    if (!drive(driver, 1 / 30)) driver.at = driver.index = 0
    if (breu.about) first = t
  }
  world.probes.length = 0
  console.log('caught in', caught.join(' '), '| back after', first.toFixed(0), 's')
  assert.ok(caught.length >= 5, `only ${caught.length} acts`)
  assert.ok(first >= 0, 'three minutes outside and he never came back')
})
