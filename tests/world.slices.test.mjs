import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferAttribute, BufferGeometry, Matrix4, PerspectiveCamera, Vector2, Vector3 } from 'three'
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
