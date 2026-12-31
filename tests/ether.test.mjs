import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { appetite } from '../dev/apetite.mjs'
import '../dev/dragoes.hook.mjs'

const { openPack } = await import('../src/ether/pack.ts')
const { Stag } = await import('../src/ether/stag/stag.ts')
const { LEVEL, LOOP, STRIDE } = await import('../src/ether/stag/plan.ts')
const { Way } = await import('../src/ether/way.ts')

const layout = JSON.parse(readFileSync('shared/layout.json'))
const raw = readFileSync('public/assets/ether/stag.bin')
const pack = await openPack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
const rail = layout.rails[0].points
const { shore } = layout.meres[0]
const DT = 1 / 60

const edge = (x, z, [ax, az], [bx, bz]) => {
  const [dx, dz] = [bx - ax, bz - az]
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(x - ax - dx * t, z - az - dz * t)
}
const around = (x, z, line, closed) => {
  let best = Infinity
  for (let i = closed ? 0 : 1; i < line.length; i++) best = Math.min(best, edge(x, z, line[(i || line.length) - 1], line[i]))
  return best
}
const wet = (x, z) => {
  let inside = false
  for (let i = 0, j = shore.length - 1; i < shore.length; j = i++) {
    const [[ax, az], [bx, bz]] = [shore[i], shore[j]]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside
  }
  return inside
}
const track = rail.map(([x, , z]) => [x, z])

test('ether: the whole pack fits its budget', () => {
  assert.ok(pack.levels[0].index.length / 3 <= 14100, `${pack.levels[0].index.length / 3} triangles near`)
  assert.ok(pack.levels[1].index.length / 3 <= 6000)
  assert.ok(raw.length < 220 * 1024)
  for (const { index, vertices, skin } of pack.levels) {
    assert.ok(Math.max(...index) < vertices)
    for (let i = 0; i < vertices; i++) assert.ok(skin[i * 4] < pack.bones.length && skin[i * 4 + 1] < pack.bones.length)
  }
})

test('ether: his round stays in the lake, eight metres clear on both sides and off the viaduct', () => {
  const way = new Way(LOOP, 1)
  const at = { x: 0, z: 0, yaw: 0 }
  for (let s = 0; s < way.length + 60; s += 0.5) {
    way.at(s, at)
    assert.ok(wet(at.x, at.z), `on land at ${at.x.toFixed(1)} ${at.z.toFixed(1)}`)
    assert.ok(around(at.x, at.z, shore, true) > 8, `shore ${around(at.x, at.z, shore, true).toFixed(1)} m at ${at.x.toFixed(1)} ${at.z.toFixed(1)}`)
    for (const back of [-14, 0, 20]) {
      const [x, z] = [at.x - Math.sin(at.yaw) * back, at.z - Math.cos(at.yaw) * back]
      if (back < 15) assert.ok(around(x, z, track, false) > 4.6, `viaduct ${around(x, z, track, false).toFixed(1)} m, ${back} m along him at ${s.toFixed(0)}`)
    }
  }
})

