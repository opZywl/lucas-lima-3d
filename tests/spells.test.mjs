import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { appetite } from '../dev/apetite.mjs'
import '../dev/santuario.hook.mjs'

globalThis.self ??= globalThis
const { PerspectiveCamera, Vector4 } = await import('three/webgpu')
const { Sight } = await import('../src/core/sight.ts')
const { loadMoulds } = await import('../src/shores/gear.ts')
const { BOOK } = await import('../src/spells/book.ts')
const { Dye } = await import('../src/spells/dye.ts')
const { SIGNS, STEPS, signOf } = await import('../src/spells/draw/signs.ts')
const { Wood } = await import('../src/spells/draw/wood.ts')
const { bowed } = await import('../src/spells/rules/bow.ts')
const { DAWN, STRIKE, TALL, Wand } = await import('../src/spells/wands.ts')

const DT = 1 / 60
const raw = readFileSync('public/assets/spells/wands.bin')
const moulds = await loadMoulds({ binary: async () => raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) }, 'spells/wands.bin')
const spells = Object.keys(BOOK)
const pointsOf = (name) => ['mistico', 'vesper', 'arcano'].flatMap((pack) => JSON.parse(readFileSync(`public/assets/biomes/${pack}.json`)).points.filter((point) => point.name === name))

const crew = (log) => ({ rise: (_, shard) => log.push(shard), swing: () => log.push('swing'), chant: () => log.push('chant'), sign: () => log.push('sign'), strike: () => log.push('strike') })
const look = () => ({ root: new Vector4(), pose: new Vector4(), tone: new Vector4(), run: new Vector4() })
const meet = (wand, visitor, seconds, log = []) => {
  const callbacks = crew(log)
  for (let t = 0; t < seconds; t += DT) {
    if (wand.ready(visitor)) wand.start(visitor)
    wand.step(DT, t, visitor, callbacks, false)
  }
  return log
}

test('spells: every page has a wand, a sign, a sound, two languages and 12 to 20 seconds', () => {
  for (const id of spells) {
    const { code, seconds, hint, tone } = BOOK[id]
    assert.ok(moulds.has(id) && moulds.has(`name_${id}`) && SIGNS.includes(id), id)
    assert.ok(seconds >= 12 && seconds <= 20, `${id} ${seconds}`)
    assert.ok(code.length > 3 && /^#[0-9a-f]{6}$/.test(tone))
    for (const line of [hint.en, hint.pt]) assert.ok(line.length > 4 && line.length < 28 && line === line.toUpperCase() && line.endsWith('.'), line)
  }
})

test('spells: the wands on the island are ours and stand on their points', () => {
  const wands = pointsOf('wand')
  assert.ok(wands.length >= 6)
  for (const { spell, at } of wands) {
    assert.ok(spell === 'storm' || spells.includes(spell), spell)
    assert.ok(at.every(Number.isFinite))
  }
  assert.equal(new Set(wands.map(({ spell }) => spell)).size, wands.length, 'one wand for each spell')
})

test('spells: the wands fit the budget in file and triangles', () => {
  assert.ok(raw.length < 110 * 1024, `${raw.length} bytes`)
  const count = (name) => moulds.get(name).index.length / 3
  for (const id of spells) assert.ok(count(id) <= 3200, `${id} ${count(id)}`)
  const storm = ['storm_volt', 'storm_fire', 'storm_ice', 'storm_orb'].reduce((sum, name) => sum + count(name), 0)
  assert.ok(storm <= 9000, `storm ${storm}`)
})

test('spells: one draw holds them all and far wands leave the index', () => {
  const plans = spells.map((id) => ({ part: id, name: `name_${id}`, yaw: 0.4, tall: TALL[id], motes: 20, wide: 0.8, rainbow: id === 'hue' }))
  const wood = new Wood(moulds, plans)
  const camera = new PerspectiveCamera(50, 1.6, 0.1, 2000)
  camera.position.set(0, 2, 12)
  camera.updateMatrixWorld()
  const sight = new Sight()
  sight.aim(camera)
  wood.stems.forEach((stem, i) => stem.root.set(i * 4, 0, i > 3 ? -900 : 0, 1))
  const all = wood.triangles
  wood.flush(camera.position, sight)
  assert.ok(wood.triangles < all * 0.75 && wood.triangles > all * 0.4)
  assert.equal(wood.mesh.geometry.drawRange.count, wood.triangles * 3)
  assert.ok(wood.mesh.visible)
  const front = wood.triangles
  const seen = (z, turn) => {
    camera.position.z = z
    camera.rotation.y = turn
    camera.updateMatrixWorld()
    sight.aim(camera)
    wood.flush(camera.position, sight)
    return wood.triangles
  }
  assert.equal(seen(60, 0), front)
  assert.equal(seen(60, Math.PI), 0, 'nothing behind the camera')
  assert.equal(seen(60, 0), front)
  assert.equal(seen(TALL.float * 36 + 30, 0), 0, 'nothing too far to be read')
  assert.equal(seen(60, 0), front)
  for (const stem of wood.stems) stem.shown = false
  wood.flush(camera.position, sight)
  assert.equal(wood.triangles, 0)
  assert.equal(wood.mesh.visible, false)
  wood.dispose()
})

test('spells: the bent wand keeps its length and follows the true curve', () => {
  const out = { x: 0, y: 0, z: 0 }
  for (const bow of [0.05, 0.4, 0.8, 1.2]) {
    let x = 0
    let y = 0
    const n = 4000
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n
      x += (Math.sin(bow * u * u) * 4) / n
      y += (Math.cos(bow * u * u) * 4) / n
    }
    bowed(0, 4, 0, { x: 0, y: bow, z: 0.3, w: 4 }, out)
    assert.ok(Math.hypot(out.z - x, out.y - y) < 0.02, `${bow}: ${out.z.toFixed(3)} ${x.toFixed(3)}`)
    assert.ok(Math.abs(out.x) < 1e-4)
  }
  bowed(0.5, 2, -0.3, { x: 0, y: 0, z: 0, w: 4 }, out)
  assert.ok(Math.hypot(out.x - 0.5, out.y - 2, out.z + 0.3) < 1e-3)
})

