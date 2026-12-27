const SMALL = 1.3
const THIN = 0.25
export const SKIN = 0.05

const DIRECTIONS = []
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) if (Math.abs(x) + Math.abs(y) + Math.abs(z) !== 2 || y === 0) DIRECTIONS.push([x, y, z].map((v) => v / Math.hypot(x, y, z)))

export const wrap = (points, directions = DIRECTIONS) => {
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  let mx = 0
  let mz = 0
  for (const p of points) {
    for (let k = 0; k < 3; k++) (low[k] = Math.min(low[k], p[k])), (high[k] = Math.max(high[k], p[k]))
    mx += p[0] / points.length
    mz += p[2] / points.length
  }
  let xx = 0
  let xz = 0
  let zz = 0
  for (const [x, , z] of points) (xx += (x - mx) ** 2), (xz += (x - mx) * (z - mz)), (zz += (z - mz) ** 2)
  const turn = Math.atan2(2 * xz, xx - zz) / 2
  const [ax, az] = [Math.cos(turn), Math.sin(turn)]
  const span = [Infinity, -Infinity, Infinity, -Infinity]
  for (const [x, , z] of points) {
    const along = x * ax + z * az
    const across = z * ax - x * az
    span[0] = Math.min(span[0], along)
    span[1] = Math.max(span[1], along)
    span[2] = Math.min(span[2], across)
    span[3] = Math.max(span[3], across)
  }
  const long = span[1] - span[0]
  const wide = span[3] - span[2]
  if (Math.max(long, wide) < THIN || high[1] - low[1] < 0.12) return null
  if (long < SMALL && wide < SMALL) {
    const along = (span[0] + span[1]) / 2
    const across = (span[2] + span[3]) / 2
    const at = [along * ax - across * az, (low[1] + high[1]) / 2, along * az + across * ax]
    const half = [Math.max(long / 2, SKIN), (high[1] - low[1]) / 2, Math.max(wide / 2, SKIN)]
    return { box: [...at.map((v) => Math.round(v * 100)), Math.round((-turn * 180) / Math.PI), ...half.map((v) => Math.round(v * 100))] }
  }
  const support = (cloud) => {
    const picked = new Map()
    for (const [dx, dy, dz] of directions) {
      const vx = dx * ax - dz * az
      const vz = dx * az + dz * ax
      let best = -Infinity
      let most = null
      for (const p of cloud) {
        const reach = p[0] * vx + p[1] * dy + p[2] * vz
        if (reach > best) (best = reach), (most = p)
      }
      const point = most.slice(0, 3).map((v) => Math.round(v * 100))
      picked.set(point.join(), point)
    }
    return [...picked.values()]
  }
  const fat = support(points).flatMap((p) => [0, 1, 2].flatMap((k) => [-SKIN, SKIN].map((by) => p.map((v, axis) => v / 100 + (axis === k ? by : 0)))))
  const hull = support(fat)
  return thickness(hull) > 3 ? { hull } : null
}

export const unfold = ({ box, hull }) => (box ? { shape: 'box', at: box.slice(0, 3).map((v) => v / 100), yaw: (box[3] * Math.PI) / 180, half: box.slice(4).map((v) => v / 100) } : { shape: 'hull', points: hull.flat().map((v) => v / 100) })

const thickness = (points) => {
  const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const size = (a) => Math.hypot(...a)
  const farthest = (measure) => points.reduce((best, p) => (measure(p) > measure(best) ? p : best))
  const a = points[0]
  const b = farthest((p) => size(minus(p, a)))
  const line = minus(b, a)
  const c = farthest((p) => size(cross(minus(p, a), line)))
  const plane = cross(minus(c, a), line)
  const length = size(plane) || 1
  const away = (p) => Math.abs(minus(p, a).reduce((sum, v, k) => sum + v * plane[k], 0)) / length
  return away(farthest(away))
}

export const flat = ({ box, hull }) => box ?? [...hull[0], ...hull.slice(1).flatMap((p) => p.map((v, k) => v - hull[0][k]))]
