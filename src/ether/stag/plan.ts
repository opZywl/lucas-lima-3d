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

type Mark = readonly [number, number]
interface Stand {
  at: Mark
  way: Mark
}

const line = ({ at, way }: Stand, ...marks: number[]): Mark[] => marks.map((far) => [at[0] + way[0] * far, at[1] + way[1] * far])

export const STANDS = {
  south: { at: [226.1, 93.1], way: [-0.1509, 0.98855] },
  north: { at: [234.4, 146.1], way: [0.119, -0.99289] }
} satisfies Record<string, Stand>

export const LEAD = 6
export const TOUR: readonly Mark[] = [
  [231, 58],
  [244, 56],
  [252, 66],
  [249, 77.5],
  [240.5, 80],
  [231.5, 81.5],
  ...line(STANDS.south, -5.5, 0, 16, 32, 50, 53),
  [220, 152.5],
  [226, 156.6],
  [232, 154.8],
  ...line(STANDS.north, -4, 0, 16, 32, 50, 55),
  [243.6, 78.5],
  [243.5, 66],
  [235.5, 57],
  [225.5, 58.5],
  [221.5, 67.5],
  [223, 77.5]
]

export const RING: readonly Mark[] = [
  [243.5, 66],
  [235.5, 57],
  [225.5, 58.5],
  [221.5, 67.5],
  [223.2, 79],
  [230.5, 86.5],
  [239.5, 84.5],
  [244.5, 76]
]

export const OUT: Mark = [245.4, 56.6]
export const ROUND: Mark = [234.2, 56.7]

export const POISE = [-0.09, -0.06, -0.03, 0.04, 0.1]
export const WALK = [-0.1, -0.07, -0.02, 0.05, 0.1]
export const DRINK = { drop: 1.5, back: 1.6, pitch: -0.3, neck: [-0.72, -0.6, -0.55, -0.1, 0.95], ahead: [4.4, -1.4] }
export const BOW = { drop: 2.3, back: 2.2, pitch: -0.27, neck: [-0.34, -0.24, -0.2, -0.16, -0.42], ahead: [5.4, -2.6] }
export const SING = [0.14, 0.13, 0.1, 0.08, 0.34]

export const WORLDS = [
  { name: 'world_moon', long: 0, spin: 0.09 },
  { name: 'world_ring', long: 3.3, spin: 0.22 },
  { name: 'world_sun', long: 3.5, spin: 0.3 },
  { name: 'world_comet', long: 3.3, spin: 0 },
  { name: 'world_giant', long: 3.4, spin: -0.26 },
  { name: 'world_home', long: 3, spin: 0.34 },
  { name: 'world_plum', long: 3.1, spin: -0.5 }
] as const
