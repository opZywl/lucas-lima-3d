export interface Box {
  x: number
  z: number
  fx: number
  fz: number
}

export interface Place {
  x: number
  z: number
}

export const CAR = [2.25, 1.2] as const

const crosses = (ax: number, ay: number, bx: number, by: number, long: number, wide: number) => {
  let from = 0
  let to = 1
  for (let k = 0; k < 2; k++) {
    const p = k ? ay : ax
    const d = k ? by - ay : bx - ax
    const h = k ? wide : long
    if (Math.abs(d) < 1e-6) {
      if (Math.abs(p) >= h) return false
      continue
    }
    const u = (-h - p) / d
    const w = (h - p) / d
    from = Math.max(from, Math.min(u, w))
    to = Math.min(to, Math.max(u, w))
  }
  return from < to - 1e-6
}

export function detour(box: Box, from: Place, x: number, z: number, long: number, wide: number, out: Place) {
  out.x = x
  out.z = z
  const { fx, fz } = box
  const pa = (from.x - box.x) * fx + (from.z - box.z) * fz
  const pb = (from.z - box.z) * fx - (from.x - box.x) * fz
  const ta = (x - box.x) * fx + (z - box.z) * fz
  const tb = (z - box.z) * fx - (x - box.x) * fz
  if (!crosses(pa, pb, ta, tb, long, wide)) return false
  let best = Infinity
  for (let k = 0; k < 4; k++) {
    const ca = (k & 1 ? 1 : -1) * (long + 0.35)
    const cb = (k & 2 ? 1 : -1) * (wide + 0.35)
    const near = Math.hypot(ca - pa, cb - pb)
    const pay = near + Math.hypot(ta - ca, tb - cb) + (near < 0.7 ? 40 : 0) + (crosses(pa, pb, ca, cb, long, wide) ? 60 : 0)
    if (pay >= best) continue
    best = pay
    out.x = box.x + fx * ca - fz * cb
    out.z = box.z + fz * ca + fx * cb
  }
  return true
}

export function shun(box: Box, spot: Place, long: number, wide: number) {
  const { fx, fz } = box
  const a = (spot.x - box.x) * fx + (spot.z - box.z) * fz
  const b = (spot.z - box.z) * fx - (spot.x - box.x) * fz
  const la = long - Math.abs(a)
  const lb = wide - Math.abs(b)
  if (la <= 0 || lb <= 0) return false
  const ga = la < lb ? (a < 0 ? -la : la) : 0
  const gb = la < lb ? 0 : b < 0 ? -lb : lb
  spot.x += fx * ga - fz * gb
  spot.z += fz * ga + fx * gb
  return true
}

export function gapTo(box: Box, x: number, z: number, long: number, wide: number) {
  const a = Math.abs((x - box.x) * box.fx + (z - box.z) * box.fz) - long
  const b = Math.abs((z - box.z) * box.fx - (x - box.x) * box.fz) - wide
  return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b)
}

export function nudge(box: Box, body: Place & { yaw: number }, balls: readonly (readonly [ahead: number, r: number])[], long: number, wide: number, most: number) {
  const { fx, fz } = box
  const s = Math.sin(body.yaw)
  const c = Math.cos(body.yaw)
  let deep = 0
  let px = 0
  let pz = 0
  for (const [ahead, r] of balls) {
    const x = body.x - s * ahead - box.x
    const z = body.z - c * ahead - box.z
    const a = x * fx + z * fz
    const b = z * fx - x * fz
    const da = Math.abs(a) - long
    const db = Math.abs(b) - wide
    const out = da > 0 && db > 0
    const gap = out ? Math.hypot(da, db) : Math.max(da, db)
    if (r - gap <= deep) continue
    deep = r - gap
    const na = (out ? da / gap : da > db ? 1 : 0) * Math.sign(a || 1)
    const nb = (out ? db / gap : da > db ? 0 : 1) * Math.sign(b || 1)
    px = fx * na - fz * nb
    pz = fz * na + fx * nb
  }
  if (!deep) return 0
  const step = Math.min(deep, most)
  body.x += px * step
  body.z += pz * step
  return deep
}
