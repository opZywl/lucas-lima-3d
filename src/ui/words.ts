import type { Compass } from '../progress/places'
import type { Text } from '../types'

export const W = {
  percent: { en: 'done', pt: 'feito' },
  time: { en: 'time played', pt: 'tempo de jogo' },
  distance: { en: 'distance', pt: 'distância' },
  lap: { en: 'best lap', pt: 'melhor volta' },
  jump: { en: 'longest jump', pt: 'maior salto' },
  speed: { en: 'top speed', pt: 'velocidade máxima' },
  finished: { en: 'everything done in', pt: 'tudo feito em' },
  secret: { en: 'It’s a secret.', pt: 'É segredo.' },
  hidden: { en: 'Secret achievement', pt: 'Conquista secreta' },
  done: { en: 'done', pt: 'feita' },
  wardrobe: { en: 'Wardrobe', pt: 'Guarda-roupa' },
  erase: { en: 'Erase progress', pt: 'Apagar progresso' },
  sure: { en: 'Are you sure?', pt: 'Tem certeza?' },
  really: { en: 'Really sure?', pt: 'Certeza mesmo?' },
  erased: { en: 'Progress erased.', pt: 'Progresso apagado.' },
  paints: { en: 'PAINT.', pt: 'PINTURA.' },
  hats: { en: 'HAT.', pt: 'CHAPÉU.' },
  wearing: { en: 'wearing', pt: 'em uso' },
  wear: { en: 'wear', pt: 'usar' },
  places: { en: 'places', pt: 'lugares' },
  unknown: { en: 'Unknown place', pt: 'Lugar desconhecido' },
  follow: { en: 'Follow', pt: 'Seguir' },
  following: { en: 'Stop', pt: 'Parar' },
  show: { en: 'Show the places', pt: 'Mostrar os lugares' }
} satisfies Record<string, Text>

export const winds: Record<Compass, Text> = {
  n: { en: 'north', pt: 'ao norte' },
  ne: { en: 'northeast', pt: 'a nordeste' },
  e: { en: 'east', pt: 'a leste' },
  se: { en: 'southeast', pt: 'a sudeste' },
  s: { en: 'south', pt: 'ao sul' },
  sw: { en: 'southwest', pt: 'a sudoeste' },
  w: { en: 'west', pt: 'a oeste' },
  nw: { en: 'northwest', pt: 'a noroeste' }
}

export const missing = (left: number, group: Text): Text => ({
  en: `${left} more in ${group.en}`,
  pt: `${left === 1 ? 'falta' : 'faltam'} ${left} em ${group.pt}`
})

export const missingAny = (left: number): Text => ({ en: `${left} more to go`, pt: `${left === 1 ? 'falta' : 'faltam'} ${left}` })
