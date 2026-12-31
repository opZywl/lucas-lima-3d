import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import '../dev/dragoes.hook.mjs'

const { openAir } = await import('../dev/voo.air.mjs')
const { openPack } = await import('../src/ether/pack.ts')
const { Griffin } = await import('../src/ether/griffin/griffin.ts')
const { Day } = await import('../src/ether/griffin/day.ts')
const { seeded } = await import('../src/wings/math.ts')
const { default: ways } = await import('../src/ether/griffin/ways.json', { with: { type: 'json' } })

const raw = readFileSync('public/assets/ether/griffin.bin')
const pack = await openPack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
const born = () => new Griffin(pack.bones, pack.fold, pack.quills)
const DT = 1 / 60
const PLACES = ['home', 'gate', 'ward']
const FAR = { x: 1e4, y: 0, z: 1e4 }

const marks = (bones) => {
  const { joints } = bones
  const at = (name, x, y, z) => [bones.index(name), x, y, z, name]
  return [
    ...pack.quills.map(([bone, x, y, z, long]) => [bone, joints[bone * 3] + x * long, joints[bone * 3 + 1] + y * long, joints[bone * 3 + 2] + z * long, bones.names[bone]]),
    ...['wristR', 'wristL', 'elbowR', 'elbowL', 'clawR', 'clawL', 'pawR', 'pawL'].map((name) => at(name, ...joints.slice(bones.index(name) * 3, bones.index(name) * 3 + 3))),
    at('head', 0, 4.85, -3.2),
    at('chest', 0, 3, -0.6),
    at('hips', 0, 2.4, 1.6),
    at('tuft', 0, 3.31, 6.46)
  ]
}

test('griffin: the whole pack fits its budget', () => {
  assert.ok(pack.levels[0].index.length / 3 <= 14000)
  assert.ok(pack.levels[1].index.length / 3 <= 3400)
  assert.ok(raw.length < 220 * 1024)
  for (const { index, vertices, skin } of pack.levels) {
    assert.ok(Math.max(...index) < vertices)
    for (let i = 0; i < vertices; i++) assert.ok(skin[i * 4] < pack.bones.length && skin[i * 4 + 1] < pack.bones.length)
  }
})

test('griffin: no feather of him meets a wall on any of his ways', async () => {
  const fine = [...Object.values(ways.places).map(({ at }) => [at[0], at[2], 20]), ...Object.values(ways.ways).flatMap((way) => way.filter((_, i) => i % 3 === 0).map(([x, , z]) => [x, z, 13]))]
  const air = await openAir({ fine })
  const p = [0, 0, 0]
  const hits = []
  for (const from of [...PLACES, 'dawn'])
    for (const to of from === 'dawn' ? ['home'] : PLACES) {
      if (from === to && from !== 'home') continue
      const beast = born()
      const points = marks(beast.bones)
      if (from === 'dawn') beast.dawn()
      else {
        beast.stay(from)
        beast.go(to)
      }
      const [a, b] = [beast.trip.spot(from === 'dawn' ? to : from), beast.trip.spot(to)]
      let time = 0
      let step = 0
      while (time < 200 && (beast.aloft || (beast.act === 'settle' && beast.clock < 2.4))) {
        beast.step(1 / 30)
        time += 1 / 30
        if (step++ % 3) continue
        const { here } = beast
        assert.ok(here.y > 30.9 && here.y < 105, `${from} ${to}: ${here.y.toFixed(0)} m high`)
        const perch = [a, b].find((one) => Math.hypot(here.x - one.x, here.y - one.y, here.z - one.z) < 6)
        for (const [bone, x, y, z, name] of points) {
          beast.bones.spot(bone, x, y, z, p)
          if (perch && p[1] < perch.y + 0.9) continue
          if (!air.bare(p[0], p[1], p[2], 0.15)) hits.push(`${from} ${to} ${time.toFixed(1)} s ${name} ${p.map((v) => v.toFixed(1))}`)
        }
      }
      assert.equal(beast.place, to)
      assert.ok(time > 20 && time < 110, `${from} ${to} ${time.toFixed(0)} s`)
      if (process.env.SHOW) console.log(from, to, time.toFixed(1), 's', hits.length)
    }
  if (process.env.SHOW) console.log(hits.slice(0, 40).join('\n'))
  assert.equal(hits.length, 0, hits.slice(0, 6).join(' | '))
})

