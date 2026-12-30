export type Spot = readonly [x: number, z: number]

export const PEAK = { x: 270, z: -320, radius: 61 }

export const HOMES: readonly { at: Spot; roam: number; cliff?: boolean; kid?: boolean; coat?: number }[] = [
  { at: [189, -314.5], roam: 4.5, coat: 1 },
  { at: [201, -305.5], roam: 4, coat: 4 },
  { at: [175.7, -305.9], roam: 0.3, cliff: true },
  { at: [195.5, -308], roam: 4.5, coat: 1 },
  { at: [167, -323.5], roam: 4 },
  { at: [185, -301.4], roam: 0.3, cliff: true },
  { at: [207, -298.5], roam: 3.5, coat: 3 },
  { at: [185, -331], roam: 7 },
  { at: [167.4, -313.1], roam: 0.3, cliff: true },
  { at: [191.5, -315.5], roam: 3, kid: true },
  { at: [203, -329], roam: 5 },
  { at: [160, -352], roam: 0.5, cliff: true },
  { at: [195, -324], roam: 7 },
  { at: [191.2, -300.4], roam: 0.3, cliff: true }
]

export const PERCHES: readonly Spot[] = [
  [160, -352], [162, -344], [157, -353], [152, -362], [162, -355], [156, -356],
  [193, -301], [197, -298], [187, -304], [202, -296], [190, -303], [199, -298],
  [175, -311], [169, -314], [172, -312], [178, -310], [183, -308], [187, -306],
  [207, -291], [208, -286], [205, -297], [203, -291], [206, -294.5]
]

export const DENS: readonly Spot[] = [
  [168, -341.5], [176, -342], [185, -342.5], [195, -341], [205, -340.5], [209, -342],
  [172, -311], [180, -309], [189, -303.5], [198, -298], [207, -290], [164, -315.5]
]
