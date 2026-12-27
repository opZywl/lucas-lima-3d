const SPAN = 8192
const ANGLES = 16
const DEEPEST = 14

export const createCarver = ({ cell, seal = 3, sparse = 4, corners = 9, speck = 0.06 }) => {
  const keyOf = (x, z) => (Math.floor(x / cell) + SPAN / 2) * SPAN + Math.floor(z / cell) + SPAN / 2
  const columnOf = (key) => Math.floor(key / SPAN) - SPAN / 2
  const rowOf = (key) => (key % SPAN) - SPAN / 2
  const middle = (key) => [(columnOf(key) + 0.5) * cell, (rowOf(key) + 0.5) * cell]

  const cluster = (cells, reach) => {
    const steps = []
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) if ((i || j) && i * i + j * j <= reach * reach + 1) steps.push(i * SPAN + j)
    const left = new Set(cells)
    const groups = []
    while (left.size) {
      const [first] = left
      left.delete(first)
      const group = [first]
      for (let i = 0; i < group.length; i++) for (const by of steps) if (left.delete(group[i] + by)) group.push(group[i] + by)
      groups.push(group)
    }
    return groups
  }

  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const hullOf = (points) => {
    const sorted = points.sort((a, b) => a[0] - b[0] || a[1] - b[1])
    const half = (list) => {
      const out = []
      for (const p of list) {
        while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop()
        out.push(p)
      }
      out.pop()
      return out
    }
    return [...half(sorted), ...half(sorted.toReversed())]
  }
  const fewer = (ring) => {
    while (ring.length > 3) {
      const loss = ring.map((p, i) => cross(ring.at(i - 1), p, ring[(i + 1) % ring.length]) / 2)
      const least = loss.indexOf(Math.min(...loss))
      if (ring.length <= corners && loss[least] > speck) break
      ring.splice(least, 1)
    }
    return ring
  }

  const far = (wide, tall, filled) => {
    const out = new Float32Array(wide * tall).fill(1e6)
    for (let i = 0; i < out.length; i++) if (filled(i)) out[i] = 0
    const pass = (from, to, by, near) => {
      for (let j = from[1]; j !== to[1]; j += by)
        for (let i = from[0]; i !== to[0]; i += by) {
          const at = j * wide + i
          for (const [di, dj, cost] of near) {
            const x = i + di
            const y = j + dj
            if (x >= 0 && y >= 0 && x < wide && y < tall) out[at] = Math.min(out[at], out[y * wide + x] + cost)
          }
        }
    }
    const D = Math.SQRT2
    pass([0, 0], [wide, tall], 1, [[-1, 0, 1], [0, -1, 1], [-1, -1, D], [1, -1, D]])
    pass([wide - 1, tall - 1], [-1, -1], -1, [[1, 0, 1], [0, 1, 1], [1, 1, D], [-1, 1, D]])
    return out
  }

  const silhouette = (group) => {
    const columns = group.map(columnOf)
    const rows = group.map(rowOf)
    const pad = seal + 2
    const left = Math.min(...columns) - pad
    const top = Math.min(...rows) - pad
    const wide = Math.max(...columns) - left + pad + 1
    const tall = Math.max(...rows) - top + pad + 1
    const seen = new Uint8Array(wide * tall)
    group.forEach((_, i) => (seen[(rows[i] - top) * wide + columns[i] - left] = 1))
    const near = far(wide, tall, (i) => seen[i])
    const open = [0]
    const outside = new Uint8Array(wide * tall)
    outside[0] = 1
    while (open.length) {
      const at = open.pop()
      const i = at % wide
      const j = (at - i) / wide
      for (const [x, y] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
        const next = y * wide + x
        if (x < 0 || y < 0 || x >= wide || y >= tall || outside[next] || near[next] <= seal) continue
        outside[next] = 1
        open.push(next)
      }
    }
    const back = far(wide, tall, (i) => outside[i])
    const solid = new Uint8Array(wide * tall)
    for (let i = 0; i < solid.length; i++) solid[i] = seen[i] || (!outside[i] && back[i] > seal) ? 1 : 0
    return { left, top, wide, tall, solid, gap: far(wide, tall, (i) => solid[i]) }
  }

  const shell = (cells) => {
    const ends = new Map()
    for (const [i, j] of cells) {
      const end = ends.get(j)
      if (!end) ends.set(j, [i, i])
      else (end[0] = Math.min(end[0], i)), (end[1] = Math.max(end[1], i))
    }
    return hullOf([...ends].flatMap(([j, [a, b]]) => [[a, j], [a, j + 1], [b + 1, j], [b + 1, j + 1]]))
  }

  const covers = (ring, x, y) => ring.every((p, k) => cross(p, ring[(k + 1) % ring.length], [x, y]) > 0)
  const drowned = (ring, waters) => waters.filter(([x, y]) => covers(ring, x, y))
  const most = (waters) => waters.reduce((best, water) => (water[2] > best[2] ? water : best), [0, 0, 0])

  const carve = (cells, waters, depth, out) => {
    const ring = shell(cells)
    const inside = drowned(ring, waters)
    if (!inside.length || depth === DEEPEST || cells.length < 8) {
      out.push({ ring, cells })
      return
    }
    const [x, y] = most(inside)
    let best = null
    for (let k = 0; k < ANGLES; k++) {
      const nx = Math.cos((k * Math.PI) / ANGLES)
      const ny = Math.sin((k * Math.PI) / ANGLES)
      const sides = [[], []]
      for (const one of cells) sides[(one[0] + 0.5 - x) * nx + (one[1] + 0.5 - y) * ny > 0 ? 1 : 0].push(one)
      if (!sides[0].length || !sides[1].length) continue
      const [a, b] = sides.map((side) => {
        const left = drowned(shell(side), inside)
        return most(left)[2] * 4 + Math.sqrt(left.length)
      })
      const score = a + b
      if (!best || score < best.score) best = { score, sides }
    }
    if (!best) out.push({ ring, cells })
    else for (const side of best.sides) carve(side, inside, depth + 1, out)
  }

  const boxOf = (ring) => [0, 1].map((k) => ring.reduce((span, p) => [Math.min(span[0], p[k]), Math.max(span[1], p[k])], [Infinity, -Infinity]))
  const mend = (parts, waters) => {
    const list = parts.map((part) => ({ ...part, box: boxOf(part.ring) }))
    list.sort((a, b) => a.cells.length - b.cells.length)
    for (let i = 0; i < list.length; i++) {
      const one = list[i]
      let best = null
      for (let j = 0; j < list.length; j++) {
        const two = list[j]
        if (i === j || [0, 1].some((k) => one.box[k][0] > two.box[k][1] + seal || two.box[k][0] > one.box[k][1] + seal)) continue
        const ring = hullOf([...one.ring, ...two.ring])
        if (drowned(ring, waters).length) continue
        if (!best || two.cells.length < list[best.j].cells.length) best = { j, ring }
      }
      if (!best) continue
      const two = list[best.j]
      list[best.j] = { ring: best.ring, cells: [...two.cells, ...one.cells], box: boxOf(best.ring) }
      list.splice(i, 1)
      list.sort((a, b) => a.cells.length - b.cells.length)
      i = -1
    }
    return list
  }

  const prisms = (group, slack) => {
    const { left, top, wide, tall, solid, gap } = silhouette(group)
    const loose = slack(Math.max(wide, tall) * cell)
    const rim = []
    const waters = []
    for (let at = 0; at < solid.length; at++)
      if (!solid[at]) gap[at] * cell > loose && waters.push([(at % wide) + 0.5, Math.floor(at / wide) + 0.5, gap[at]])
      else {
        const i = at % wide
        const j = Math.floor(at / wide)
        if ((i % sparse === 0 && j % sparse === 0) || !(solid[at - 1] && solid[at + 1] && solid[at - wide] && solid[at + wide])) rim.push([i, j])
      }
    const deep = drowned(shell(rim), waters)
    const parts = []
    carve(rim, deep, 0, parts)
    return mend(parts, deep).map(({ ring }) => {
      const inside = group.filter((key) => covers(ring, columnOf(key) - left + 0.5, rowOf(key) - top + 0.5))
      const outline = inside.length ? fewer(ring).map(([i, j]) => [(i + left) * cell, (j + top) * cell]) : []
      const [wideX, wideZ] = outline.length ? [0, 1].map((k) => Math.max(...outline.map((p) => p[k])) - Math.min(...outline.map((p) => p[k]))) : [0, 0]
      return { inside, outline, wide: Math.max(wideX, wideZ) }
    })
  }

  return { keyOf, middle, cluster: (cells) => cluster(cells, seal), prisms }
}
