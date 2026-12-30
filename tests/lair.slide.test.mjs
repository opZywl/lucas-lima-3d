import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import '../dev/santuario.hook.mjs'

const { openRig, FLOOR, outward, DT } = await import('../dev/lair.rig.ts')
const { inward } = await import('../src/lair/plan.ts')
const { LONG, seatOf, spotAt } = await import('../src/lair/slide.ts')
const { clearPeak } = await import('../src/lair/woods.ts')

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url))
const DOWNHILL = -Math.PI / 2
const LIP = spotAt(LONG, 1)
const HILL = Array.from({ length: LONG + 1 }, (_, at) => [0, 1, 2].map((k) => spotAt(Math.min(at, LONG - 0.001), k)))
const heading = (at) => {
  const [a, b] = [HILL[Math.max(0, at - 1)], HILL[Math.min(LONG, at + 1)]]
  const long = Math.hypot(b[0] - a[0], b[2] - a[2])
  return [(b[0] - a[0]) / long, (b[2] - a[2]) / long]
}
const dice = (seed) => {
  let a = seed * 7919 + 1
  return () => (a = (a * 16807) % 2147483647) / 2147483647
}

let opened = null
const room = async () => {
  opened ??= openRig().then(async (rig) => {
    rig.world.rig = { stretch: 1 }
    assert.equal(await rig.ready(), true)
    return rig
  })
  return opened
}
const upright = ({ state }) => 1 - 2 * (state.quaternion.x ** 2 + state.quaternion.z ** 2)
const pointed = ({ forward, velocity }) => (forward.x * velocity.x + forward.z * velocity.z) / (Math.hypot(forward.x, forward.z) * Math.hypot(velocity.x, velocity.z))
const tick = (rig, wish) => {
  rig.input(wish)
  rig.step()
}

function ride(rig, wish, { from = [5, 37], turn = DOWNHILL, speed = 0, limit = 30 } = {}) {
  const { state, vehicle, lair } = rig
  const { slide } = lair.thrill
  rig.put(from[0], FLOOR + 0.6, from[1], turn, speed)
  const run = { begun: 0, lip: 0, top: 0, worst: 1, landed: 0, hurt: vehicle.damage, flown: 0, at: null }
  for (let t = 0; t < limit; t += DT) {
    tick(rig, wish({ t, at: slide.seat.at, begun: run.begun }))
    if (!run.begun && slide.state === 'ride') run.begun = t
    if (run.begun) run.top = Math.max(run.top, state.speed)
    if (process.env.SLIDE && vehicle.damage > (run.last ?? run.hurt)) console.log('  hit', t.toFixed(2), slide.state, slide.seat.at.toFixed(0), inward(state.position.x, state.position.z).map((n) => n.toFixed(1)), state.position.y.toFixed(1), 'speed', state.speed.toFixed(0), 'up', upright(rig).toFixed(2), (run.last = vehicle.damage).toFixed(3))
    if (slide.state === 'ride') run.worst = Math.min(run.worst, upright(rig))
    if (!run.lip && slide.state === 'leap') {
      run.lip = t
      run.left = pointed(state)
    }
    if (run.lip && !run.landed && slide.state === 'land') {
      run.landed = t
      run.at = inward(state.position.x, state.position.z)
      run.flown = Math.hypot(state.position.x - HILL[LONG][0], state.position.z - HILL[LONG][2])
      run.on = state.wheels.find((wheel) => wheel.contact)?.surface
      run.nose = pointed(state)
    }
    if (run.landed && slide.state === 'off') break
  }
  run.hurt = vehicle.damage - run.hurt
  return run
}

