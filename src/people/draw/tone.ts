export type Tone = [number, number, number]

const curve = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)

export const tone = (hex: string): Tone => [1, 3, 5].map((i) => curve(parseInt(hex.slice(i, i + 2), 16) / 255)) as Tone

export const SKIN = ['#ffdcc2', '#fbcaa4', '#f0b184', '#dd9762', '#bd7547', '#9c5a37', '#7d4a30', '#ffcdb6']
export const HAIR = { ink: '#33263f', coffee: '#54302a', chestnut: '#87482c', copper: '#cf5a2c', honey: '#d99238', blond: '#f6cf69', silver: '#d6dcef', snow: '#f6f4ff', pink: '#ff7ab8', sky: '#4fb4ff', violet: '#8c6cff' }
export type HairTone = keyof typeof HAIR

export const DYE = {
  red: '#f0413f', coral: '#ff7a5c', orange: '#ff9431', amber: '#ffb52e', lemon: '#ffdb4d', lime: '#a8db3f', green: '#37b85f', pine: '#1f8a68',
  mint: '#7fe3c4', midnight: '#2e3a94', teal: '#18b6b0', sky: '#4cbcf8', blue: '#3d7dfa', navy: '#374a9c', violet: '#8b62f2', plum: '#a5469b', pink: '#ff7eb0', rose: '#ffb3c8',
  cream: '#fff1d8', white: '#ffffff', stone: '#c3cbe4', slate: '#66729c', ink: '#3a325c', tan: '#e6b77e', cocoa: '#8f5638', denim: '#4a7dc7', khaki: '#c5ae6c'
} as const
export type Dye = keyof typeof DYE
