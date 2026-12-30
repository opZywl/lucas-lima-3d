import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { before, test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { BoxGeometry, Frustum, Matrix4, OrthographicCamera, PerspectiveCamera } from 'three'
import { Batch } from '../src/biomes/batch.ts'
import { fuse } from '../src/biomes/fuse.ts'
import { decodeHeights } from '../src/terrain/heights.ts'
import { NEAR, PLOT, Skyline, drape } from '../src/terrain/skyline.ts'

const SAMPLES = 1025
const SIZE = 1024
const SIDE = 176
const FIRST = (SIDE * PLOT) / 2
const RIDGE = 30

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url))
const layout = JSON.parse(file('shared/layout.json').toString())
const relief = () => {
  const bytes = file('public/assets/terrain/relief.bin')
  return decodeHeights(bytes[0] === 0x1f ? gunzipSync(bytes) : bytes, layout.samples, layout.height.min, layout.height.max)
}

const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const spotOf = (plot) => [((plot % SIDE) + 0.5) * PLOT - FIRST, (Math.floor(plot / SIDE) + 0.5) * PLOT - FIRST]
const plotAt = (x, z) => Math.floor((z + FIRST) / PLOT) * SIDE + Math.floor((x + FIRST) / PLOT)
const ridged = () => {
  const visual = new Float32Array(SAMPLES * SAMPLES)
  for (let j = 0; j < SAMPLES; j++) for (let i = 0; i < SAMPLES; i++) visual[j * SAMPLES + i] = 2 + RIDGE * Math.exp(-(((j - 512) / 14) ** 2))
  return { visual, samples: SAMPLES, size: SIZE }
}
const sample = ({ visual, samples }) => (px, pz) => {
  const x = Math.min(samples - 2, Math.max(0, Math.floor(px)))
  const z = Math.min(samples - 2, Math.max(0, Math.floor(pz)))
  const at = z * samples + x
  const u = Math.min(1, Math.max(0, px - x))
  const v = Math.min(1, Math.max(0, pz - z))
  return (visual[at] * (1 - u) + visual[at + 1] * u) * (1 - v) + (visual[at + samples] * (1 - u) + visual[at + samples + 1] * u) * v
}
const heightIn = (relief) => {
  const height = sample(relief)
  return (x, z) => height(x + SIZE / 2, z + SIZE / 2)
}
const blocked = (height, eye, x, y, z) => {
  const away = Math.hypot(x - eye.x, z - eye.z)
  for (let u = 0.5; u < away; u += 0.5) {
    const px = eye.x + ((x - eye.x) * u) / away
    const pz = eye.z + ((z - eye.z) * u) / away
    if (Math.max(Math.abs(px), Math.abs(pz)) < SIZE / 2 && height(px, pz) > eye.y + ((y - eye.y) * u) / away) return true
  }
  return false
}
const make = async (relief, river = [], cells = 128) => {
  const sky = new Skyline(relief, river, cells)
  await sky.prepare(() => null)
  return sky
}
const settle = (sky, eye, ask, frames = 24) => {
  for (let i = 0; i < frames; i++) {
    ask()
    sky.update(eye, 1 / 60)
  }
}

const hill = ridged()
let ridge
let island
let real
before(async () => {
  ridge = await make(hill)
  real = { visual: relief(), samples: SAMPLES, size: SIZE }
  island = await make(real, layout.river, SIZE)
})

test('a ridge hides what is low behind it and nothing that looks over it', () => {
  const eye = { x: 3, y: 5, z: 90 }
  const [low, tall, front] = [plotAt(0, -100), plotAt(40, -100), plotAt(0, 45)]
  const ideal = 5 + ((2 + RIDGE - 5) * 190) / 90
  settle(ridge, eye, () => {
    ridge.line(low, 9)
    ridge.line(low, ideal - 12)
    ridge.line(tall, 70)
    ridge.line(front, 3)
    ridge.hides(-4, -104, 4, -96, 9)
  })
  assert.ok(ridge.holds(eye.x, eye.y, eye.z))
  const line = ridge.line(low, 9)
  assert.ok(line > ideal - 12 && line < ideal, `${line} beside ${ideal}`)
  assert.ok(!(ridge.line(tall, 70) > 70))
  assert.ok(!(ridge.line(front, 3) > 3))
  assert.equal(ridge.hides(-4, -104, 4, -96, 9), true)
  assert.equal(ridge.hides(-4, -104, 4, -96, 90), false)
  assert.equal(ridge.hides(-4, -FIRST - 40, 4, -96, 9), false)
})

