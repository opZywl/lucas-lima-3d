import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, dequantize, flatten, join, meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions'
import draco3d from 'draco3dgltf'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const [source, target = 'public/assets/blast/yeezy.glb'] = process.argv.slice(2)
const LONG = 1.6
const RATIO = 0.42
const WAYS = 26
const CUTS = [[-0.5, -0.12], [-0.16, 0.2], [0.16, 0.5]]

if (!source) {
  console.log('uso: node tools/yeezy.mjs <modelo.glb> [saida.glb]')
  process.exit(1)
}

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule(), 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(source)
const root = doc.getRoot()
for (const extension of root.listExtensionsUsed()) if (extension.extensionName === 'KHR_draco_mesh_compression') extension.dispose()
for (const material of root.listMaterials()) {
  material.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setMetallicFactor(0).setRoughnessFactor(0.85).setDoubleSided(false)
}
for (const mesh of root.listMeshes()) for (const part of mesh.listPrimitives()) part.setAttribute('TANGENT', null)
await doc.transform(flatten(), dequantize(), join(), weld(), dedup(), simplify({ simplifier: MeshoptSimplifier, ratio: RATIO, error: 0.004, lockBorder: false }), prune())

const node = root.listNodes().find((item) => item.getMesh())
const part = node.getMesh().listPrimitives()[0]
const spots = part.getAttribute('POSITION')
const matrix = node.getWorldMatrix()
const list = []
const low = [Infinity, Infinity, Infinity]
const high = [-Infinity, -Infinity, -Infinity]
for (let i = 0; i < spots.getCount(); i++) {
  const [x, y, z] = spots.getElement(i, [])
  const p = [0, 1, 2].map((k) => matrix[k] * x + matrix[4 + k] * y + matrix[8 + k] * z + matrix[12 + k])
  p.forEach((v, k) => {
    low[k] = Math.min(low[k], v)
    high[k] = Math.max(high[k], v)
  })
  list.push(p)
}
const scale = LONG / (high[2] - low[2])
const middle = low.map((v, k) => (v + high[k]) / 2)
list.forEach((p, i) => {
  for (let k = 0; k < 3; k++) p[k] = (p[k] - middle[k]) * scale
  spots.setElement(i, p)
})
node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1])
const size = high.map((v, k) => +((v - low[k]) * scale).toFixed(4))

const ways = []
for (let i = 0; i < WAYS; i++) {
  const y = 1 - (2 * (i + 0.5)) / WAYS
  const r = Math.sqrt(1 - y * y)
  const turn = i * Math.PI * (3 - Math.sqrt(5))
  ways.push([Math.cos(turn) * r, y, Math.sin(turn) * r])
}
const hulls = CUTS.map(([from, to]) => {
  const slice = list.filter((p) => p[2] >= from * LONG && p[2] <= to * LONG)
  const picked = new Map()
  for (const way of ways) {
    let best = null
    let far = -Infinity
    for (const p of slice) {
      const reach = p[0] * way[0] + p[1] * way[1] + p[2] * way[2]
      if (reach > far) [far, best] = [reach, p]
    }
    picked.set(best.map((v) => v.toFixed(3)).join(), best)
  }
  return [...picked.values()].flat().map((v) => +v.toFixed(3))
})
node.setName('yeezy').setExtras({ hulls, size })
node.getMesh().setName('yeezy')
await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 88 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }))
await io.write(target, doc)
const faces = root.listMeshes()[0].listPrimitives()[0].getIndices().getCount() / 3
console.log(target, `${faces} triangulos`, `${spots.getCount()} vertices`, size, hulls.map((hull) => hull.length / 3))
