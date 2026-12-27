import { GAP, haunt, roofOf, spanOf } from './fisica.haunted.mjs'
import { createCarver } from './fisica.prisms.mjs'
import { wrap } from './fisica.wrap.mjs'

const BANDS = [
  { from: 0.2, to: 2.6, slack: 0.35, ...createCarver({ cell: 0.2 }) },
  { from: 2.6, to: 5.5, slack: 0.9, ...createCarver({ cell: 0.35 }) },
  { from: 5.5, to: 9, slack: 1.6, ...createCarver({ cell: 0.5 }) },
  { from: 9, to: 60, slack: 2.2, ...createCarver({ cell: 0.5 }) }
]
const CELLS = [0.2, 0.35, 0.5, 0.5]
const LEAST = 0.6
const LID = 0.35
const ROOFED = 0.6
const THICK = 1.2
const LOW = 0.6
const STEP = 0.15
const around = (n, rise) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2), rise, Math.sin((i / n) * Math.PI * 2)])
const ROUND = [[0, 1, 0], [0, -1, 0], ...around(12, 0), ...around(8, 0.8), ...around(8, -0.8)].map((v) => v.map((k) => k / Math.hypot(...v)))

const formOf = ({ shape, quat = [0, 0, 0, 1], yaw, at, half, radius, height, friction }) => {
  if ((shape !== 'box' && shape !== 'cylinder') || friction !== undefined || Math.abs(quat[0]) + Math.abs(quat[2]) > 1e-3) return null
  const turn = yaw ?? 2 * Math.atan2(quat[1], quat[3])
  const [hx, hy, hz] = shape === 'box' ? half : [radius, height / 2, radius]
  if (Math.max(hx, hz) < LEAST) return null
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const holds = (x, z) => {
    const px = (x - at[0]) * c - (z - at[2]) * s
    const pz = (x - at[0]) * s + (z - at[2]) * c
    return shape === 'box' ? Math.abs(px) <= hx + 0.05 && Math.abs(pz) <= hz + 0.05 : px * px + pz * pz <= (radius + 0.05) ** 2
  }
  return { at, turn, half: [hx, hy, hz], holds, low: at[1] - hy, top: at[1] + hy, box: shape === 'box' }
}

const piecesOf = ({ holds, low, top }, [xs, , zs], witness, ground) => {
  const cells = BANDS.map(() => new Map())
  witness.visit(xs, [low - 0.1, top + 0.05], zs, STEP, (x, y, z) => {
    if (!holds(x, z)) return
    const over = y - ground.height(x, z)
    const band = BANDS.findIndex(({ from, to }) => over >= from && over < to)
    if (band < 0) return
    const key = BANDS[band].keyOf(x, z)
    const seen = cells[band].get(key)
    if (!seen) cells[band].set(key, [y, y])
    else {
      seen[0] = Math.min(seen[0], y)
      seen[1] = Math.max(seen[1], y)
    }
  })
  return cells.flatMap((seen, i) => {
    const { slack, cluster, prisms, middle } = BANDS[i]
    const r = CELLS[i] / 2
    return cluster(seen.keys()).flatMap((group) =>
      prisms(group, () => slack).flatMap(({ inside }) => {
        const spots = inside.map((key) => [...middle(key), ...seen.get(key)])
        const points = spots.flatMap(([x, z, a, b]) => {
          const floor = ground.height(x, z)
          return [i === 0 && a - floor < LOW ? floor - 0.3 : a, b].flatMap((y) => [[x - r, y, z - r], [x + r, y, z - r], [x - r, y, z + r], [x + r, y, z + r]])
        })
        const shape = points.length ? wrap(points, ROUND) : null
        return shape ? [shape] : []
      })
    )
  })
}

export const findTrims = ({ physics, witness, owners }) => {
  const trims = []
  for (const { region, index, spec, handle } of owners) {
    const form = formOf(spec)
    if (!form) continue
    const collider = physics.world.getCollider(handle)
    const span = spanOf(physics.R, collider)
    const { all, ghosts, worst } = haunt({ physics, witness, collider, span })
    if (ghosts < 2 || ghosts / all < 0.1 || worst < GAP + 0.1) continue
    const roofed = roofOf(witness, span) > ROOFED
    if (roofed && form.top - form.low < THICK) continue
    const shapes = piecesOf(form, span, witness, physics.ground)
    if (roofed && form.box) shapes.push({ box: [form.at[0], form.top - LID / 2, form.at[2], (form.turn * 180) / Math.PI, form.half[0], LID / 2, form.half[2]].map((v, i) => (i === 3 ? Math.round(v * 10) / 10 : Math.round(v * 100))) })
    trims.push({ region, index, handle, surface: spec.surface, all, ghosts, worst, roofed, shapes })
  }
  return trims
}
