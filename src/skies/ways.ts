import { Route } from '../wings/sky/route.ts'
import PLAN from './ways.json' with { type: 'json' }

export type WayId = 'moon' | 'bridge' | 'pair' | 'learner' | 'tag' | 'out' | 'home' | 'owlA' | 'owlB' | 'rugs' | 'market' | 'scout' | 'high'

interface Plan {
  made: string
  ways: Record<string, { room: number; points: number[][] }>
  perches: [string, number, number, number, number][]
  links: number[][]
  docks: Record<string, number[]>
  letters?: number[][]
  race?: { points: number[][]; gates: number[][]; yard: number[] }
  rides: Record<string, { from: string; to: string; points: number[][]; drops: number[][]; gates: number[][] }>
}

export const plan = PLAN as unknown as Plan

export interface Spot {
  name: string
  at: readonly number[]
  yaw: number
  region?: string
  kind?: unknown
}

export interface Link {
  to: number
  points: number[][]
}

const SAME = 0.35

export const span = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z)

export const wayOf = (id: WayId) => new Route(plan.ways[id].points, true, 1)

export function rest(points: readonly Spot[]) {
  const found = points.filter(({ name, kind }) => name === 'perch' && kind === 'owl')
  const seats = plan.perches.map(([pack, x, y, z, yaw]) => {
    const point = found.find(({ at, region }) => region === pack && Math.abs(at[0] - x) + Math.abs(at[1] - y) + Math.abs(at[2] - z) < SAME)
    return { x, y, z, yaw, pack, taken: false, open: !!point }
  })
  const strangers = found.filter(({ at, region }) => !plan.perches.some(([pack, x, y, z]) => region === pack && Math.abs(at[0] - x) + Math.abs(at[1] - y) + Math.abs(at[2] - z) < SAME)).map(({ at, yaw, region }) => ({ x: at[0], y: at[1], z: at[2], yaw, pack: region ?? '', taken: false, open: true }))
  const links: Link[][] = seats.map(() => [])
  for (const [from, to, ...flat] of plan.links) {
    if (!seats[from].open || !seats[to].open) continue
    const points: number[][] = []
    for (let i = 0; i < flat.length; i += 3) points.push(flat.slice(i, i + 3))
    links[from].push({ to, points })
  }
  return { seats: [...seats, ...strangers], links }
}
export type Seat = ReturnType<typeof rest>['seats'][number]
