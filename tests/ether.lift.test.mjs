import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { appetite } from '../dev/apetite.mjs'
import '../dev/dragoes.hook.mjs'

const { DataTexture, Group, PerspectiveCamera, Vector3 } = await import('three/webgpu')
const { openAir } = await import('../dev/voo.air.mjs')
const { createIsland } = await import('../dev/fisica.island.ts')
const { Veils } = await import('../src/camera/veil.ts')
const { openPack } = await import('../src/ether/pack.ts')
const { Day } = await import('../src/ether/griffin/day.ts')
const { Eyrie } = await import('../src/ether/griffin/eyrie.ts')
const { Ferry } = await import('../src/ether/griffin/ferry.ts')
const { Griffin } = await import('../src/ether/griffin/griffin.ts')
const { Lift } = await import('../src/ether/griffin/lift.ts')
const { crossed } = await import('../src/ether/stag/chance.ts')
const { LEVEL } = await import('../src/ether/stag/plan.ts')
const { seeded } = await import('../src/wings/math.ts')
Math.random = seeded(Number(process.env.SEED ?? 29))
const { default: ways } = await import('../src/ether/griffin/ways.json', { with: { type: 'json' } })

const DT = 1 / 60
const SHOW = Boolean(process.env.SHOW)
const FLOOR = 31
const DROP = ways.places.drop.at
const TERRACE = [
  [263, 47.02, 150, 1.2],
  [270, 47.02, 157, -0.4],
  [271, 47.02, 149, 2.9],
  [260.5, 47.02, 156, 0.3]
]
const WARD = [
  [308, 31.02, 102, -2],
  [299, 31.02, 109, 0.8]
]
const raw = readFileSync('public/assets/ether/griffin.bin')
const pack = await openPack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
const island = await createIsland({ regions: ['caminhos', 'mistico', 'vesper', 'trilhos', 'arcano'] })
const { physics, vehicle, state, events, ground } = island
const veils = new Veils()
for (const [id, text] of Object.entries(JSON.parse(readFileSync('src/camera/veils.json', 'utf8')))) veils.add(text, id.endsWith('+'))

const open = () => {
  const camera = new PerspectiveCamera(50, 1.6, 0.1, 4000)
  const keys = {}
  const won = []
  const quiet = events.on('wonder', ({ id }) => won.push(id))
  const snap = ({ position, quaternion }) => {
    const yaw = 2 * Math.atan2(quaternion.y, quaternion.w)
    camera.position.set(position.x + Math.sin(yaw) * 9, position.y + 4, position.z + Math.cos(yaw) * 9)
    camera.lookAt(position.x, position.y + 1.5, position.z)
  }
  const world = {
    started: true,
    paused: false,
    offer: null,
    physics,
    vehicle,
    input: { mode: 'drive', lookX: 0, lookY: 0, zoom: 1, on: (name, call) => ((keys[name] = call), () => delete keys[name]) },
    ui: { device: 'desktop', settings: { reduced: false }, prompt: (offer) => (world.offer = offer) },
    regions: { points: () => [] },
    rig: { veils, view: 'chase', still: false, kick() {}, glide() {}, snap },
    blast: null,
    progress: null,
    engine: { ctx: { car: state, camera, events, ground, quality: { tier: 'high' } } }
  }
  const eyrie = new Eyrie(pack, new DataTexture(new Uint8Array(4), 1, 1))
  const ferry = new Ferry(world, eyrie, new Group())
  const sight = { sees: () => true }
  const still = { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false }
  const step = (wish = still) => {
    vehicle.setInput(wish)
    physics.update(DT)
    ferry.update(DT, false)
    eyrie.update(DT, state.position, camera, 'high', sight, false)
  }
  const park = ([x, y, z, yaw]) => {
    vehicle.respawn({ x, y, z, yaw })
    world.rig.snap(state)
    for (let i = 0; i < 40; i++) step()
  }
  const until = (seconds, done, each) => {
    for (let t = 0; t < seconds; t += DT) {
      step()
      each?.(t)
      if (done()) return t
    }
    return seconds
  }
  const board = (place, spot) => {
    eyrie.griffin.stay(place)
    park(spot)
    until(12, () => ferry.lift)
    assert.ok(ferry.lift, `${place} ${spot}: he never took the car`)
  }
  const close = () => {
    quiet()
    ferry.dispose()
    eyrie.dispose()
  }
  return { world, camera, eyrie, ferry, griffin: eyrie.griffin, keys, won, step, until, park, board, close }
}