test('ether: half an hour of life without a slip, a lost leg or a stuck act', () => {
  const stag = new Stag(pack.bones)
  stag.path.eager = true
  const seen = new Map()
  let still = 0
  let worst = 0
  let short = 0
  let sunk = Infinity
  const last = Float64Array.from({ length: 8 }, () => NaN)
  const muzzle = [0, 0, 0]
  const head = stag.bones.index('head')
  let act = stag.act
  for (let i = 0; i < (30 * 60) / DT; i++) {
    stag.step(DT)
    if (stag.act === act) still += DT
    else {
      seen.set(act, (seen.get(act) ?? 0) + 1)
      act = stag.act
      still = 0
    }
    assert.ok(still < (act === 'walk' ? 130 : 60), `${act} for ${still.toFixed(0)} s`)
    const { feet, limbs, bones } = stag
    for (let k = 0; k < 4; k++) {
      const { ids } = limbs[k]
      const planted = !feet.air[k] && feet.heel[k] < 0.01 && !(act === 'ready' && k === 0)
      const [x, z] = [bones.wp[ids[3] * 3], bones.wp[ids[3] * 3 + 2]]
      if (planted && !Number.isNaN(last[k * 2])) worst = Math.max(worst, Math.hypot(x - last[k * 2], z - last[k * 2 + 1]))
      last[k * 2] = planted ? x : NaN
      last[k * 2 + 1] = z
      if (planted) short = Math.max(short, limbs[k].short)
    }
    bones.spot(head, 0, 29.4, -20, muzzle)
    sunk = Math.min(sunk, muzzle[1] - LEVEL)
    for (let k = 0; k < bones.wq.length; k++) if (!Number.isFinite(bones.wq[k])) assert.fail('not a number')
  }
  assert.ok(worst < 0.03, `a planted hoof moves ${(worst * 100).toFixed(1)} cm in a frame`)
  assert.ok(short < 0.4, `a leg is ${short.toFixed(2)} m short`)
  assert.ok(sunk > -0.6 && sunk < 2.2, `the muzzle comes to ${sunk.toFixed(2)} m from the water`)
  for (const one of ['walk', 'drink', 'stand', 'shake', 'ready', 'leap', 'sing']) assert.ok((seen.get(one) ?? 0) > 1, `${one} ${seen.get(one)}`)
})

test('ether: the joints stay tied to each other in every act', () => {
  const stag = new Stag(pack.bones)
  stag.path.eager = true
  const { bones } = stag
  const long = (i) => Math.hypot(bones.offsets[i * 3], bones.offsets[i * 3 + 1], bones.offsets[i * 3 + 2])
  for (let i = 0; i < 60 * 240; i++) {
    stag.step(DT)
    if (i % 7) continue
    for (let b = 1; b < bones.count; b++) {
      const p = bones.parents[b]
      const far = Math.hypot(bones.wp[b * 3] - bones.wp[p * 3], bones.wp[b * 3 + 1] - bones.wp[p * 3 + 1], bones.wp[b * 3 + 2] - bones.wp[p * 3 + 2])
      assert.ok(Math.abs(far - long(b)) < (stag.act === 'leap' ? 0.65 : 0.22), `${bones.names[b]} is ${(far - long(b)).toFixed(2)} m off its parent in ${stag.act}`)
    }
  }
})

test('ether: a frame of him leaves nothing for the garbage collector and is quick', () => {
  const stag = new Stag(pack.bones)
  let each = Infinity
  for (let round = 0; round < 6; round++) {
    const from = performance.now()
    for (let i = 0; i < 1500; i++) stag.step(DT)
    each = Math.min(each, (performance.now() - from) / 1500)
  }
  const grown = appetite(() => stag.step(DT), 1200, 9000)
  if (process.env.SHOW) console.log(each.toFixed(3), 'ms', grown.toFixed(0), 'bytes')
  assert.ok(each < 0.8, `${each.toFixed(3)} ms`)
  assert.ok(grown < 9000, `${grown.toFixed(0)} bytes a frame`)
})

test('ether: the steps are as long and slow as he is big', () => {
  const stag = new Stag(pack.bones)
  const steps = []
  stag.cue = (cue, x, y, z) => cue === 'step' && steps.push([stag.time, x, z, stag.act, stag.speed])
  for (let i = 0; i < 60 * 120; i++) stag.step(DT)
  const walking = steps.filter(([, , , act, speed]) => act === 'walk' && speed > 2.6)
  assert.ok(walking.length > 20, `${walking.length} steps`)
  const gaps = walking.slice(1).map(([t], i) => t - walking[i][0]).filter((gap) => gap < 3)
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length
  assert.ok(Math.abs(mean - STRIDE.seconds / 4) < 0.25, `${mean.toFixed(2)} s between two hooves`)
})
