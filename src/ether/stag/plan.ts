export const LEVEL = 15.06
export const PACE = 2.75
export const STRIDE = { long: 13, seconds: 4.75, lift: [3.1, 2.4] as [number, number], loose: 0.75, same: 0.4, slow: 1.02 }

export const LOOP: readonly (readonly [number, number])[] = [
  [213.5, 85.5],
  [220, 70],
  [231, 58],
  [244, 56],
  [252, 66],
  [250, 80],
  [240, 89],
  [228, 89],
  [218.5, 80]
]

export const POISE = [-0.09, -0.06, -0.03, 0.04, 0.1]
export const WALK = [-0.1, -0.07, -0.02, 0.05, 0.1]
export const DRINK = { drop: 1.5, back: 1.6, pitch: -0.3, neck: [-0.72, -0.6, -0.55, -0.1, 0.95], ahead: [4.4, -1.4] }

export const WORLDS = [
  { name: 'world_moon', long: 0, spin: 0.09 },
  { name: 'world_ring', long: 3.3, spin: 0.22 },
  { name: 'world_sun', long: 3.5, spin: 0.3 },
  { name: 'world_comet', long: 3.3, spin: 0 },
  { name: 'world_giant', long: 3.4, spin: -0.26 },
  { name: 'world_home', long: 3, spin: 0.34 },
  { name: 'world_plum', long: 3.1, spin: -0.5 }
] as const