const upright = () => 1 - 2 * (state.quaternion.x ** 2 + state.quaternion.z ** 2)
const standing = () => state.wheels.filter(({ contact }) => contact).length
const turned = ([x, y, z]) => {
  const { x: a, y: b, z: c, w } = state.quaternion
  const [tx, ty, tz] = [2 * (b * z - c * y), 2 * (c * x - a * z), 2 * (a * y - b * x)]
  return [x + w * tx + b * tz - c * ty + state.position.x, y + w * ty + c * tx - a * tz + state.position.y, z + w * tz + a * ty - b * tx + state.position.z]
}
const BOX = [-0.9, 0.9].flatMap((x) => [0.35, 1.5].flatMap((y) => [-2.05, 0, 2.05].map((z) => [x, y, z])))

const marks = ({ joints, names }) => [
  ...pack.quills.map(([bone, x, y, z, long]) => [bone, joints[bone * 3] + x * long, joints[bone * 3 + 1] + y * long, joints[bone * 3 + 2] + z * long, names[bone]]),
  ...['wristR', 'wristL', 'elbowR', 'elbowL', 'tuft'].map((name) => [names.indexOf(name), ...joints.slice(names.indexOf(name) * 3, names.indexOf(name) * 3 + 3), name]),
  [names.indexOf('head'), 0, 4.85, -3.2, 'head'],
  [names.indexOf('chest'), 0, 3, -0.6, 'chest']
]

test('lift: he takes the car round the castle, touches nothing and sets it on its four wheels', async () => {
  const fine = [ways.ways['homelift.go'], ways.ways['wardlift.go'], ways.ways['drop.land']].flatMap((way) => way.filter((_, i) => i % 3 === 0).map(([x, , z]) => [x, z, 14]))
  const air = await openAir({ fine })
  const game = open()
  const { ferry, griffin, camera, world, won } = game
  const points = marks(griffin.bones)
  const p = [0, 0, 0]
  const hits = []
  const rides = [...TERRACE.map((spot) => ['home', spot]), ...WARD.map((spot) => ['ward', spot])]
  for (const [place, spot] of rides) {
    game.board(place, spot)
    const { lift } = ferry
    const tag = `${place} ${spot.slice(0, 3)}`
    let fast = 0
    let short = 0
    let fly = 0
    let was = { ...state.position }
    let frame = 0
    let last = 0
    let swing = 0
    let near = 1e3
    const aim = new Vector3()
    const old = new Vector3()
    const time = game.until(
      70,
      () => !ferry.lift,
      (t) => {
        const { x, y, z } = state.position
        last = Math.hypot(x - was.x, y - was.y, z - was.z) / DT
        fast = Math.max(fast, last)
        was = { x, y, z }
        aim.copy(camera.position).sub(state.position).normalize()
        if (lift.stage !== 'done') near = Math.min(near, camera.position.distanceTo(state.position))
        if (t > 0 && lift.stage !== 'done') swing = Math.max(swing, aim.angleTo(old) / DT)
        old.copy(aim)
        if (lift.stage === 'fly') {
          fly += DT
          if (griffin.trip.speed > 4) for (const limb of griffin.limbs) short = Math.max(short, limb.short)
        }
        if (frame++ % 3 || lift.stage === 'done') return
        const low = Math.min(y - FLOOR, Math.abs(y - 47) < 6 && Math.hypot(x - 266, z - 153) < 16 ? y - 47 : 1e3)
        if (low > 1.2) for (const corner of BOX) if (!air.bare(...turned(corner), 0.1)) hits.push(`${tag} ${t.toFixed(1)} s car`)
        if (t > 1.7 && !air.bare(camera.position.x, camera.position.y, camera.position.z, 0.05)) hits.push(`${tag} ${t.toFixed(1)} s lens ${camera.position.toArray().map((v) => v.toFixed(1))}`)
        for (const [bone, bx, by, bz, name] of points) {
          griffin.bones.spot(bone, bx, by, bz, p)
          const perch = [ways.places.home.at, DROP].find((at) => Math.hypot(griffin.here.x - at[0], griffin.here.z - at[2]) < 7)
          if (perch && p[1] < perch[1] + 1.4) continue
          if (!air.bare(p[0], p[1], p[2], 0.1)) hits.push(`${tag} ${t.toFixed(1)} s ${name} ${p.map((v) => v.toFixed(1))}`)
        }
      }
    )
    assert.ok(fly > 25 && fly < 41, `${tag}: ${fly.toFixed(1)} s in the air`)
    assert.ok(time < 48, `${tag}: ${time.toFixed(1)} s in all`)
    assert.ok(fast < 27, `${tag}: ${fast.toFixed(1)} m/s`)
    assert.ok(short < 0.12, `${tag}: his leg is ${short.toFixed(2)} m short of the roof`)
    assert.ok(swing < 1.3, `${tag}: the lens swings ${swing.toFixed(1)} rad/s`)
    assert.ok(near > 6, `${tag}: the lens comes ${near.toFixed(1)} m near the car`)
    assert.ok(last < 1.5, `${tag}: put down at ${last.toFixed(1)} m/s`)
    assert.equal(world.rig.view, 'chase')
    game.until(3, () => false)
    if (SHOW) console.log(tag, time.toFixed(1), 's', fly.toFixed(1), 's in the air', fast.toFixed(1), 'm/s', short.toFixed(2), 'swing', swing.toFixed(2), 'near', near.toFixed(1), 'wheels', standing(), upright().toFixed(3), hits.length)
    assert.equal(standing(), 4, `${tag}: ${standing()} wheels down`)
    assert.ok(upright() > 0.95 && Math.hypot(state.position.x - DROP[0], state.position.z - DROP[2]) < 2.5)
    assert.equal(vehicle.wrecked, false)
    assert.equal(world.offer, null)
    game.until(150, () => !griffin.aloft && griffin.act !== 'settle')
    assert.equal(griffin.place, 'home')
  }
  if (SHOW) console.log(hits.slice(0, 40).join('\n'))
  assert.equal(hits.length, 0, hits.slice(0, 6).join(' | '))
  assert.deepEqual([...new Set(won)], ['griffinlift'])
  assert.equal(won.length, rides.length)
  game.close()
})

