import '../dev/santuario.hook.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BoxGeometry, BufferAttribute, Group, Mesh, PerspectiveCamera, Texture } from 'three'

const { Batch } = await import('../src/biomes/batch.ts')
const { uFocus } = await import('../src/core/uniforms.ts')
const { Skyline } = await import('../src/terrain/skyline.ts')
const { Vegetation } = await import('../src/vegetation/vegetation.ts')

const SAMPLES = 1025
const EYE = [3, 5, 90]
const LOW = [[0, 2, -100], [30, 2, -130], [-25, 2, -170]]
const TALL = [[12, 60, -100]]
const FRONT = [[-6, 2, 40], [8, 2, 55]]

const visual = Float32Array.from({ length: SAMPLES * SAMPLES }, (_, at) => 2 + 30 * Math.exp(-(((Math.floor(at / SAMPLES) - 512) / 14) ** 2)))
const scene = new Group()
for (const lod of [0, 1, 2]) {
  const geometry = new BoxGeometry(3, 15, 3).translate(0, 7.5, 0)
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(geometry.attributes.position.count * 4).fill(1), 4))
  const mesh = new Mesh(geometry)
  mesh.name = `fir_a_${lod}`
  scene.add(mesh)
}
const camera = new PerspectiveCamera(70, 1, 0.1, 2000)
const ctx = {
  camera,
  assets: { gltf: async () => ({ scene }), texture: async () => new Texture() },
  quality: { tier: 'medium', viewDistance: 1100 },
  renderer: { getDrawingBufferSize: (size) => size.set(1280, 720) }
}
const look = ([x, y, z]) => {
  camera.position.set(x, y, z)
  camera.lookAt(x, y + 3, z - 190)
  camera.updateMatrixWorld()
}
const drawn = (plants, shade) => {
  const names = new Set()
  for (const mesh of plants.group.children) {
    if (mesh.castShadow !== shade) continue
    const { array } = mesh.geometry.attributes.plantPlace.data
    for (let i = 0; i < mesh.geometry.instanceCount; i++) names.add(`${array[i * 8]} ${array[i * 8 + 2]}`)
  }
  return [...names].sort()
}
const names = (...lists) => lists.flat().map(([x, , z]) => `${x} ${z}`).sort()

test('trees behind a ridge are left out, those that look over it stay and every shadow stays', async () => {
  const placed = { fir_a: [...LOW, ...TALL, ...FRONT].flatMap(([x, y, z]) => [x, y, z, 0, 1, 1]) }
  const { skyline } = Batch
  const sky = new Skyline({ visual, samples: SAMPLES, size: SAMPLES - 1 }, [], 256)
  await sky.prepare(() => null)
  try {
    Batch.skyline = null
    uFocus.value.set(0, 2, -25)
    look(EYE)
    const plants = await Vegetation.create(ctx, placed)
    plants.update()
    const all = names(LOW, TALL, FRONT)
    const shadows = drawn(plants, true)
    assert.deepEqual(drawn(plants, false), all)
    assert.ok(shadows.length >= 5, `${shadows}`)
    Batch.skyline = sky
    plants.update()
    assert.deepEqual(drawn(plants, false), all, 'the first look shows everything')
    for (let i = 0; i < 20; i++) {
      sky.update(camera.position, 1 / 60)
      plants.update()
    }
    assert.deepEqual(drawn(plants, false), names(TALL, FRONT))
    assert.deepEqual(drawn(plants, true), shadows)
    look([3, 95, 60])
    plants.update()
    assert.deepEqual(drawn(plants, false), names(LOW, TALL), 'after a jump everything in front of the camera is back at once')
    look(EYE)
    sky.enabled = false
    plants.update()
    assert.deepEqual(drawn(plants, false), all)
    plants.dispose()
  } finally {
    Batch.skyline = skyline
  }
})