const STYLES = {
  'foot down, no steering': () => ({ throttle: 1 }),
  'one push and hands off': ({ at }) => ({ throttle: at < 15 ? 1 : 0 }),
  'boost all the way': () => ({ throttle: 1, boost: true }),
  'always left': ({ at }) => ({ throttle: 1, steer: at > 13 ? -1 : 0 }),
  'always right': ({ at }) => ({ throttle: 1, steer: at > 13 ? 1 : 0 }),
  'brakes half way and lets go': ({ t, begun }) => (begun && t > begun + 2 && t < begun + 5 ? { brake: 1 } : { throttle: t < 3 ? 1 : 0 }),
  'pulls the handbrake': ({ t, begun }) => (begun && t > begun + 1.5 && t < begun + 3 ? { handbrake: 1, steer: 1 } : { throttle: 1 }),
  'saws at the wheel to the end': ({ t, at }) => ({ throttle: 1, steer: at > 13 || t > 6 ? Math.sign(Math.sin(t * 4)) : 0 }),
  'panics': ({ t, at }) => ({ throttle: Math.sin(t * 3) > -0.3 ? 1 : 0, brake: Math.sin(t * 3) < -0.8 ? 1 : 0, steer: at > 13 ? Math.sin(t * 5) : 0 })
}

test('the emergency exit takes every kind of driver down to the snow', async () => {
  const rig = await room()
  for (const [name, wish] of Object.entries(STYLES)) {
    const run = ride(rig, wish)
    const told = `${name}: ${JSON.stringify(run)}`
    if (process.env.SLIDE) console.log(`${name.padEnd(28)} ${(run.lip - run.begun).toFixed(1)} s, top ${run.top.toFixed(0)}, flew ${run.flown.toFixed(0)} m, lands at ${run.at?.map((n) => n.toFixed(0))} on ${run.on}, nose ${run.left?.toFixed(2)} ${run.nose?.toFixed(2)}, worst ${run.worst.toFixed(2)}, hurt ${run.hurt}`)
    assert.ok(run.lip && run.landed, told)
    assert.ok(run.lip - run.begun < 14 && run.lip - run.begun > 3.5, told)
    assert.ok(run.top > 28 && run.top < 62, told)
    assert.ok(run.worst > 0.1, told)
    assert.equal(run.hurt, 0, told)
    assert.equal(run.on, 'snow', told)
    assert.ok(run.flown > 14, told)
    assert.ok(run.left > 0.9 && run.nose > 0.5, told)
    assert.ok(upright(rig) > 0.5 && !rig.vehicle.wrecked, `${told} up ${upright(rig).toFixed(2)}`)
  }
})

test('nobody can be trapped in the ice, however they got in', async () => {
  const rig = await room()
  const { state, vehicle } = rig
  const roll = dice(11)
  const LAZY = [() => ({}), (t) => (t < 3 ? { brake: 1 } : {}), (t) => ({ steer: Math.sin(t * 2) }), () => ({ throttle: 1 }), (t) => ({ throttle: t % 4 < 2 ? 1 : 0, steer: 1 })]
  const kept = []
  for (let i = 0; i < 40; i++) {
    const at = Math.round(15 + roll() * (LONG - 17))
    const [x, y, z] = HILL[at]
    const [dx, dz] = heading(at)
    const aside = (roll() - 0.5) * 8
    const yaw = Math.atan2(-dx, -dz) + (roll() - 0.5) * Math.PI * 2
    vehicle.respawn({ x: x - dz * aside, y: y + 1.6 + Math.abs(aside) * 0.5, z: z + dx * aside, yaw, speed: roll() * 12 })
    const wish = LAZY[i % LAZY.length]
    let out = 0
    for (let t = 0; t < 26 && !out; t += DT) {
      tick(rig, wish(t))
      const seat = seatOf(state.position)
      if (rig.lair.thrill.slide.state === 'off' && !state.airborne && (state.position.y < LIP - 4 || seat.high < -9 || seat.at < 12)) out = t
    }
    const seat = seatOf(state.position)
    if (!out) kept.push(`${i}: from ${at} still at ${seat.at.toFixed(0)}, ${seat.aside.toFixed(1)}, ${seat.high.toFixed(1)}`)
  }
  assert.deepEqual(kept, [])
})

