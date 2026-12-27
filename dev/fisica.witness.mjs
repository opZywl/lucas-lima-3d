import { regionOf, triangles } from './fisica.glb.mjs'

const UNSEEN = /glow|beam|shaft|shadow|water|foam|decal/
const TILE = 2
const SPAN = 4096
const MIDDLE = SPAN / 2
const SKY = 40

export const FAR = 2.5

export const createWitness = (regions, ground) => {
  let room = 1 << 21
  let corners = new Float32Array(room * 9)
  let count = 0
  const tiles = new Map()
  const tileOf = (x, z) => (x + MIDDLE) * SPAN + z + MIDDLE
  const keep = (a) => {
    if (Math.min(a[1], a[4], a[7]) > ground.height(a[0], a[2]) + SKY) return
    if (count === room) {
      room *= 2
      const more = new Float32Array(room * 9)
      more.set(corners)
      corners = more
    }
    corners.set(a, count * 9)
    const x1 = Math.floor(Math.max(a[0], a[3], a[6]) / TILE)
    const z1 = Math.floor(Math.max(a[2], a[5], a[8]) / TILE)
    for (let x = Math.floor(Math.min(a[0], a[3], a[6]) / TILE); x <= x1; x++)
      for (let z = Math.floor(Math.min(a[2], a[5], a[8]) / TILE); z <= z1; z++) {
        const key = tileOf(x, z)
        const list = tiles.get(key)
        list ? list.push(count) : tiles.set(key, [count])
      }
    count++
  }
  for (const region of regions) {
    const { movers = [], instances } = regionOf(region)
    const stands = { ...instances }
    for (const { protos, at, yaw = 0, scale = 1, kind, axis } of movers)
      if (at && !(kind === 'spin' && axis !== 'y')) for (const name of protos ?? []) stands[name] = [...(stands[name] ?? []), [at[0], at[1], at[2], yaw, scale]]
    triangles(region, stands, (_, name, material) => (UNSEEN.test(material) ? null : 0), keep)
  }

  const away = (px, py, pz, i) => {
    const o = i * 9
    const ax = corners[o], ay = corners[o + 1], az = corners[o + 2]
    const abx = corners[o + 3] - ax, aby = corners[o + 4] - ay, abz = corners[o + 5] - az
    const acx = corners[o + 6] - ax, acy = corners[o + 7] - ay, acz = corners[o + 8] - az
    const apx = px - ax, apy = py - ay, apz = pz - az
    const d1 = abx * apx + aby * apy + abz * apz
    const d2 = acx * apx + acy * apy + acz * apz
    let v = 0, w = 0
    if (d1 > 0 || d2 > 0) {
      const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz
      const d3 = abx * bpx + aby * bpy + abz * bpz
      const d4 = acx * bpx + acy * bpy + acz * bpz
      const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz
      const d5 = abx * cpx + aby * cpy + abz * cpz
      const d6 = acx * cpx + acy * cpy + acz * cpz
      const vc = d1 * d4 - d3 * d2
      const vb = d5 * d2 - d1 * d6
      const va = d3 * d6 - d5 * d4
      if (d3 >= 0 && d4 <= d3) v = 1
      else if (d6 >= 0 && d5 <= d6) w = 1
      else if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3)
      else if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6)
      else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
        w = (d4 - d3) / (d4 - d3 + d5 - d6)
        v = 1 - w
      } else {
        const all = 1 / (va + vb + vc)
        v = vb * all
        w = vc * all
      }
    }
    return Math.hypot(apx - abx * v - acx * w, apy - aby * v - acy * w, apz - abz * v - acz * w)
  }

  const nearest = (x, y, z, above = -Infinity, enough = 0) => {
    let best = FAR
    for (let i = Math.floor((x - FAR) / TILE); i <= Math.floor((x + FAR) / TILE); i++)
      for (let k = Math.floor((z - FAR) / TILE); k <= Math.floor((z + FAR) / TILE); k++)
        for (const id of tiles.get(tileOf(i, k)) ?? []) {
          const o = id * 9
          if (corners[o + 1] < above && corners[o + 4] < above && corners[o + 7] < above) continue
          const d = away(x, y, z, id)
          if (d < best) best = d
          if (best < enough) return best
        }
    return best
  }

  const visit = ([x0, x1], [y0, y1], [z0, z1], step, each) => {
    const met = new Set()
    for (let i = Math.floor(x0 / TILE); i <= Math.floor(x1 / TILE); i++) for (let k = Math.floor(z0 / TILE); k <= Math.floor(z1 / TILE); k++) for (const id of tiles.get(tileOf(i, k)) ?? []) met.add(id)
    for (const id of met) {
      const o = id * 9
      if (Math.max(corners[o + 1], corners[o + 4], corners[o + 7]) < y0 || Math.min(corners[o + 1], corners[o + 4], corners[o + 7]) > y1) continue
      const ux = corners[o + 3] - corners[o], uy = corners[o + 4] - corners[o + 1], uz = corners[o + 5] - corners[o + 2]
      const vx = corners[o + 6] - corners[o], vy = corners[o + 7] - corners[o + 1], vz = corners[o + 8] - corners[o + 2]
      const n = Math.min(400, Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz)) / step)))
      for (let j = 0; j <= n; j++)
        for (let k = 0; k <= n - j; k++) {
          const x = corners[o] + (ux * j + vx * k) / n
          const y = corners[o + 1] + (uy * j + vy * k) / n
          const z = corners[o + 2] + (uz * j + vz * k) / n
          if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && z >= z0 && z <= z1) each(x, y, z)
        }
    }
  }

  return { nearest, visit, count: () => count }
}
