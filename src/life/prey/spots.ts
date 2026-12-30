export type Spot = readonly [x: number, z: number]

export const PEAK = { x: 270, z: -320, radius: 61 }

export const HOMES: readonly { at: Spot; roam: number; cliff?: boolean; kid?: boolean; coat?: number }[] = [
  { at: [187.5, -312], roam: 4.5, coat: 1 },
  { at: [199.5, -305.25], roam: 4, coat: 4 },
  { at: [175.7, -305.9], roam: 0.3, cliff: true },
  { at: [195.5, -308], roam: 4.5, coat: 1 },
  { at: [167, -323.5], roam: 4 },
  { at: [185, -301.4], roam: 0.3, cliff: true },
  { at: [205.5, -298.5], roam: 3.5, coat: 3 },
  { at: [185, -331], roam: 7 },
  { at: [167.4, -313.1], roam: 0.3, cliff: true },
  { at: [191.5, -315.5], roam: 3, kid: true },
  { at: [203, -329], roam: 5 },
  { at: [160, -352], roam: 0.5, cliff: true },
  { at: [194.5, -324.5], roam: 7 },
  { at: [191.2, -300.4], roam: 0.3, cliff: true }
]

export const PERCHES: readonly Spot[] = [
  [160, -352], [162.25, -344.75], [157.5, -352.75], [152.75, -362.5], [161.5, -356.25], [155.75, -358],
  [195, -303], [198.75, -300], [204, -297.75], [190.75, -304.5], [205.25, -298.5], [205, -295.75],
  [176.75, -313], [169, -314.5], [185, -309.5], [186.75, -307.5]
]

export const DENS: readonly Spot[] = [
  [167.25, -337.75], [178, -342], [184, -341], [195, -340.75], [206, -339.5], [210.25, -341.75],
  [170.75, -314.25], [180.75, -309.75], [190.5, -304.75], [198.25, -300.25], [163.75, -318.5]
]
