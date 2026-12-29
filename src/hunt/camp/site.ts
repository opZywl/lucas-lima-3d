import { GLADES } from '../peak/plan.ts'

export const CAMP = { x: -97, z: -272, level: 45.75, radius: 21.5 } as const
export const SIGNS = [
  { x: -88.6, z: -311.4, yaw: 0.2 },
  { x: -72.6, z: -300.5, yaw: 0.9 }
] as const

export const CLEARINGS: [number, number, number][] = [
  [CAMP.x, CAMP.z, 25],
  [-83, -286, 7],
  [-77, -293, 6.5],
  [-75.5, -300, 5.5],
  [-76, -306, 5.5],
  [-81, -311, 5],
  [-87, -314, 5.5],
  [-92, -317, 5],
  [-96, -298, 6],
  [-96, -305, 6],
  [-96, -312, 5],
  ...GLADES
]

export const LAWNS: [number, number, number, number, number][] = [
  [CAMP.x, CAMP.z, 22, 22, 0],
  [-79.5, -290, 6, 4, 0.85],
  [-76, -300, 8, 3.6, 1.57],
  [-83, -312, 7, 3.4, -0.35]
]
