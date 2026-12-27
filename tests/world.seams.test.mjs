import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three'
import { read } from '../dev/fisica.glb.mjs'
import { REGIONS } from '../dev/fisica.island.ts'
import { fuse } from '../src/biomes/fuse.ts'
import { FULL, RULE, notch, onRule } from '../src/biomes/ruler.ts'

const nodesOf = (region) => {
  const file = read(`public/assets/biomes/${region}.glb`)
  return JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()).nodes.filter(({ name = '' }) => name.startsWith('static/'))
}

const piece = (points) => {
  const low = [0, 1, 2].map((k) => Math.min(...points.map((p) => p[k])))
  const high = [0, 1, 2].map((k) => Math.max(...points.map((p) => p[k])))
  const middle = low.map((v, k) => onRule((v + high[k]) / 2))
  const step = notch(Math.max(...low.map((v, k) => high[k] - v)) / 2 + RULE)
  const codes = Int16Array.from(points.flat(), (v, i) => Math.round((v - middle[i % 3]) / step))
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(codes, 3, true))
  geometry.setIndex([0, 1, 2, 1, 3, 2])
  return { geometry, matrix: new Matrix4().makeTranslation(...middle).scale(new Vector3().setScalar(step * FULL)), row: 0, span: 1, baked: false }
}

test('every fixed piece of the world is measured with the same ruler', () => {
  for (const region of REGIONS) {
    const nodes = nodesOf(region)
    assert.ok(nodes.length > 50)
    for (const { name, scale, translation = [0, 0, 0] } of nodes) {
      const power = Math.log2(scale[0] / FULL)
      assert.ok(Math.abs(power - Math.round(power)) < 1e-6, `${region} ${name} has a ruler of its own`)
      for (const v of translation) assert.ok(Math.abs(v / RULE - Math.round(v / RULE)) < 1e-3, `${region} ${name} starts off the ruler`)
    }
  }
})

test('neighbour pieces still meet after the engine packs them again', async () => {
  const edge = [[320.0703125, 32.3671875, -186.8203125], [317.02734375, 32.53515625, -191.71484375]]
  const wide = piece([[193.4, 21.2, -260.1], ...edge, [262.3, 30.9, -301.7]])
  const small = piece([...edge, [322.8, 32.1, -192.9], [321.4, 32.2, -188.3]])
  const { geometry, shapes } = await fuse([[wide], [small]], false)
  const { array } = geometry.attributes.position
  const at = (shape, vertex) => new Vector3().fromArray(array, vertex * 4).divideScalar(FULL).applyMatrix4(shapes[shape].matrix)
  for (const [i, spot] of edge.entries()) {
    assert.ok(at(0, 1 + i).distanceTo(new Vector3(...spot)) < 1e-6)
    assert.ok(at(1, i + 4).distanceTo(new Vector3(...spot)) < 1e-6)
  }
  for (const shape of shapes) for (let vertex = shape === shapes[0] ? 0 : 4, last = vertex + 4; vertex < last; vertex++) {
    const spot = at(shapes.indexOf(shape), vertex)
    assert.ok(spot.distanceTo(shape.center) <= shape.radius + 1e-3)
    assert.ok(spot.y >= shape.center.y - shape.foot - 1e-3)
  }
})