test('after a jump, a climb or a switch everything counts as seen at once', () => {
  const eye = { x: 3, y: 5, z: 90 }
  const ask = () => ridge.line(plotAt(0, -100), 9)
  settle(ridge, eye, ask)
  const stamp = ridge.stamp(eye.x, eye.y, eye.z)
  assert.ok(stamp > 0)
  assert.equal(ridge.stamp(eye.x + 9, eye.y, eye.z), 0)
  assert.equal(ridge.stamp(eye.x, eye.y + 4, eye.z), 0)
  ridge.enabled = false
  assert.equal(ridge.stamp(eye.x, eye.y, eye.z), -1)
  ridge.enabled = true
  assert.equal(ridge.stamp(eye.x, eye.y, eye.z), stamp)
  const there = { x: 200, y: 5, z: 90 }
  for (let plot = 0; plot < 4000; plot++) ridge.line(plot, 9)
  ridge.update(there, 1 / 60)
  assert.equal(ridge.stamp(there.x, there.y, there.z), 0)
  assert.equal(ridge.stamp(eye.x, eye.y, eye.z), 0)
  settle(ridge, there, ask)
  assert.ok(ridge.stamp(there.x, there.y, there.z) > stamp)
  assert.equal(ridge.stamp(eye.x, eye.y, eye.z), 0)
})

test('an eye under the ground sees everything', () => {
  const eye = { x: 3, y: 5, z: 90 }
  const ask = () => ridge.line(plotAt(0, -100), 9)
  settle(ridge, eye, ask)
  assert.ok(ridge.stamp(eye.x, eye.y, eye.z) > 0)
  settle(ridge, { ...eye, y: 1.5 }, ask)
  assert.equal(ridge.stamp(eye.x, 1.5, eye.z), 0)
})

test('the draped ground is never above any shape the coarse ground can take', () => {
  const samples = 65
  const random = dice(77)
  const visual = Float32Array.from({ length: samples * samples }, () => 5 + random() * 4)
  const field = { visual, samples, size: samples - 1 }
  const at = sample(field)
  for (const step of [2, 4, 8]) {
    const low = new Float32Array(samples * samples).fill(Infinity)
    drape(field, step, low, 0, samples - 1)
    const span = step * 2
    for (let k = 0; k < 6000; k++) {
      const [x, z] = [Math.floor(random() * (samples - 1)), Math.floor(random() * (samples - 1))]
      const middle = step * (k % 3 ? random() : k % 2)
      const [west, north] = [x - (x % span), z - (z % span)]
      const edges = (v) => (v < middle ? [0, middle] : [middle, span])
      const [x0, x1] = edges(x - west)
      const [z0, z1] = edges(z - north)
      const u = (x - west - x0) / (x1 - x0)
      const v = (z - north - z0) / (z1 - z0)
      const [b, c] = [at(west + x1, north + z0), at(west + x0, north + z1)]
      const corner = u + v < 1 ? at(west + x0, north + z0) : at(west + x1, north + z1)
      const height = u + v < 1 ? corner + u * (b - corner) + v * (c - corner) : corner + (1 - u) * (c - corner) + (1 - v) * (b - corner)
      assert.ok(low[z * samples + x] < height + 0.2, `${x} ${z} with ${step} and ${middle.toFixed(2)}: ${low[z * samples + x]} over ${height}`)
    }
  }
})

test('on an even slope the draped ground stays close to the slope', () => {
  const samples = 65
  const visual = Float32Array.from({ length: samples * samples }, (_, at) => 4 + 0.3 * (at % samples) + 0.1 * Math.floor(at / samples))
  const low = new Float32Array(samples * samples).fill(Infinity)
  drape({ visual, samples, size: samples - 1 }, 4, low, 0, samples - 1)
  low.forEach((height, at) => assert.ok(height <= visual[at] && height > visual[at] - 0.3, `${at}: ${height} under ${visual[at]}`))
})

test('on the real island whatever is called hidden has the ground in front of it', () => {
  const random = dice(41)
  const height = heightIn(real)
  let hidden = 0
  let asked = 0
  for (let k = 0; k < 24; k++) {
    const x = (random() - 0.5) * 900
    const z = (random() - 0.5) * 900
    const eye = { x, y: Math.max(1, height(x, z)) + 2 + random() * (k % 4 ? 5 : 90), z }
    const plots = Array.from({ length: 900 }, () => {
      const plot = plotAt((random() - 0.5) * 1000, (random() - 0.5) * 1000)
      return [plot, height(...spotOf(plot)) + 1 + random() * 12]
    })
    settle(island, eye, () => plots.forEach(([plot, top]) => island.line(plot, top)), 40)
    assert.ok(island.holds(eye.x, eye.y, eye.z), 'a quiet eye has its answers')
    for (const [plot, top] of plots) {
      asked++
      if (!(island.line(plot, top) > top)) continue
      hidden++
      const [px, pz] = spotOf(plot)
      assert.ok(Math.hypot(px - x, pz - z) > NEAR)
      for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4], [0, 0]])
        assert.ok(blocked(height, eye, px + dx, top, pz + dz), `${px + dx} ${top.toFixed(1)} ${pz + dz} is seen from ${x.toFixed(1)} ${eye.y.toFixed(1)} ${z.toFixed(1)}`)
    }
  }
  assert.ok(hidden > asked * 0.3, `only ${hidden} of ${asked}`)
})

