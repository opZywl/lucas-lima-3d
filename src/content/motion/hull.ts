export interface Shell {
  positions: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number }
  index: ArrayLike<number> | null
}

export interface Hull {
  rim: number
  lid: number[] | null
}

const SECTORS = 24
const OUTER = 0.72
const INSET = 0.93
const RAYS = 7

const sectorOf = (x: number, z: number) => Math.floor(((Math.atan2(z, x) / Math.PI + 1) / 2) * SECTORS) % SECTORS

function depthInside(shells: Shell[], long: number, wide: number, rim: number, floor: number) {
  const tops = new Float32Array(RAYS * RAYS).fill(-Infinity)
  const spots: [number, number][] = []
  for (let i = 0; i < RAYS * RAYS; i++) spots.push([((i % RAYS) / (RAYS - 1) - 0.5) * wide * 0.8, (Math.floor(i / RAYS) / (RAYS - 1) - 0.5) * long * 0.9])
  for (const { positions, index } of shells) {
    const count = index ? index.length : positions.count
    for (let i = 0; i + 2 < count; i += 3) {
      const a = index ? index[i] : i
      const b = index ? index[i + 1] : i + 1
      const c = index ? index[i + 2] : i + 2
      const ax = positions.getX(a)
      const az = positions.getZ(a)
      const bx = positions.getX(b) - ax
      const bz = positions.getZ(b) - az
      const cx = positions.getX(c) - ax
      const cz = positions.getZ(c) - az
      const area = bx * cz - bz * cx
      if (Math.abs(area) < 1e-10) continue
      const ay = positions.getY(a)
      const by = positions.getY(b) - ay
      const cy = positions.getY(c) - ay
      for (let k = 0; k < spots.length; k++) {
        const px = spots[k][0] - ax
        const pz = spots[k][1] - az
        const s = (px * cz - pz * cx) / area
        const t = (bx * pz - bz * px) / area
        if (s < 0 || t < 0 || s + t > 1) continue
        const y = ay + by * s + cy * t
        if (y > tops[k]) tops[k] = y
      }
    }
  }
  const deep = rim - Math.max(0.06, (rim - floor) * 0.22)
  let open = 0
  for (const top of tops) if (top > -Infinity && top < deep) open++
  return open / tops.length
}

export function hullOf(shells: Shell[], long: number, wide: number, floor: number): Hull {
  const top = new Float32Array(SECTORS).fill(-Infinity)
  for (const { positions } of shells) {
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i)
      const z = positions.getZ(i)
      const u = x / Math.max(1e-3, wide)
      const v = z / Math.max(1e-3, long)
      if (u * u + v * v < OUTER * OUTER) continue
      const sector = sectorOf(u, v)
      const y = positions.getY(i)
      if (y > top[sector]) top[sector] = y
    }
  }
  const known = [...top].filter((value) => value > -Infinity).sort((a, b) => a - b)
  if (known.length < 4) return { rim: 0, lid: null }
  const rim = known[Math.floor(known.length * 0.2)]
  if (rim <= 0.02 || depthInside(shells, long, wide, rim, floor) < 0.4) return { rim, lid: null }
  const edge: [number, number, number, number][] = Array.from({ length: SECTORS }, () => [0, 0, 0, 0])
  for (const { positions } of shells) {
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i)
      const y = positions.getY(i)
      const z = positions.getZ(i)
      const u = x / Math.max(1e-3, wide)
      const v = z / Math.max(1e-3, long)
      const sector = sectorOf(u, v)
      if (top[sector] === -Infinity || y > rim + (top[sector] - rim) * 1.01 || y < rim * 0.86) continue
      const away = u * u + v * v
      if (away > edge[sector][3]) edge[sector] = [x, Math.min(y, top[sector]), z, away]
    }
  }
  const ring = edge.filter((spot) => spot[3] > 0.02)
  if (ring.length < 6) return { rim, lid: null }
  const lid: number[] = []
  const height = ring.reduce((sum, spot) => sum + spot[1], 0) / ring.length - 0.01
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]
    const b = ring[(i + 1) % ring.length]
    lid.push(0, height, 0, b[0] * INSET, b[1] - 0.01, b[2] * INSET, a[0] * INSET, a[1] - 0.01, a[2] * INSET)
  }
  return { rim, lid }
}
