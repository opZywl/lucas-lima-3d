import type { BiomeId } from '../types.ts'
import type { Wear } from './look.ts'
import type { RigId } from './types.ts'

export type Tint = [number, number, number]

export interface Outfit {
  wear?: Wear[]
  top?: Tint
  bottom?: Tint
  accent?: Tint
}

export interface Role {
  id: string
  rig: RigId
  child?: boolean
  skirt?: boolean
  looks: Partial<Record<BiomeId, Outfit[]>>
}

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const dye = (hex: string, base = 0.5): Tint => [1, 3, 5].map((i) => Math.min(2, linear(parseInt(hex.slice(i, i + 2), 16) / 255) / base)) as Tint

export const pack = (tint: Tint | undefined) => {
  const [r, g, b] = (tint ?? [1, 1, 1]).map((v) => Math.min(255, Math.max(0, Math.round(v * 127.5))))
  return r + g * 256 + b * 65536
}

const RED = dye('#a5322b')
const CREAM = dye('#e6dcc6')
const CAMEL = dye('#b98d5b')
const NAVY = dye('#2c3b5c')
const FOREST = dye('#2f5443')
const MUSTARD = dye('#c8922f')
const CHARCOAL = dye('#3a3b40')
const SKY = dye('#7fa9c4')
const RUST = dye('#a85a33')
const TEAL = dye('#2f7a7c')
const CORAL = dye('#d9705c')
const WHITE = dye('#ecebe6')
const OLIVE = dye('#6c7048')
const LINEN = dye('#c9b795')
const TIGHTS: Tint = [0.05, 0.055, 0.07]
const cloth = (hex: string): Outfit => ({ top: dye(hex, 0.25), bottom: dye(hex, 0.165) })

