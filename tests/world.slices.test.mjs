import assert from 'node:assert/strict'
import test from 'node:test'
import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, Frustum, Matrix4, PerspectiveCamera, Vector2, Vector3 } from 'three'
import { Batch } from '../src/biomes/batch.ts'
import { GRAIN } from '../src/biomes/coarse.ts'
import { fuse } from '../src/biomes/fuse.ts'
import { FULL } from '../src/biomes/ruler.ts'
import { SIDE } from '../src/biomes/slice.ts'
import { arc, belts, weave } from '../src/terrain/belts.ts'

const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

const field = (many, wide, seed) => {
  const random = dice(seed)
  const spots = new Float32Array(many * 9)
  for (let t = 0; t < many; t++) {
    const middle = [(random() - 0.5) * wide, random() * 30, (random() - 0.5) * wide]
    for (let k = 0; k < 9; k++) spots[t * 9 + k] = middle[k % 3] + (random() - 0.5) * 3
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(spots, 3))
  return geometry
}
const slab = (geometry, wide) => ({ geometry, matrix: new Matrix4(), row: 3, span: 1, baked: false, wide })
const faces = (index, start, count) => Array.from({ length: count / 3 }, (_, t) => [...index.slice(start + t * 3, start + t * 3 + 3)].join(' '))

test('a wide piece is cut in squares without losing a single triangle', async () => {
  const plain = await fuse([[slab(field(2000, 200, 5), false)], [slab(field(900, 40, 9), false)]], false)
  const cut = await fuse([[slab(field(2000, 200, 5), true)], [slab(field(900, 40, 9), false)]], false)
  assert.equal(plain.shapes.length, 2)
  assert.deepEqual(plain.spans, [0, 1, 2])
  assert.ok(cut.shapes.length > 30)
  assert.deepEqual(cut.spans, [0, cut.shapes.length - 1, cut.shapes.length])
  assert.deepEqual(cut.geometry.attributes.position.array, plain.geometry.attributes.position.array)
  const [before, after] = [plain, cut].map(({ geometry }) => faces(geometry.index.array, 0, 6000).sort())
  assert.deepEqual(after, before)
  let next = 0
  cut.shapes.forEach((shape, i) => {
    assert.equal(shape.start, next)
    assert.equal(shape.tail, i > 0 && i < cut.shapes.length - 1)
    next += shape.count
  })
  assert.equal(next, cut.geometry.index.count)
})

test('every square knows how far its own triangles go', async () => {
  const { geometry, shapes } = await fuse([[slab(field(3000, 260, 21), true)]], false)
  const { array } = geometry.attributes.position
  for (const { start, count, matrix, center, radius } of shapes) {
    assert.ok(radius < SIDE)
    let most = 0
    for (let i = start; i < start + count; i++) most = Math.max(most, new Vector3().fromArray(array, geometry.index.array[i] * 4).divideScalar(FULL).applyMatrix4(matrix).distanceTo(center))
    assert.ok(Math.abs(most - radius) < 1e-3, `${most} for ${radius}`)
  }
})

const HAZE = 30
const hall = () => slab(new BoxGeometry(60, 4, 24, 300, 20, 120), true)
const spotsOf = ({ geometry, shapes }) => (at) => new Vector3().fromArray(geometry.attributes.position.array, at * 4).divideScalar(FULL).applyMatrix4(shapes[0].matrix)

test('from far away a wide piece is light, closed and in the same place', async () => {
  const pole = slab(new CylinderGeometry(0.12, 0.12, 6, 10).translate(20.25, 9, 5.25), true)
  const { geometry, shapes } = await fuse([[hall(), pole]], false)
  const { array } = geometry.index
  const spot = spotsOf({ geometry, shapes })
  const near = shapes.reduce((sum, { count }) => sum + count, 0)
  const far = shapes.reduce((sum, { far }) => sum + far.count, 0)
  assert.ok(far < near * 0.35, `${far} of ${near}`)
  let next = near
  const known = new Set(Array.from({ length: near }, (_, i) => spot(array[i]).toArray().map((v) => v.toFixed(3)).join()))
  const edges = new Map()
  const low = new Vector3(Infinity, Infinity, Infinity)
  const high = low.clone().negate()
  let sides = 0
  for (const { far: { start, count } } of shapes) {
    assert.equal(start, next)
    next += count
    for (let i = start; i < start + count; i += 3) {
      const points = [0, 1, 2].map((k) => spot(array[i + k]))
      const names = points.map((point) => point.toArray().map((v) => v.toFixed(3)).join())
      for (const name of names) assert.ok(known.has(name), 'a point that the full piece does not have')
      if (Math.hypot(points[0].x - 20.25, points[0].z - 5.25) < 0.2 && points[0].y > 5.9) {
        sides++
        continue
      }
      for (const point of points) low.min(point), high.max(point)
      names.forEach((name, k) => {
        const edge = [name, names[(k + 1) % 3]].sort().join(' ')
        edges.set(edge, (edges.get(edge) ?? 0) + 1)
      })
    }
  }
  assert.equal(next, array.length)
  assert.equal(sides, 20)
  assert.ok([...edges.values()].every((times) => times === 2), 'a hole in the light version')
  assert.ok(low.distanceTo(new Vector3(-30, -2, -12)) < GRAIN && high.distanceTo(new Vector3(30, 2, 12)) < GRAIN, `${low.toArray()} to ${high.toArray()}`)
})

