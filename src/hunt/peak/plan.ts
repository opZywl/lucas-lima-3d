import lair from '../../../shared/lair.json' with { type: 'json' }

export type Spot = readonly [x: number, z: number]

export const PEAK = { x: lair.centre[0], z: lair.centre[1] } as const
export const SKULL = { x: lair.brow.at[0], y: lair.brow.at[1] - 8, z: lair.brow.at[2] } as const
export const BORDER = { x: lair.border.at[0], z: lair.border.at[2] } as const
export const HIDE = { x: 178.6, z: -316.4, yaw: Math.atan2(178.6 - lair.brow.at[0], -316.4 - lair.brow.at[2]) } as const
export const TRAIL: readonly Spot[] = [[112, -337], [114.5, -335.2], [120, -335], [125, -335.8], [130, -335.1], [134, -334], [138.5, -332.8], [142, -330.9], [146.5, -328.1], [150, -324.4], [153, -322.4], [156.5, -320.2], [160, -320.4], [163.5, -319], [167.5, -319.6], [171.5, -318.6], [174, -315.6], [176.4, -312.4], [179, -310.2], [181.5, -309.8], [185, -310.6], [189, -310.8], [192.6, -309.6], [194.8, -307.6], [195.8, -305], [198, -302.8], [201, -301], [205.5, -299.2]]

export const inHide = (side: number, back: number): Spot => [HIDE.x + side * Math.cos(HIDE.yaw) + back * Math.sin(HIDE.yaw), HIDE.z - side * Math.sin(HIDE.yaw) + back * Math.cos(HIDE.yaw)]

export const SCOPE = { spot: inHide(2.5, 1.5), pitch: 0.5 } as const
export const SLEDGE = { spot: inHide(-4.6, 2.6), yaw: HIDE.yaw + 0.7 } as const
export const ASHES = inHide(-2.6, 3.4)
export const WALL: readonly { x: number; z: number; r: number }[] = [
  ...[-0.66, -0.44, -0.22, 0, 0.22, 0.44, 0.66].map((turn) => {
    const [x, z] = inHide(Math.sin(turn) * 5.45, 5 - Math.cos(turn) * 5.45)
    return { x, z, r: 0.85 }
  }),
  { x: SCOPE.spot[0], z: SCOPE.spot[1], r: 0.3 },
  { x: SLEDGE.spot[0], z: SLEDGE.spot[1], r: 1.05 },
  { x: ASHES[0], z: ASHES[1], r: 0.7 }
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
  [104, -327, 8]
]
