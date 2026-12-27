import { FULL, RULE, notch, onRule } from '../src/biomes/ruler.ts'

const CELL = 0.01
const SAME = 0.001
const SPARE = 1.26

const placeOf = (x, y, z) => (Math.floor(x / CELL) + 65536) + (Math.floor(y / CELL) + 65536) * 131072 + (Math.floor(z / CELL) + 65536) * 131072 * 131072

const grow = (low, high, points) => {
  for (let i = 0; i < points.length; i++) {
    low[i % 3] = Math.min(low[i % 3], points[i])
    high[i % 3] = Math.max(high[i % 3], points[i])
  }
}
const reachOf = (low, high) => Math.max(...low.map((v, k) => (high[k] - v) / 2)) + 4 * RULE

export function cut(doc) {
  const parts = []
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh()
    if (!mesh || !node.getName().startsWith('static/')) continue
    const prims = mesh.listPrimitives()
    if (prims.some((prim) => prim.listTargets().length || !(prim.getAttribute('POSITION').getArray() instanceof Float32Array))) continue
    parts.push({ node, matrix: node.getMatrix(), prims: prims.map((prim) => ({ prim, points: Float64Array.from(prim.getAttribute('POSITION').getArray()) })) })
  }
  const cells = new Map()
  for (const part of parts) {
    const low = [Infinity, Infinity, Infinity]
    const high = [-Infinity, -Infinity, -Infinity]
    const name = part.node.getName().split('/')[1]
    const cell = cells.get(name) ?? { low: low.slice(), high: high.slice() }
    cells.set(name, cell)
    for (const { points } of part.prims) {
      grow(low, high, points)
      grow(cell.low, cell.high, points)
    }
    part.middle = low.map((v, k) => (v + high[k]) / 2)
    part.step = notch(reachOf(low, high), SPARE)
  }
  const rule = Math.max(RULE, ...parts.map(({ step }) => step), ...[...cells.values()].map(({ low, high }) => notch(reachOf(low, high))))
  const leads = new Map()
  let joined = 0
  const find = (x, y, z) => {
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) {
      for (const lead of leads.get(placeOf(x + i * CELL, y + j * CELL, z + k * CELL)) ?? []) if (Math.abs(lead.x - x) < SAME && Math.abs(lead.y - y) < SAME && Math.abs(lead.z - z) < SAME) return lead
    }
    return null
  }
  const each = (visit) => parts.forEach((part, owner) => {
    for (const { points } of part.prims) for (let i = 0; i < points.length; i += 3) visit(points, i, owner)
  })
  each((points, i, owner) => {
    const [x, y, z] = points.subarray(i, i + 3)
    const lead = find(x, y, z)
    if (lead) {
      if (lead.owner !== owner) lead.shared = true
      return
    }
    const place = placeOf(x, y, z)
    const fresh = { x, y, z, owner, shared: false }
    const list = leads.get(place)
    if (list) list.push(fresh)
    else leads.set(place, [fresh])
  })
  each((points, i) => {
    const lead = find(points[i], points[i + 1], points[i + 2])
    if (!lead?.shared) return
    joined++
    points[i] = onRule(lead.x, rule)
    points[i + 1] = onRule(lead.y, rule)
    points[i + 2] = onRule(lead.z, rule)
  })
  for (const part of parts) part.middle = part.middle.map((v) => onRule(v, rule))
  return { parts, rule, joined }
}

export function sew({ parts }) {
  for (const { node, matrix, prims, middle, step } of parts) {
    for (const { prim, points } of prims) {
      const position = prim.getAttribute('POSITION')
      if (position.getCount() * 3 !== points.length) throw new Error(`${node.getName()}: pontos mudaram no meio do caminho`)
      const codes = Int16Array.from(points, (value, i) => Math.round((value - middle[i % 3]) / step))
      if (codes.some((code) => code === -32768)) throw new Error(`${node.getName()}: ponto fora da malha`)
      position.setArray(codes).setNormalized(true)
    }
    node.setMatrix(matrix)
    node.setTranslation(middle.map((v, k) => v + node.getTranslation()[k]))
    node.setScale([step * FULL, step * FULL, step * FULL])
  }
}