test('near squares are drawn whole and the far ones light', async () => {
  const fused = await fuse([[hall()]], false)
  const batch = new Batch('hall', fused, fused.shapes.map((_, shape) => ({ shape, matrix: new Matrix4() })), null)
  const camera = new PerspectiveCamera(60, 1, 0.1, 2000)
  camera.position.set(-50, 12, 0)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  Batch.camera = camera
  Batch.eye.copy(camera.position)
  const drawn = (haze, joined) => {
    Batch.haze = haze
    Batch.joined = joined
    batch.show(0, 1, false)
    batch.show(0, 1, true)
    batch.intersectsFrustum(new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)))
    batch.onBeforeRender(null, null, camera)
    const many = joined ? batch._mergedDrawCount : batch._multiDrawCount
    return Array.from({ length: many }, (_, i) => [batch._multiDrawStarts[i] / 4, batch._multiDrawCounts[i]])
  }
  const covers = (runs, { start, count }) => runs.some(([from, size]) => from <= start && start + count <= from + size)
  try {
    for (const joined of [true, false]) {
      const whole = drawn(Infinity, joined)
      assert.deepEqual(whole, [[0, fused.shapes.reduce((sum, { count }) => sum + count, 0)]])
      const mixed = drawn(HAZE, joined)
      let light = 0
      for (const shape of fused.shapes) {
        const away = shape.center.distanceTo(camera.position) - shape.radius
        light += away > HAZE ? 1 : 0
        assert.equal(covers(mixed, shape.far), away > HAZE)
        assert.equal(covers(mixed, shape), away <= HAZE)
      }
      assert.ok(light > 0 && light < fused.shapes.length)
      assert.equal(mixed.reduce((sum, [, count]) => sum + count, 0), fused.shapes.reduce((sum, shape) => sum + (shape.center.distanceTo(camera.position) - shape.radius > HAZE ? shape.far.count : shape.count), 0))
    }
  } finally {
    Object.assign(Batch, { haze: Infinity, joined: true, camera: null })
  }
})

test('the ground is drawn once and only where the camera looks', () => {
  assert.deepEqual(arc([0, 0, 0, 0]), [0, 0])
  assert.deepEqual(arc([1, 1, 1, 1]), [0, 4])
  assert.deepEqual(arc([0, 1, 1, 0]), [1, 2])
  assert.deepEqual(arc([1, 0, 0, 1]), [3, 2])
  assert.deepEqual(arc([1, 0, 1, 0, 0, 0]), [0, 3])
  const { index, starts } = weave(32, 16)
  const lap = index.length / 2
  assert.equal(lap, (32 * 32 - 16 * 16) * 6)
  assert.deepEqual(index.slice(0, lap), index.slice(lap))
  assert.equal(new Set(faces(index, 0, lap)).size, lap / 3)
  assert.equal(starts.length, 33)

  const center = new Vector2(64, -32)
  const rings = belts(128, 5, center)
  const camera = new PerspectiveCamera(50, 1.6, 0.1, 2000)
  camera.position.set(66, 20, -30)
  const shares = []
  for (let turn = 0; turn < 16; turn++) {
    camera.rotation.set(-0.2, (turn / 16) * Math.PI * 2, 0, 'YXZ')
    camera.updateMatrixWorld()
    const whole = new Vector3()
    let drawn = 0
    let all = 0
    for (const { geometry, aim } of rings) {
      const { array } = geometry.index
      if (!aim) continue
      aim(camera)
      const { start, count } = geometry.drawRange
      drawn += count
      all += array.length / 2
      const shown = new Set(faces(array, start, count))
      const spots = geometry.attributes.position.array
      for (let i = (turn % 7) * 3; i < array.length / 2; i += 21) {
        whole.set(spots[array[i] * 3] + center.x, 0, spots[array[i] * 3 + 2] + center.y).project(camera)
        if (Math.abs(whole.x) < 1 && Math.abs(whole.y) < 1 && whole.z < 1) assert.ok(shown.has([array[i], array[i + 1], array[i + 2]].join(' ')), 'a visible bit of ground is missing')
      }
    }
    shares.push(drawn / all)
  }
  const share = shares.reduce((sum, one) => sum + one, 0) / shares.length
  assert.ok(share < 0.5, `${Math.round(share * 100)}% of the ground in the usual look`)
})