test('only the whole ride is worth the achievement, and only after the landing', async () => {
  const rig = await room()
  const { won } = rig
  won.length = 0
  const [x, y, z] = HILL[70]
  const [dx, dz] = heading(70)
  rig.vehicle.respawn({ x, y: y + 0.8, z, yaw: Math.atan2(-dx, -dz), speed: 10 })
  for (let t = 0; t < 16; t += DT) tick(rig, { throttle: 1 })
  assert.ok(!won.includes('slide'), 'half a ride counted')
  let early = false
  ride(rig, () => {
    early ||= rig.lair.thrill.slide.state === 'leap' && won.includes('slide')
    return { throttle: 1 }
  })
  assert.equal(early, false)
  assert.equal(won.filter((name) => name === 'slide').length, 1)
})

test('the camera opens on the way down and comes back to what the player chose', async () => {
  const rig = await room()
  const camera = rig.world.rig
  camera.stretch = 1.32
  let widest = 0
  ride(rig, () => {
    widest = Math.max(widest, camera.stretch)
    return { throttle: 1 }
  })
  assert.ok(widest > 1.32 * 1.2, `opened to ${widest}`)
  for (let t = 0; t < 14; t += DT) tick(rig, {})
  assert.equal(camera.stretch, 1.32)
  camera.stretch = 1
  for (let t = 0; t < 1; t += DT) tick(rig, {})
  assert.equal(camera.stretch, 1)
})

test('the wheels meet ice from the ledge to the lip and never the rock', async () => {
  const { physics } = await room()
  const down = { x: 0, y: -1, z: 0 }
  for (let at = 14; at < LONG - 1; at += 1.5) for (const aside of [-3.2, -1.6, 0, 1.6, 3.2]) {
    const [x, y, z] = [0, 1, 2].map((k) => spotAt(at, k))
    const [dx, dz] = heading(Math.round(at))
    const hit = physics.cast({ x: x - dz * aside, y: y + 4.6, z: z + dx * aside }, down, 8, 'solid')
    const bed = 5.5 - Math.sqrt(5.5 ** 2 - aside ** 2)
    assert.ok(hit && hit.point.y - y < bed + 0.35 && hit.point.y - y > -0.35, `${at}, ${aside}: ${hit && (hit.point.y - y).toFixed(2)}`)
  }
})

test('the lip looks over open snow and no fir reaches into the ice', async () => {
  const { ground } = await room()
  const species = JSON.parse(read('shared/vegetation.json')).species
  const { species: kinds, size } = JSON.parse(read('public/assets/terrain/plants.json'))
  const bytes = read('public/assets/terrain/plants.bin')
  const placed = {}
  let at = 0
  for (const [name, count] of kinds) {
    const rows = new Float32Array(count * 6)
    for (let i = 0; i < count; i++, at += 8) {
      const x = (bytes.readUInt16LE(at) / 65535 - 0.5) * size
      const z = (bytes.readUInt16LE(at + 2) / 65535 - 0.5) * size
      rows.set([x, ground.height(x, z), z, 0, bytes[at + 5] / 128, 1], i * 6)
    }
    placed[name] = rows
  }
  clearPeak(placed, species)
  const [dx, dz] = heading(LONG)
  const [lx, , lz] = HILL[LONG]
  for (const [name, rows] of Object.entries(placed)) if (species[name]?.kind === 'tree') for (let i = 0; i < rows.length; i += 6) {
    const [x, y, z] = [rows[i], rows[i + 1], rows[i + 2]]
    const along = (x - lx) * dx + (z - lz) * dz
    const aside = Math.abs((z - lz) * dx - (x - lx) * dz)
    assert.ok(!(along > -2 && along < 80 && aside < 12), `${name} stands where cars land, ${along.toFixed(0)} m out`)
    const seat = seatOf({ x, y: y + 12, z })
    if (seat.at > 1 && seat.at < LONG && Math.abs(seat.aside) < 7) assert.ok(y + species[name].height * rows[i + 4] < spotAt(seat.at, 1), `${name} grows into the ice at ${seat.at.toFixed(0)}`)
  }
  for (let far = 12; far <= 36; far += 3) for (const side of [-7, 0, 5]) {
    const [x, z] = [lx + dx * far - dz * side, lz + dz * far + dx * side]
    assert.equal(ground.surface(x, z), 'snow', `${far} m out, ${side} aside`)
  }
})
