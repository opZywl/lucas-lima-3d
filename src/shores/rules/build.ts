import { unit } from '../../physics/math.ts'
import type { StaticSpec } from '../../physics/shapes.ts'
import type { ExitSpec, Stand } from './exits.ts'
import type { RaftFeel, RaftPart } from './raft.ts'

export const DECK = 4.7
export const STEP_IN = 4.25
export const RAMP_WIDE = 4
export const DOCK = 4.4
export const FREEBOARD = 0.72
export const KEEL = -0.98
export const SKIRT = DOCK + (FREEBOARD - KEEL) / Math.tan((16 * Math.PI) / 180)

export const ring = (radius: number, y: number, count: number, out: number[] = []) => {
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.5) / count) * Math.PI * 2
    out.push(Math.cos(a) * radius, y, Math.sin(a) * radius)
  }
  return out
}

export const dockPoints = () => {
  const out: number[] = []
  ring(DOCK, FREEBOARD, 20, out)
  ring(SKIRT, KEEL, 20, out)
  ring(SKIRT - 0.4, KEEL - 0.5, 20, out)
  return new Float32Array(out)
}

export const padSolids = (spec: Stand): StaticSpec[] => {
  const [x, y, z] = spec.pad
  const low = Math.min(...spec.ground)
  const height = Math.max(0.6, y - low + 0.7)
  const fx = -Math.sin(spec.yaw)
  const fz = -Math.cos(spec.yaw)
  const reach = 4.4 + spec.ramp + 0.25
  const half = RAMP_WIDE / 2
  const points: number[] = []
  const slope = (y - spec.foot) / (4.4 + spec.ramp - STEP_IN)
  for (const [far, top] of [[STEP_IN - 0.6, y - 0.004], [STEP_IN, y - 0.004], [reach, spec.foot - 0.02 - slope * 0.25]])
    for (const side of [-half, half]) for (const deep of [0, 0.7]) points.push(x + fx * far - fz * side, top - deep, z + fz * far + fx * side)
  return [
    { shape: 'cylinder', surface: 'wood', at: [x, y - height / 2, z], radius: DECK, height },
    { shape: 'hull', surface: 'wood', points: new Float32Array(points) }
  ]
}

const GLADE = 13

export const clearings = (exits: readonly ExitSpec[]) =>
  exits.flatMap(({ pad, yaw, ramp, road }) => {
    const out: [number, number, number][] = [[pad[0], pad[2], GLADE]]
    const x = pad[0] - Math.sin(yaw) * (4.4 + ramp)
    const z = pad[2] - Math.cos(yaw) * (4.4 + ramp)
    const far = Math.hypot(road[0] - x, road[1] - z)
    const count = Math.max(1, Math.round(far / 4))
    for (let i = 0; i <= count; i++) out.push([x + ((road[0] - x) * i) / count, z + ((road[1] - z) * i) / count, 4.5])
    return out
  })

const KICK = { wide: 3.05, back: 4.3, long: 8.6, low: -0.95, rise: 3 }
const kickAt = (t: number) => [KICK.low + KICK.rise * t ** 1.18, KICK.back - KICK.long * t]
export const deckAt = (z: number) => KICK.low + KICK.rise * unit((KICK.back - z) / KICK.long) ** 1.18

export interface RaftSpec {
  parts: RaftPart[]
  feel: RaftFeel
}

export const kicker = (): RaftSpec => {
  const cuts = [0, 0.3, 0.55, 0.78, 1]
  const slabs = cuts.slice(1).map((to, i): RaftPart => {
    const points: number[] = []
    for (const t of [cuts[i], to]) {
      const [y, z] = kickAt(t)
      for (const x of [-KICK.wide, KICK.wide]) points.push(x, y, z, x, y - 0.8, z)
    }
    return { shape: 'hull', points }
  })
  return { parts: [...slabs, { shape: 'box', half: [2.8, 0.95, 0.35], at: [0, 0.75, -3.85] }], feel: { spread: 3.4, heave: 0.7, tilt: 0.4, quick: 4.5, friction: 0.85 } }
}

export const HOOP = 5.6
export const HOLE = 4.1

export const hoop = (): RaftSpec => {
  const parts: RaftPart[] = []
  for (const side of [-1, 1]) {
    parts.push({ shape: 'cylinder', radius: 1.3, height: 0.8, at: [side * 5, 0, 0] })
    parts.push({ shape: 'cylinder', radius: 0.36, height: 4.6, at: [side * 4.85, 2.6, 0] })
  }
  return { parts, feel: { spread: 4, heave: 0.85, tilt: 0.7, quick: 4, friction: 0.2, restitution: 0.7 } }
}

export const arch = (): RaftSpec => {
  const parts: RaftPart[] = []
  for (const side of [-1, 1]) {
    parts.push({ shape: 'cylinder', radius: 1.3, height: 0.8, at: [side * 5.4, 0, 0] })
    parts.push({ shape: 'cylinder', radius: 0.62, height: 3.8, at: [side * 5.25, 2, 0] })
  }
  return { parts, feel: { spread: 4, heave: 0.9, tilt: 0.7, quick: 4, friction: 0.2, restitution: 0.7 } }
}

export const TRAMPOLINE = 4.1

export const bouncer = (): RaftSpec => ({
  parts: [
    { shape: 'cylinder', radius: 5.4, height: 1.2, at: [0, 0.1, 0] },
    { shape: 'cylinder', radius: 4.9, height: 1.5, at: [0, 0.1, 0] }
  ],
  feel: { spread: 4, heave: 0.9, tilt: 0.8, quick: 4.5, friction: 0.5, restitution: 1.05 }
})