test('spells: a sign is one clean stroke inside its frame', () => {
  for (const id of SIGNS) {
    const points = signOf(id)
    assert.equal(points.length, STEPS)
    const steps = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]))
    const mean = steps.reduce((sum, step) => sum + step, 0) / steps.length
    for (const [x, y] of points) assert.ok(Math.abs(x) <= 1.02 && Math.abs(y) <= 1.02, `${id} ${x} ${y}`)
    assert.ok(Math.max(...steps) < mean * 1.2, id)
  }
})

test('spells: a wand answers within a second, once, and wakes again when the car has left', () => {
  const wand = new Wand('float', [0, 0, 0], 0, look())
  const visitor = { x: 0, y: 0.6, z: 5, speed: 6, able: true }
  const log = meet(wand, visitor, 6)
  assert.deepEqual(log, ['swing', 'sign', 'chant', 'strike'])
  assert.ok(STRIKE < 1)
  visitor.z = 20
  assert.deepEqual(meet(wand, visitor, 3, []), [])
  visitor.z = 5
  assert.equal(meet(wand, visitor, 2, []).at(-1), 'strike')
  assert.deepEqual(meet(wand, visitor, 2, []), [])
  wand.shiver()
  assert.equal(meet(wand, visitor, 2, []).at(-1), 'strike', 'the horn asks for one more')
})

test('spells: it lets a fast car, a car on a ride and a car on another floor pass', () => {
  for (const change of [{ speed: 30 }, { able: false }, { y: 9 }, { x: 6 }]) {
    const wand = new Wand('jump', [0, 0, 0], 0, look())
    assert.deepEqual(meet(wand, { x: 0, y: 0.5, z: 4, speed: 4, able: true, ...change }, 2), [], JSON.stringify(change))
  }
  const storm = new Wand('storm', [0, 0, 0], 0, look())
  storm.asleep = true
  assert.deepEqual(meet(storm, { x: 0, y: 0.5, z: 4, speed: 4, able: true }, 2), [])
})

