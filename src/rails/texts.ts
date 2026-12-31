import type { Text } from '../types'

const text = (en: string, pt: string): Text => ({ en, pt })

export const SAYS = {
  call: text('Call the night train', 'Chamar o Corujão'),
  soon: text('Stay on the circle', 'Fique no círculo'),
  board: text('Get on board', 'Embarcar'),
  boardHint: text('or just stop on the circle', 'ou só pare no círculo'),
  again: text('One more lap', 'Mais uma volta'),
  againHint: text('the owl does not mind', 'a coruja não se importa'),
  off: text('Honk, or hold a driving key, to hop off', 'Buzine, ou segure uma tecla de dirigir, para descer'),
  leave: text('Hop off', 'Descer'),
  around: text('Drag to look around', 'Arraste para olhar em volta'),
  wait: text('Hopping off as soon as there is room', 'Você desce assim que tiver espaço'),
  lap: text('FULL LAP.', 'VOLTA COMPLETA.'),
  lapHint: text('over the lake, through the castle and out of a sleeping mouth', 'por cima do lago, por dentro do castelo e por uma boca que dorme'),
  express: text('This lap is the night express', 'Esta volta é a expressa da noite'),
  come: (seconds: number): Text => text(`or wait ${seconds} s right here`, `ou espere ${seconds} s aqui mesmo`),
  near: (seconds: number): Text => text(`the night train is ${seconds} s away`, `o Corujão chega em ${seconds} s`)
}

export interface Place {
  readonly from: number
  readonly name: Text
}

export const PLACES: readonly Place[] = [
  { from: 172, name: text('Vesper Castle', 'Castelo de Vésper') },
  { from: 262, name: text('Sunrise Viaduct', 'Viaduto do Nascente') },
  { from: 452, name: text('North Woods', 'Bosque do Norte') },
  { from: 528, name: text('Inside-Out Station', 'Estação do Avesso') },
  { from: 584, name: text('Snooze Tunnel', 'Túnel do Cochilo') },
  { from: 641, name: text('West Gate', 'Portal do Poente') },
  { from: 716, name: text('Lake Viaduct', 'Viaduto do Lago') }
]

export const placeAt = (s: number, long: number): Place => {
  const at = s < PLACES[0].from ? s + long : s
  let best = PLACES[0]
  for (const place of PLACES) if (at >= place.from) best = place
  return best
}
