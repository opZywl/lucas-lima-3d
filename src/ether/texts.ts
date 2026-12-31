import type { Text } from '../types.ts'

const text = (en: string, pt: string): Text => ({ en, pt })

export const SAYS = {
  lift: text('Fly with the griffin', 'Voar com o Grifo'),
  still: text('or stay still and he takes you', 'ou fique parado que ele te leva'),
  jump: text('Jump into the lake', 'Pular no lago'),
  hint: text('honk or pull the hand brake', 'buzine ou puxe o freio de mão')
}
