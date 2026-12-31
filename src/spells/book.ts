import type { Text } from '../types.ts'

export type SpellId = 'float' | 'clone' | 'hue' | 'jump' | 'feather' | 'turbo'

export interface Page {
  code: string
  seconds: number
  tone: string
  hint: Text
}

export const BOOK: Record<SpellId, Page> = {
  float: { code: 'float: up', seconds: 16, tone: '#7fffd0', hint: { en: 'SWIM. IN THE AIR.', pt: 'NADE. NO AR.' } },
  clone: { code: 'git clone', seconds: 18, tone: '#b48cff', hint: { en: 'THREE OF YOU.', pt: 'AGORA SÃO TRÊS.' } },
  hue: { code: 'hue-rotate(360deg)', seconds: 16, tone: '#ff8ad8', hint: { en: 'ALL THE COLOURS.', pt: 'TODAS AS CORES.' } },
  jump: { code: 'sudo jump', seconds: 20, tone: '#ffd24a', hint: { en: 'HOP. THREE TIMES.', pt: 'PULE. TRÊS VEZES.' } },
  feather: { code: 'rm -rf gravity', seconds: 18, tone: '#fff0c8', hint: { en: 'HOP. TAKE YOUR TIME.', pt: 'PULE. SEM PRESSA.' } },
  turbo: { code: 'turbo', seconds: 14, tone: '#5ab4ff', hint: { en: 'HOLD ON.', pt: 'SEGURA.' } }
}

export const HOPS: Text[] = [
  { en: 'THAT WAS IT.', pt: 'ERA ISSO.' },
  { en: 'ONE HOP LEFT.', pt: 'FALTA UM PULO.' },
  { en: 'TWO HOPS LEFT.', pt: 'FALTAM DOIS PULOS.' }
]
