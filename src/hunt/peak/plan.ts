import lair from '../../../shared/lair.json' with { type: 'json' }
import { REACH, TRACES } from './traces.ts'

export type Spot = readonly [x: number, z: number]

export const PEAK = { x: lair.centre[0], z: lair.centre[1] } as const
export const SKULL = { x: lair.brow.at[0], y: lair.brow.at[1] - 8, z: lair.brow.at[2] } as const
export const BORDER = { x: lair.border.at[0], z: lair.border.at[2] } as const
export const HIDE = { x: 178.8, z: -314.9, yaw: Math.atan2(178.8 - lair.brow.at[0], -314.9 - lair.brow.at[2]) } as const
export const TRAIL: readonly Spot[] = [[112, -337], [114.5, -335.2], [120, -335], [125, -335.8], [130, -335.1], [134, -334], [138.5, -332.8], [142, -330.9], [146.5, -328.1], [150, -324.4], [153, -322.4], [156.5, -320.2], [160, -320.4], [163.5, -319], [167.5, -319.6], [171.4, -318.2], [173.6, -314.9], [175.7, -311.6], [178.6, -309.7], [181.5, -309.4], [185, -310.4], [189, -310.8], [192.6, -309.6], [194.8, -307.6], [195.8, -305], [198, -302.8], [201, -301], [205.5, -299.2]]

export const inHide = (side: number, back: number): Spot => [HIDE.x + side * Math.cos(HIDE.yaw) + back * Math.sin(HIDE.yaw), HIDE.z - side * Math.sin(HIDE.yaw) + back * Math.cos(HIDE.yaw)]

export const SCOPE = { spot: inHide(2.45, 1.5), pitch: 0.3 } as const
export const SLEDGE = { spot: inHide(-5.4, 2.7), yaw: HIDE.yaw + 0.7 } as const
export const ASHES: Spot = [172.9, -321.6]
export const WALL: readonly { x: number; z: number; r: number }[] = [
  ...[-0.66, -0.44, -0.22, 0, 0.22, 0.44, 0.66].map((turn) => {
    const [x, z] = inHide(Math.sin(turn) * 5.45, 5 - Math.cos(turn) * 5.45)
    return { x, z, r: 0.85 }
  }),
  { x: SCOPE.spot[0], z: SCOPE.spot[1], r: 0.3 },
  { x: SLEDGE.spot[0], z: SLEDGE.spot[1], r: 1.05 },
  { x: ASHES[0], z: ASHES[1], r: 0.7 }
]

export const GATE = { x: 118.4, z: -314.7, yaw: 1.267, half: 4.7 } as const

export const atGate = (side: number, past: number): Spot => [GATE.x + side * Math.cos(GATE.yaw) + past * Math.sin(GATE.yaw), GATE.z - side * Math.sin(GATE.yaw) + past * Math.cos(GATE.yaw)]

export interface Rail {
  readonly kind: 'fenceA' | 'fenceB' | 'warn' | 'skullpost'
  readonly at: Spot
  readonly yaw: number
  readonly half: number
}

export const RAILS: readonly Rail[] = [
  { kind: 'fenceA', at: [118.1, -321.6], yaw: 2.53, half: 1.55 },
  { kind: 'fenceB', at: [114.9, -323], yaw: 2.95, half: 1.55 },
  { kind: 'fenceA', at: [115.3, -308.9], yaw: 0.311, half: 1.55 },
  { kind: 'fenceB', at: [112, -308.9], yaw: -0.13, half: 1.55 },
  { kind: 'skullpost', at: [120.9, -320.8], yaw: 1.5, half: 0.3 },
  { kind: 'warn', at: [152.8, -308.6], yaw: 1.42, half: 1.2 }
]

export const GLADES: [number, number, number][] = [
  ...TRAIL.map(([x, z]): [number, number, number] => [x, z, x < 150 ? 5 : 8]),
  [HIDE.x - 3, HIDE.z, 10],
  [186, -322, 11],
  [198, -321, 11],
  [191, -331, 9],
  [177, -326, 8],
  [205, -311, 8],
  [205, -331, 6],
  [168, -326, 7],
  [104, -327, 8],
  [119.4, -321.6, 4.6],
  [116, -309.4, 4.2],
  [152.8, -308.6, 3],
  ...TRACES.map(({ kind, at, size }): [number, number, number] => [at[0], at[1], REACH[kind].clear * size])
]