test('griffin: half an hour of life without a slip, a sunk tail or a stuck act', () => {
  const beast = born()
  const day = new Day(beast, seeded(7))
  day.greet({ x: 193, y: 5, z: 5.4 })
  assert.equal(beast.act, 'sky')
  const guest = { ...FAR }
  const seen = new Map()
  const last = Float64Array.from({ length: 8 }, () => NaN)
  const p = [0, 0, 0]
  let act = beast.act
  let still = 0
  let worst = 0
  let deep = 0
  let short = 0
  for (let i = 0; i < (30 * 60) / DT; i++) {
    const minute = i * DT / 60
    const visit = minute % 6 > 4
    Object.assign(guest, visit ? { x: 296, y: 31, z: 112 } : FAR)
    if (i % 4000 === 3999) day.honk({ x: beast.here.x + 9, y: beast.here.y, z: beast.here.z })
    day.step(DT, guest)
    if (beast.act === act) still += DT
    else {
      seen.set(act, (seen.get(act) ?? 0) + 1)
      act = beast.act
      still = 0
    }
    assert.ok(still < 100, `${act} for ${still.toFixed(0)} s`)
    const { feet, limbs, bones, here } = beast
    for (let k = 0; k < 4; k++) {
      const { ids } = limbs[k]
      const planted = !beast.aloft && act !== 'claws' && act !== 'settle' && !feet.air[k] && feet.heel[k] < 0.02
      const [x, z] = [bones.wp[ids[3] * 3], bones.wp[ids[3] * 3 + 2]]
      if (planted && !Number.isNaN(last[k * 2])) worst = Math.max(worst, Math.hypot(x - last[k * 2], z - last[k * 2 + 1]))
      last[k * 2] = planted ? x : NaN
      last[k * 2 + 1] = z
      if (planted) short = Math.max(short, limbs[k].short)
    }
    if (!beast.aloft && act !== 'settle') {
      bones.spot(bones.index('tail4'), 0, 2.55, 5.3, p)
      deep = Math.max(deep, here.y - p[1])
    }
    for (let k = 0; k < bones.wq.length; k++) if (!Number.isFinite(bones.wq[k])) assert.fail('not a number')
  }
  if (process.env.SHOW) console.log([...seen].join(' '), worst.toFixed(3), short.toFixed(2), deep.toFixed(2))
  assert.ok(worst < 0.03, `a planted foot moves ${(worst * 100).toFixed(1)} cm in a frame`)
  assert.ok(short < 0.3, `a leg is ${short.toFixed(2)} m short`)
  assert.ok(deep < 0.1, `the tail is ${deep.toFixed(2)} m in the floor`)
  for (const one of ['sleep', 'wake', 'stretch', 'groom', 'claws', 'yawn', 'cry', 'roar', 'sit', 'sky', 'settle']) assert.ok((seen.get(one) ?? 0) > 0, `${one} never seen`)
})

test('griffin: a frame of him leaves nothing for the garbage collector and is quick', () => {
  const quickest = new Array(9).fill(Infinity)
  let grown = 0
  for (let round = 0; round < 3; round++) {
    const day = new Day(born(), seeded(3))
    day.greet(FAR)
    for (let i = 0; i < 6000; i++) day.step(DT, FAR)
    globalThis.gc?.()
    const before = process.memoryUsage().heapUsed
    for (let block = 0; block < quickest.length; block++) {
      const from = performance.now()
      for (let i = 0; i < 1000; i++) day.step(DT, FAR)
      quickest[block] = Math.min(quickest[block], (performance.now() - from) / 1000)
    }
    if (!round) grown = (process.memoryUsage().heapUsed - before) / 9000
  }
  const each = quickest.reduce((sum, one) => sum + one, 0) / quickest.length
  if (process.env.SHOW) console.log(each.toFixed(3), 'ms', grown.toFixed(0), 'bytes')
  assert.ok(each < 0.12, `${each.toFixed(3)} ms`)
  assert.ok(grown < 2400, `${grown.toFixed(0)} bytes a frame`)
})