test('the answers stay true while the eye runs', () => {
  const height = heightIn(real)
  const random = dice(5)
  const plots = Array.from({ length: 700 }, () => {
    const plot = plotAt((random() - 0.5) * 900, (random() - 0.5) * 900)
    return [plot, height(...spotOf(plot)) + 6]
  })
  const road = layout.roads.north.points
  let at = 0
  let along = 0
  let held = 0
  let hidden = 0
  let frames = 0
  while (at < road.length - 1) {
    const [a, b] = [road[at], road[at + 1]]
    const length = Math.hypot(b[0] - a[0], b[2] - a[2])
    const t = along / length
    const eye = { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t + 3, z: a[2] + (b[2] - a[2]) * t }
    island.update(eye, 1 / 60)
    const holds = island.holds(eye.x, eye.y, eye.z)
    frames++
    if (holds) held++
    plots.forEach(([plot, top], i) => {
      const line = island.line(plot, top)
      if (!holds || !(line > top) || (i + frames) % 60) return
      hidden++
      const [x, z] = spotOf(plot)
      assert.ok(blocked(height, eye, x, top, z), `${x} ${z} is seen from ${eye.x.toFixed(1)} ${eye.z.toFixed(1)}`)
    })
    along += 34 / 60
    while (at < road.length - 1 && along >= Math.hypot(road[at + 1][0] - road[at][0], road[at + 1][2] - road[at][2])) along -= Math.hypot(road[at + 1][0] - road[at][0], road[at + 1][2] - road[at++][2])
  }
  assert.ok(frames > 200)
  assert.ok(held > frames * 0.95, `${held} of ${frames} frames`)
  assert.ok(hidden > 200, `${hidden}`)
})

test('a batch leaves out what the ridge hides, keeps what sticks out and never touches a shadow', async () => {
  const crate = (y, tall) => ({ geometry: new BoxGeometry(6, tall, 6).translate(0, y, 0), matrix: new Matrix4(), row: 3, span: 1, baked: false, wide: false })
  const fused = await fuse([[crate(2, 4)], [crate(35, 70)]], false)
  const places = [[0, -100], [30, -120], [0, 40]]
  const seats = [0, 1].flatMap((shape) => places.map(([x, z]) => ({ shape, matrix: new Matrix4().makeTranslation(x, 2, z) })))
  const batch = new Batch('crates', fused, seats, null)
  const camera = new PerspectiveCamera(70, 1, 0.1, 2000)
  camera.position.set(3, 5, 90)
  camera.lookAt(3, 8, -100)
  camera.updateMatrixWorld()
  const sun = new OrthographicCamera(-150, 150, 150, -150, 0, 900)
  sun.userData.shade = { least: 0 }
  sun.position.set(0, 300, 0)
  sun.lookAt(0, 0, -1)
  sun.updateMatrixWorld()
  const seen = (lens) => {
    batch.intersectsFrustum(new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse)))
    batch.onBeforeRender(null, null, lens)
    const many = Array.from(batch._mergedDrawInstanceCounts.slice(0, batch._mergedDrawCount)).reduce((sum, n) => sum + n, 0)
    return Array.from(batch._indirectTexture.image.data.slice(0, many)).sort()
  }
  const { skyline } = Batch
  try {
    Batch.joined = true
    Batch.camera = camera
    Batch.eye.copy(camera.position)
    Batch.skyline = null
    assert.deepEqual(seen(camera), [0, 1, 2, 3, 4, 5])
    Batch.skyline = ridge
    ridge.update({ x: 400, y: 5, z: 400 }, 1 / 60)
    assert.deepEqual(seen(camera), [0, 1, 2, 3, 4, 5], 'the first look shows everything')
    settle(ridge, camera.position, () => seen(camera))
    assert.deepEqual(seen(camera), [2, 3, 4, 5])
    assert.deepEqual(seen(sun), [0, 1, 2, 3, 4, 5])
    ridge.enabled = false
    assert.deepEqual(seen(camera), [0, 1, 2, 3, 4, 5])
  } finally {
    ridge.enabled = true
    Batch.skyline = skyline
    batch.dispose()
  }
})
