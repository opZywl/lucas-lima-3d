import type { Text } from '../types.ts'

const text = (en: string, pt: string): Text => ({ en, pt })

export const SAYS = {
  board: text('Ride the carpet', 'Voar no tapete'),
  again: text('Fly again', 'Voar de novo'),
  jump: text('Jump into the lake', 'Pular no lago'),
  jumpHint: text('or pull the hand brake', 'ou puxe o freio de mão'),
  to: {
    terrace: text('or just stop on it: next stop, the castle terrace', 'ou só pare em cima: próxima parada, o terraço do castelo'),
    shore: text('or just stop on it: next stop, the lake shore', 'ou só pare em cima: próxima parada, a beira do lago'),
    ward: text('or just stop on it: next stop, the castle ward', 'ou só pare em cima: próxima parada, o pátio do castelo')
  },
  letter: text('A LETTER FOR YOU.', 'CARTA PARA VOCÊ.'),
  letterHint: text('open it, or just stop beside it', 'abra, ou é só parar do lado'),
  off: text('or simply drive off', 'ou é só sair dirigindo'),
  wave: text('Carpet taxi', 'Tapete-táxi'),
  waveHint: text('honk and it waves back', 'buzine, ele responde com uma onda')
}