export const CAST: Role[] = [
  {
    id: 'suit', rig: 'woman',
    looks: {
      lucas: [cloth('#3b3e46'), { ...cloth('#2c3a58'), wear: ['scarf'], accent: CREAM }, cloth('#8a7458')],
      natal: [{ ...cloth('#a98660'), wear: ['scarf'], accent: RED }, { ...cloth('#35543f'), wear: ['scarf', 'santa'], accent: CREAM }, { ...cloth('#5f2733'), wear: ['scarf'], accent: CREAM }]
    }
  },
  {
    id: 'tweed', rig: 'woman',
    looks: {
      lucas: [{ top: dye('#8a3d35', 0.23), bottom: dye('#35302c', 0.15) }, { top: dye('#33605f', 0.23), bottom: dye('#2c3038', 0.15), wear: ['scarf'], accent: CREAM }, { top: dye('#b08138', 0.23), bottom: dye('#3a3230', 0.15), wear: ['scarf'], accent: RUST }],
      natal: [{ top: dye('#9c322c', 0.23), bottom: dye('#353434', 0.15), wear: ['scarf'], accent: CREAM }, { top: dye('#456b52', 0.23), bottom: dye('#3b342e', 0.15), wear: ['scarf', 'santa'], accent: RED }, { top: dye('#cbbc9c', 0.23), bottom: dye('#4a3a30', 0.15), wear: ['scarf'], accent: FOREST }]
    }
  },
  {
    id: 'knit', rig: 'woman', skirt: true,
    looks: {
      lucas: [{ top: dye('#664739', 0.235) }, { top: dye('#2f505b', 0.235) }, { top: dye('#5f3345', 0.235), wear: ['scarf'], accent: CREAM }],
      natal: [{ top: dye('#8a2f2c', 0.235), wear: ['scarf', 'beanie'], accent: CREAM, bottom: TIGHTS }, { top: dye('#d6c8ab', 0.235), wear: ['scarf', 'santa'], accent: RED, bottom: TIGHTS }, { top: dye('#37594b', 0.235), wear: ['scarf', 'beanie'], accent: MUSTARD, bottom: TIGHTS }]
    }
  },
  {
    id: 'leather', rig: 'woman',
    looks: {
      lucas: [{ top: dye('#5a4033', 0.2) }, { top: dye('#2e2f33', 0.2) }, { top: dye('#8a6749', 0.2), bottom: [0.5, 0.65, 1.3], wear: ['scarf'], accent: CHARCOAL }],
      natal: [{ top: dye('#5a4033', 0.2), wear: ['beanie', 'scarf'], accent: MUSTARD }, { top: dye('#33353a', 0.2), wear: ['santa', 'scarf'], accent: FOREST }, { top: dye('#8a6749', 0.2), wear: ['beanie', 'scarf'], accent: CREAM, bottom: [0.5, 0.65, 1.3] }],
      serra: [{ top: dye('#6b4c3a', 0.2), wear: ['pack'], accent: RUST }, { top: dye('#4c5644', 0.2), wear: ['beanie', 'pack'], accent: TEAL }, { top: dye('#8a6749', 0.2), wear: ['pack', 'glasses'], accent: NAVY }]
    }
  },
  {
    id: 'curls', rig: 'woman', skirt: true,
    looks: {
      lucas: [{ bottom: [1, 1, 1] }, { top: [1.5, 0.8, 0.8] }, { top: [0.7, 1.2, 1.5] }],
      praia: [{ wear: ['glasses'] }, { top: [0.7, 1.6, 1.7], bottom: [2, 2, 2] }, { top: [2, 1.2, 0.9], wear: ['straw'] }, { top: [1.9, 1.9, 1.9], wear: ['straw', 'glasses'] }]
    }
  },
  {
    id: 'tank', rig: 'woman',
    looks: {
      praia: [{ top: WHITE, bottom: SKY, wear: ['straw'] }, { top: CORAL, bottom: WHITE, wear: ['glasses'] }, { top: TEAL, bottom: CREAM }, { top: MUSTARD, bottom: LINEN, wear: ['straw', 'glasses'] }],
      serra: [{ top: OLIVE, bottom: CHARCOAL, wear: ['pack'], accent: RUST }, { top: RUST, bottom: dye('#574c3f'), wear: ['pack', 'glasses'], accent: CHARCOAL }, { top: SKY, bottom: dye('#4a4e43'), wear: ['pack', 'straw'], accent: FOREST }]
    }
  },
  {
    id: 'polo', rig: 'man',
    looks: {
      praia: [{ wear: ['glasses'] }, { top: [0.6, 1.05, 1.35], bottom: [0.6, 0.75, 1], wear: ['straw'] }, { top: [1.25, 0.8, 0.65], bottom: [1.2, 1.2, 1.3] }, { top: [0.8, 1.15, 0.9], wear: ['straw', 'glasses'] }],
      serra: [{ wear: ['pack'], accent: FOREST }, { top: [1.1, 0.75, 0.5], wear: ['pack', 'glasses'], accent: CHARCOAL }, { top: [0.6, 0.85, 1.1], wear: ['pack', 'straw'], accent: RUST }]
    }
  },
  {
    id: 'elder', rig: 'man',
    looks: {
      lucas: [{}, { top: [0.75, 0.95, 1.35], wear: ['scarf'], accent: CAMEL }, { top: [1.35, 1.1, 0.8] }],
      natal: [{ wear: ['scarf'], accent: FOREST }, { top: [0.8, 0.95, 1.25], wear: ['scarf', 'santa'], accent: CREAM }]
    }
  },
  {
    id: 'jacket', rig: 'man',
    looks: {
      lucas: [{ top: dye('#3c4443', 0.235), accent: WHITE }, { top: dye('#2f4060', 0.235), accent: CORAL }, { top: dye('#76303a', 0.235), bottom: [0.6, 0.8, 1.5], accent: SKY }],
      natal: [{ top: dye('#a87a3a', 0.235), wear: ['scarf'], accent: CREAM }, { top: dye('#375a47', 0.235), wear: ['scarf', 'santa'], accent: RED }, { top: dye('#2f4a6b', 0.235), wear: ['scarf'], accent: MUSTARD }]
    }
  },
  {
    id: 'denim', rig: 'man',
    looks: {
      lucas: [{ accent: WHITE }, { top: [0.45, 0.42, 0.42], bottom: [0.3, 0.3, 0.34], accent: CHARCOAL }, { top: [1.3, 0.95, 0.65], accent: CREAM }],
      natal: [{ wear: ['beanie', 'scarf'], accent: RED }, { wear: ['beanie', 'scarf'], accent: CAMEL, top: [0.5, 0.48, 0.5] }],
      serra: [{ wear: ['pack'], accent: CAMEL }, { wear: ['pack', 'beanie'], accent: FOREST, top: [1.2, 1.05, 0.75] }, { wear: ['pack', 'glasses'], accent: CHARCOAL }]
    }
  },
  {
    id: 'plaid', rig: 'man',
    looks: {
      lucas: [{}, { top: [0.3, 1.5, 2] }],
      natal: [{}, { wear: ['santa'] }, { top: [0.28, 2, 1.3], wear: ['scarf'], accent: CREAM }],
      serra: [{ wear: ['pack'], accent: OLIVE }, { top: [0.3, 1.5, 2], wear: ['pack'], accent: RUST }, { top: [0.9, 2, 0.6] }]
    }
  },
  {
    id: 'swim', rig: 'man',
    looks: {
      praia: [{ bottom: NAVY }, { bottom: CORAL, wear: ['glasses'] }, { bottom: TEAL }, { bottom: MUSTARD, wear: ['straw'] }, { bottom: CHARCOAL, wear: ['glasses'] }]
    }
  },
  {
    id: 'girl', rig: 'girl', child: true,
    looks: {
      lucas: [{ top: CORAL }, { top: MUSTARD, wear: ['scarf'], accent: CREAM }],
      natal: [{ top: RED, wear: ['scarf', 'santa'], accent: WHITE }, { top: TEAL, wear: ['scarf', 'beanie'], accent: CORAL }],
      praia: [{ top: MUSTARD, wear: ['straw'] }, { top: SKY, wear: ['glasses'] }, { top: CORAL }],
      serra: [{ top: CORAL, wear: ['pack'], accent: SKY }, { top: SKY, wear: ['pack', 'straw'], accent: CORAL }]
    }
  },
  {
    id: 'boy', rig: 'boy', child: true,
    looks: {
      lucas: [{ top: NAVY }, { top: FOREST }, { top: RED }],
      natal: [{ top: NAVY, wear: ['scarf', 'beanie'], accent: RED }, { top: FOREST, wear: ['scarf', 'santa'], accent: CREAM }],
      serra: [{ top: MUSTARD, wear: ['pack'], accent: NAVY }, { top: TEAL, wear: ['pack', 'beanie'], accent: RUST }]
    }
  }
]
