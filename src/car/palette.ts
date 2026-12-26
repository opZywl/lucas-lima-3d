export const COLOURS: Record<string, string> = {
  main: '#fff4e4', trim: '#8a36ff', dark: '#352c54', rubber: '#3b3359', tread: '#463d68', steel: '#c9c0ea',
  hook: '#ff5a2a', soft: '#8f7cc8', seat: '#5b4a92', panel: '#4a3d7a', hoodie: '#352b52', skin: '#e9a878',
  white: '#fff8f0', lens: '#fff0cf', red: '#ff3a34', amber: '#ffab24', glass: '#40346e', shine: '#b9a8ff', soot: '#241c38',
  leaf: '#2fb07a', wood: '#c07a48', cut: '#f6cf94', gold: '#ffc83c', gift: '#ff4a4a', mint: '#48d6a0', sun: '#ffd046',
  sea: '#2fc4e8', tent: '#ff8a35', nose: '#ff3636', bulb: '#ffd884', dial: '#ffe9b8', emblem: '#fff8f0'
}

const SHINY: Record<string, number> = { main: 0.46, trim: 0.42, steel: 0.4, hook: 0.5, lens: 0.34, red: 0.34, amber: 0.34, shine: 0.2, nose: 0.3, bulb: 0.4, gold: 0.4, sun: 0.5, sea: 0.5 }

export const roughOf = (ink: string) => SHINY[ink] ?? 0.9

export const PATTERNS = ['plain', 'two', 'stripes', 'spots', 'checks', 'cow', 'paper'] as const
export type Pattern = (typeof PATTERNS)[number]
export const patternOf = (name = 'plain') => Math.max(0, PATTERNS.indexOf(name as Pattern))

export const FACTORY = { main: COLOURS.main, trim: COLOURS.trim, pattern: 'plain' as Pattern }