test('spells: the giant wand sleeps until it is woken, strikes once and falls asleep again', () => {
  const visitor = { x: 0, y: 0.5, z: 4, speed: 0, able: true }
  const shards = [look(), look(), look()]
  const lit = (wand) => shards.map((shard, i) => (wand.shard(i, shard), shard.tone.w))
  const wand = new Wand('storm', [0, 0, 0], 0, look())
  wand.asleep = true
  assert.deepEqual(meet(wand, visitor, 3), [])
  const low = wand.glow
  for (const again of [0, 1]) {
    const log = []
    wand.wake(6)
    meet(wand, visitor, 0.8, log)
    const [volt, fire, ice] = lit(wand)
    assert.ok(volt > fire && fire > ice, `${again}: the colours climb one after the other`)
    assert.ok(wand.glow < low * 1.7, 'the tip waits for all three')
    meet(wand, visitor, DAWN + STRIKE - 0.6, log)
    assert.deepEqual(log, [0, 1, 2, 'swing', 'chant', 'sign', 'strike'])
    assert.ok(wand.woken && wand.glow > low * 3 && lit(wand).every((glow) => glow > 1.1))
    meet(wand, visitor, 5.5, log)
    assert.equal(log.length, 7, 'a car that waits beside it is not struck twice')
    assert.ok(wand.asleep && !wand.woken)
    meet(wand, visitor, 3, log)
    assert.ok(wand.glow < low * 1.5 && lit(wand).every((glow) => glow < 0.31))
    assert.equal(log.length, 7)
  }
})

test('spells: it swings back, flicks towards the car and stands still again', () => {
  const state = look()
  const wand = new Wand('turbo', [0, 0, 0], 0.7, state)
  const visitor = { x: 3, y: 0.5, z: 4, speed: 2, able: true }
  const callbacks = crew([])
  let back = 0
  let front = 0
  for (let t = 0; t < 9; t += DT) {
    if (t < 0.1 && wand.ready(visitor)) wand.start(visitor)
    wand.step(DT, t, visitor, callbacks, false)
    const lean = (state.pose.x * 3 + state.pose.y * 4) / 5
    back = Math.min(back, lean)
    front = Math.max(front, lean)
    assert.ok(Math.hypot(state.pose.x, state.pose.y) <= 1.2501)
  }
  assert.ok(back < -0.4 && front > 0.6, `${back.toFixed(2)} ${front.toFixed(2)}`)
  assert.ok(Math.hypot(state.pose.x, state.pose.y) < 0.2)
})

test('spells: the old paint comes back exactly, also the one bought meanwhile', () => {
  const calls = []
  let coat = { colors: ['#27c7d9', '#fff4e6'], pattern: 'two' }
  const dye = new Dye({ paint: (...all) => calls.push(all) }, () => coat)
  dye.open()
  for (let i = 0; i < 16 * 60; i++) dye.step(DT)
  assert.ok(new Set(calls.map(([main]) => main)).size > 30)
  assert.ok(calls.length < 16 * 10)
  assert.ok(calls.every(([, , pattern]) => pattern === 'two'))
  dye.close()
  assert.deepEqual(calls.at(-1), ['#27c7d9', '#fff4e6', 'two'])
  const quiet = calls.length
  dye.close()
  dye.step(DT)
  assert.equal(calls.length, quiet)
  dye.open()
  dye.step(DT)
  coat = { colors: ['#ff4a3d', '#fff4e6'], pattern: 'plain' }
  dye.close()
  assert.deepEqual(calls.at(-1), ['#ff4a3d', '#fff4e6', 'plain'])
  coat = null
  dye.open()
  dye.step(DT)
  dye.close()
  assert.deepEqual(calls.at(-1), [undefined, undefined, undefined])
})

test('spells: a wand allocates nothing but its own numbers while it lives', () => {
  const wand = new Wand('feather', [0, 0, 0], 0, look())
  const visitor = { x: 0, y: 0.5, z: 12, speed: 4, able: true }
  const callbacks = crew([])
  const each = appetite((i) => wand.step(DT, i * DT, visitor, callbacks, false), 4000, 400)
  assert.ok(each < 400, `${each.toFixed(0)} bytes a frame`)
})
