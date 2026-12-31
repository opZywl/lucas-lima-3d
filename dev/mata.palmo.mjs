import { troupe } from './mata.ronda.mjs'

const HEADS = ['R', 'M', 'L']
const START = /^(jaw|tong|eye|lid|brow|earA|earB|ear|head)/
const own = new Map()

function piece(name, wanted) {
  const { cast, hide } = troupe[name]
  const picks = new Set(cast.bones.map(([bone], i) => (wanted(bone) ? i : -1)).filter((i) => i >= 0))
  const [first, count] = hide.cuts[1]
  const seen = new Map()
  const tris = []
  const heavy = (v) => (hide.tie[v * 4 + 2] >= 0.5 ? hide.tie[v * 4] : hide.tie[v * 4 + 1])
  for (let i = first; i < first + count; i += 3) {
    const tri = [hide.index[i], hide.index[i + 1], hide.index[i + 2]]
    if (!tri.every((v) => picks.has(heavy(v)))) continue
    tris.push(tri.map((v) => (seen.has(v) ? seen.get(v) : (seen.set(v, seen.size), seen.size - 1))))
  }
  const list = [...seen.keys()]
  return { hide, list, tris, out: new Float32Array((list.length + tris.length) * 3) }
}

const pieces = {
  snout: piece('wolf', (bone) => /^(head|jaw|tong|fangs|bite|lip|lid|low|ear)/.test(bone)),
  body: piece('dog', (bone) => /^(hips|spine|chest)/.test(bone)),
  ...Object.fromEntries(HEADS.map((tag) => [tag, piece('dog', (bone) => START.test(bone) && bone.replace(START, '').startsWith(tag))]))
}

function wear({ hide, list, tris, out }, quad) {
  const { bones } = quad
  if (!own.has(bones)) own.set(bones, new Float32Array(bones.count * 12))
  const data = own.get(bones)
  bones.write(data)
  const c = Math.cos(quad.yaw)
  const s = Math.sin(quad.yaw)
  const { position, tie } = hide
  list.forEach((v, n) => {
    const x = position[v * 3]
    const y = position[v * 3 + 1]
    const z = position[v * 3 + 2]
    const a = tie[v * 4] * 12
    const b = tie[v * 4 + 1] * 12
    const k = tie[v * 4 + 2]
    const at = (r) => (data[a + r] * x + data[a + r + 1] * y + data[a + r + 2] * z + data[a + r + 3]) * k + (data[b + r] * x + data[b + r + 1] * y + data[b + r + 2] * z + data[b + r + 3]) * (1 - k)
    const [mx, my, mz] = [at(0), at(4), at(8)]
    out[n * 3] = mx * c + mz * s + quad.x
    out[n * 3 + 1] = my + quad.y
    out[n * 3 + 2] = -mx * s + mz * c + quad.z
  })
  tris.forEach((tri, i) => {
    const n = (list.length + i) * 3
    for (let k = 0; k < 3; k++) out[n + k] = (out[tri[0] * 3 + k] + out[tri[1] * 3 + k] + out[tri[2] * 3 + k]) / 3
  })
  return out
}

const middle = (cloud) => {
  const at = [0, 0, 0]
  for (let i = 0; i < cloud.length; i++) at[i % 3] += (cloud[i] * 3) / cloud.length
  return at
}

function apart(a, b) {
  const [p, q] = [middle(a), middle(b)]
  const far = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
  if (far > 4.5) return far - 3
  let best = 1e9
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i]
    const y = a[i + 1]
    const z = a[i + 2]
    for (let j = 0; j < b.length; j += 3) {
      const d = (x - b[j]) ** 2 + (y - b[j + 1]) ** 2 + (z - b[j + 2]) ** 2
      if (d < best) best = d
    }
  }
  return Math.sqrt(best)
}

export function breath({ dog, wolf }, parts = ['R', 'M', 'L', 'body']) {
  const face = wear(pieces.snout, wolf.quad)
  return Object.fromEntries(parts.map((name) => [name, apart(face, wear(pieces[name], dog.quad))]))
}
