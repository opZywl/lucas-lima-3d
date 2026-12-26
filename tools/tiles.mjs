import { PAINTS } from '../src/core/palette.ts'
import { TILE } from '../src/biomes/tile.ts'

const paintOf = (node) => {
  for (let up = node; up; up = up.getParentNode()) {
    const name = up.getExtras().name ?? up.getName()
    if (/^(static|proto)\//.test(name)) return name.split('/')[2]
  }
  return ''
}

const rooted = (parent, i) => {
  while (parent[i] !== i) i = parent[i] = parent[parent[i]]
  return i
}

function pieces(ids, count) {
  const parent = new Int32Array(count)
  for (let i = 0; i < count; i++) parent[i] = i
  for (let t = 0; t < ids.length; t += 3) {
    const root = rooted(parent, ids[t])
    parent[rooted(parent, ids[t + 1])] = root
    parent[rooted(parent, ids[t + 2])] = root
  }
  return Int32Array.from(parent, (_, i) => rooted(parent, i))
}

export function tiles(doc) {
  let kept = 0
  let total = 0
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh()
    if (!mesh) continue
    const span = PAINTS[paintOf(node)]?.[2] ?? 4
    for (const prim of mesh.listPrimitives()) {
      const uv = prim.getAttribute('TEXCOORD_0')
      if (!(uv?.getArray() instanceof Float32Array)) continue
      const from = uv.getArray()
      const count = uv.getCount()
      const piece = pieces(prim.getIndices()?.getArray() ?? [], count)
      const low = new Float32Array(count * 2).fill(Infinity)
      for (let i = 0; i < count * 2; i++) {
        const at = piece[i >> 1] * 2 + (i & 1)
        low[at] = Math.min(low[at], from[i] / span)
      }
      const codes = Float32Array.from(from, (value, i) => Math.round((value / span - Math.floor(low[piece[i >> 1] * 2 + (i & 1)])) * TILE))
      total += count
      if (codes.some((code) => code > 32767)) {
        kept += count
        continue
      }
      uv.setArray(Int16Array.from(codes)).setNormalized(false)
    }
  }
  return { kept, total }
}