test('lift: he lets go only above the open lake, and there the car becomes a boat', () => {
  const game = open()
  const { ferry, griffin, keys, won, world } = game
  const shares = [0, 0.02, 0.35, 0.7, 0.97]
  for (const [round, share] of shares.entries()) {
    game.board(round % 2 ? 'ward' : 'home', round % 2 ? WARD[0] : TERRACE[round % 4])
    const { lift } = ferry
    const { trip } = griffin
    game.until(60, () => lift.stage === 'fly' && trip.speed > 5)
    keys.interact()
    ferry.honk()
    assert.equal(lift.stage, 'fly', 'he let go too soon')
    game.until(60, () => lift.open && trip.gate >= share)
    game.step()
    assert.ok(lift.open && world.offer?.label.pt, 'no way to jump')
    if (round % 2) keys.interact()
    else assert.equal(ferry.honk(), true)
    const at = { ...state.position }
    game.until(4, () => lift.stage === 'done', () => Object.assign(at, state.position))
    const { x, y, z } = at
    assert.ok(y - LEVEL < 14 && y > LEVEL, `${(y - LEVEL).toFixed(1)} m above the water`)
    const beneath = physics.cast({ x, y: y - 0.4, z }, { x: 0, y: -1, z: 0 }, 40, 'solid')
    assert.ok(!beneath || y - 0.4 - beneath.distance < LEVEL - 0.5, 'something under the car')
    game.until(1, () => !ferry.lift)
    assert.equal(ferry.lift, null)
    assert.equal(lift.dropped, true)
    let nearest = 99
    game.until(9, () => false, () => {
      for (let a = 0; a < 12; a++) for (const far of [3, 7]) {
        const [px, pz] = [state.position.x + Math.sin(a * 0.5236) * far, state.position.z + Math.cos(a * 0.5236) * far]
        if (ground.height(px, pz) > LEVEL - 0.6) nearest = Math.min(nearest, far)
      }
    })
    if (SHOW) console.log('let go at', (share * 100).toFixed(0), '%', (y - LEVEL).toFixed(1), 'm high, afloat', state.afloat, upright().toFixed(3), state.position.y.toFixed(2), 'shore', nearest)
    assert.equal(state.afloat, true, `not afloat: y ${state.position.y.toFixed(1)}`)
    assert.ok(upright() > 0.9)
    assert.ok(nearest > 3, 'too near the shore')
    assert.equal(vehicle.wrecked, false)
    const time = game.until(150, () => !griffin.aloft && griffin.act !== 'settle')
    assert.ok(time < 100, 'he never comes down again')
    assert.equal(griffin.place, 'ward')
  }
  assert.equal(won.length, 0)
  game.close()
})

