import type { Layout } from '../core/layout'

type Shore = Layout['meres'][number]['shore']

export const MARGIN = 1.8

export const within = (shore: Shore, x: number, z: number) => {
  let inside = false
  for (let i = 0, j = shore.length - 1; i < shore.length; j = i++) {
    const [ax, az] = shore[i]
    const [bx, bz] = shore[j]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside
  }
  return inside
}

export const swell = (shore: Shore, by: number): Shore => {
  const turn = shore.reduce((sum, [x, z], i) => {
    const [nx, nz] = shore[(i + 1) % shore.length]
    return sum + x * nz - nx * z
  }, 0)
  const side = turn > 0 ? by : -by
  return shore.map(([x, z], i) => {
    const [ax, az] = shore[(i + shore.length - 1) % shore.length]
    const [bx, bz] = shore[(i + 1) % shore.length]
    const length = Math.hypot(bx - ax, bz - az) || 1
    return [x + ((bz - az) / length) * side, z - ((bx - ax) / length) * side]
  })
}

export const flooded = (meres: Layout['meres'], cell: number, visit: (x: number, z: number, level: number) => void) => {
  for (const { level, shore } of meres) {
    const wide = swell(shore, MARGIN)
    const xs = wide.map(([x]) => x)
    const zs = wide.map(([, z]) => z)
    const from = (low: number) => (Math.floor(low / cell) + 0.5) * cell
    for (let z = from(Math.min(...zs)); z <= Math.max(...zs); z += cell) {
      for (let x = from(Math.min(...xs)); x <= Math.max(...xs); x += cell) if (within(wide, x, z)) visit(x, z, level)
    }
  }
}
