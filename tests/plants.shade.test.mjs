import '../dev/santuario.hook.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BoxGeometry, BufferAttribute, Group, Mesh, OrthographicCamera, PerspectiveCamera, Texture, Vector3 } from 'three'

const { uFocus } = await import('../src/core/uniforms.ts')
const { Vegetation } = await import('../src/vegetation/vegetation.ts')

const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const scene = new Group()
for (const lod of [0, 1, 2]) {
  const geometry = new BoxGeometry(3, 15, 3).translate(0, 7.5, 0)
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(geometry.attributes.position.count * 4).fill(1), 4))
  const mesh = new Mesh(geometry)
  mesh.name = `fir_a_${lod}`
  scene.add(mesh)
}
const camera = new PerspectiveCamera(70, 1.6, 0.1, 2000)
const ctx = {
  camera,
  assets: { gltf: async () => ({ scene }), texture: async () => new Texture() },
  quality: { tier: 'high', viewDistance: 1800 },
  renderer: { getDrawingBufferSize: (size) => size.set(1280, 720) }
}
const ring = (size) => {
  const own = new OrthographicCamera(-size, size, size, -size, 0.5, 840)
  own.userData.shade = { least: 0 }
  return own
}
const follow = (own, sun) => {
  own.position.copy(uFocus.value).addScaledVector(sun, 420)
  own.lookAt(uFocus.value)
  own.updateMatrixWorld()
}
const cast = (plants, own) => {
  const names = new Set()
  for (const mesh of plants.group.children) {
    if (!mesh.castShadow || !mesh.visible) continue
    mesh.onBeforeRender(null, null, own)
    const { array } = mesh.geometry.attributes.plantPlace.data
    for (let i = 0; i < mesh.geometry.instanceCount; i++) names.add(`${array[i * 8]} ${array[i * 8 + 2]}`)
  }
  return names
}

test('each shadow ring gets every tree that can shade it and leaves out the rest', async () => {
  const random = dice(9)
  const spots = Array.from({ length: 5000 }, () => [Math.fround((random() - 0.5) * 900), Math.fround(random() * 30), Math.fround((random() - 0.5) * 900)])
  const plants = await Vegetation.create(ctx, { fir_a: spots.flatMap(([x, y, z]) => [x, y, z, 0, 1, 1]) })
  const [near, far] = [ring(26), ring(150)]
  const sun = new Vector3()
  const spot = new Vector3()
  let sent = 0
  let whole = 0
  for (let turn = 0; turn < 40; turn++) {
    if (turn % 4 === 0) {
      const heading = random() * 6.283
      const rise = 0.25 + random()
      sun.set(Math.cos(heading) * Math.cos(rise), Math.sin(rise), Math.sin(heading) * Math.cos(rise))
      uFocus.value.set((random() - 0.5) * 500, 10, (random() - 0.5) * 500)
    } else uFocus.value.x += 0.9
    follow(near, sun)
    follow(far, sun)
    camera.position.copy(uFocus.value).add(new Vector3(0, 4, 8))
    camera.lookAt(uFocus.value)
    camera.updateMatrixWorld()
    plants.update()
    const lists = [near, far].map((own) => [own, cast(plants, own)])
    if (!turn) {
      plants.update()
      continue
    }
    if (turn % 4 === 0) {
      plants.update()
      for (const pair of lists) pair[1] = cast(plants, pair[0])
    }
    for (const [own, names] of lists) {
      let needed = 0
      for (const [x, y, z] of spots) {
        if (Math.hypot(x - uFocus.value.x, z - uFocus.value.z) > 325) continue
        spot.set(x, y + 7.5, z).applyMatrix4(own.matrixWorldInverse)
        if (Math.max(Math.abs(spot.x), Math.abs(spot.y)) > own.right + 7) continue
        needed++
        assert.ok(names.has(`${x} ${z}`), `turn ${turn}: the tree at ${x.toFixed(1)} ${z.toFixed(1)} has no shadow in the ring of ${own.right}`)
      }
      assert.ok(needed > 0)
      if (own === near) {
        sent += names.size
        whole += cast(plants, far).size
      }
    }
  }
  assert.ok(sent < whole * 0.35, `${sent} of ${whole}`)
  plants.dispose()
})