test('lift: whatever interrupts him, camera, car and beast are free again', () => {
  const game = open()
  const { ferry, griffin, world } = game
  const dice = seeded(11)
  for (const when of [0.2, 1.6, 4, 6.6, 7.4, 12, 21, 33, 43.6]) {
    game.board(when % 0.4 > 0.1 ? 'home' : 'ward', when % 0.4 > 0.1 ? TERRACE[Math.floor(dice() * 4)] : WARD[0])
    game.until(when, () => false)
    assert.ok(ferry.lift, `${when} s: over too soon`)
    vehicle.respawn({ x: 193, y: ground.height(193, 5), z: 5, yaw: 0 })
    game.until(0.1, () => false)
    assert.equal(ferry.lift, null)
    assert.equal(vehicle.ride, null)
    assert.equal(world.rig.view, 'chase')
    assert.equal(griffin.loaded, false)
    const time = game.until(150, () => !griffin.aloft && griffin.act !== 'settle')
    assert.ok(time < 110, `${when} s: still ${griffin.act} after ${time.toFixed(0)} s`)
    game.until(3, () => false)
    assert.ok(standing() > 2 && upright() > 0.9)
  }
  game.close()
})

test('lift: he waits for a visitor on his terrace and comes home for one', () => {
  const beast = new Griffin(pack.bones, pack.fold, pack.quills)
  const day = new Day(beast, seeded(5))
  const guest = { x: 268, y: 47, z: 150 }
  day.greet(guest)
  for (let i = 0; i < 10 * 60 * 30; i++) {
    day.step(1 / 30, guest)
    assert.equal(beast.aloft, false, `he left after ${(i / 30).toFixed(0)} s`)
  }
  for (const place of ['ward', 'gate']) {
    beast.stay(place)
    let time = 0
    while (time < 150 && !(beast.place === 'home' && !beast.aloft)) {
      day.step(1 / 30, guest)
      time += 1 / 30
    }
    assert.ok(time < 120, `${place}: not home after ${time.toFixed(0)} s`)
  }
})

test('lift: the stag never leaps while he crosses with the car', () => {
  const beast = new Griffin(pack.bones, pack.fold, pack.quills)
  const spot = new Float32Array(3)
  for (const from of ['homelift', 'wardlift']) {
    beast.trip.plan(from, 'drop', 1)
    let seen = 0
    for (let along = 0; along < beast.trip.length; along += 3) {
      beast.trip.along = along
      beast.trip.at(along, spot)
      if (crossed('south', beast.trip) || crossed('north', beast.trip)) seen++
    }
    assert.ok(seen > 0, `${from} never crosses: this test is blind`)
  }
})

test('lift: a step of it is quick and leaves nothing behind', () => {
  const beast = new Griffin(pack.bones, pack.fold, pack.quills)
  const position = { x: 263, y: 47, z: 150 }
  const rotation = { x: 0, y: 0, z: 0, w: 1 }
  let lift = null
  let rides = 0
  const step = () => {
    if (lift?.carry(DT, position, rotation)) return
    beast.stay('home')
    lift = new Lift(beast, 'home', FLOOR, { x: 263, y: 47, z: 150 }, { x: 0, y: 0, z: 0, w: 1 })
    rides++
  }
  let each = Infinity
  for (let round = 0; round < 6; round++) {
    const from = performance.now()
    for (let i = 0; i < 1500; i++) step()
    each = Math.min(each, (performance.now() - from) / 1500)
  }
  const grown = appetite(step, 900, 20000)
  if (SHOW) console.log(each.toFixed(3), 'ms', grown.toFixed(0), 'bytes', rides, 'rides')
  assert.ok(rides > 2)
  assert.ok(each < 0.8, `${each.toFixed(3)} ms`)
  assert.ok(grown < 20000, `${grown.toFixed(0)} bytes a step`)
})
