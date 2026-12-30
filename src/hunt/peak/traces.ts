import type { Spot } from './plan.ts'

export interface Trace {
  readonly kind: 'print' | 'snapped' | 'claws' | 'ribs' | 'bones' | 'lost'
  readonly at: Spot
  readonly yaw: number
  readonly size: number
}

export const REACH: Record<Trace['kind'], { readonly wide: number; readonly long: number; readonly clear: number; readonly post: number; readonly tall: number }> = {
  print: { wide: 1.2, long: 1.6, clear: 2.8, post: 0, tall: 0 },
  snapped: { wide: 3.2, long: 0, clear: 4.4, post: 0.6, tall: 2.2 },
  claws: { wide: 1.6, long: 1.4, clear: 3.4, post: 2.4, tall: 3.1 },
  ribs: { wide: 1.4, long: 2, clear: 3.2, post: 1.7, tall: 1.7 },
  bones: { wide: 0.9, long: 0.8, clear: 1.9, post: 0.9, tall: 0.8 },
  lost: { wide: 1.6, long: 1, clear: 3, post: 1.5, tall: 1 }
}

const trace = (kind: Trace['kind'], x: number, z: number, yaw: number, size = 1): Trace => ({ kind, at: [x, z], yaw, size })

export const TRACES: readonly Trace[] = [
  trace('lost', 127.4, -304.6, 2.5),
  trace('print', 152.6, -299.6, -2.1, 1.9),
  trace('snapped', 154.8, -294.8, 5.76),
  trace('claws', 161.2, -304.8, 2.02, 0.95),
  trace('print', 166.4, -295, -2.12, 1.9),
  trace('bones', 173.6, -297.6, 2.2, 1.1),
  trace('snapped', 174.8, -285.2, 5.76, 0.95),
  trace('print', 178.8, -287.6, -2.16, 1.95),
  trace('ribs', 184.3, -292.5, 1.02, 1.05),
  trace('snapped', 190.8, -276.8, 2.62, 0.95),
  trace('print', 192.6, -281.4, -2.05, 1.95),
  trace('snapped', 193.4, -289.6, -0.62, 1.1),
  trace('claws', 199.6, -287, 2.2, 1.1),
  trace('bones', 203.2, -281.2, 2.5, 1.2),
  trace('print', 204.6, -274, -2.1, 2),
  trace('print', 171.6, -328.6, -1.45, 1.9),
  trace('print', 181.2, -333, -1.5, 1.9),
  trace('print', 191.6, -333, -1.62, 1.9),
  trace('print', 200, -327.2, -1.7, 1.95),
  trace('ribs', 205.4, -321.6, 0.5, 1.35),
  trace('bones', 194.8, -319.2, 2.4, 1.2),
  trace('bones', 166.4, -333.6, 1.2),
  trace('snapped', 207, -336, 3.53, 1.05)
]
